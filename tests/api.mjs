// Local integration checks. Real SQLite schema and queries, in-memory bucket, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import worker from '../worker/index.ts'
import local from '../worker/local.ts'
import { serve } from '../worker/lab.ts'
import { isCalendarDay, maxCalendarDay } from '../development.ts'
import { clock, clockFields } from '../evidence.ts'

const origin = 'http://localhost:8787'
const study = { title: 'Test', question: 'What changes?', topic: 'Time', status: 'idea' }
const config = {
  ACCESS_TEAM_DOMAIN: 'lab-test.cloudflareaccess.com',
  ALLOWED_EMAILS: 'one@example.org,two@example.org',
  ACCESS_AUD: 'test-audience',
}

function fixtures(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../migrations/0001_lab.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../migrations/0002_joint.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../migrations/0003_evidence.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../migrations/0004_agenda.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../migrations/0005_development.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql)
      let args = []
      return {
        bind(...params) {
          args = params
          return this
        },
        first: () => stmt.get(...args) ?? null,
        all: () => ({ results: stmt.all(...args) }),
        run: () => stmt.run(...args),
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const result = statements.map((s) => s.all())
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
  const stored = new Map()
  const BUCKET = {
    put(key, file) {
      stored.set(key, file)
    },
    delete(key) {
      stored.delete(key)
    },
    get(key) {
      return stored.has(key) ? { body: stored.get(key).stream() } : null
    },
  }
  const ASSETS = { fetch: () => new Response('app') }
  const env = { DB, BUCKET, ASSETS, ...config }

  function request(path, method = 'GET', data, overrides = {}) {
    const headers = { Host: 'localhost:8787', Origin: origin, ...overrides }
    let body = data
    if (data !== undefined && !(data instanceof FormData)) {
      body = JSON.stringify(data)
      headers['Content-Type'] = 'application/json'
    }
    return new Request(origin + path, { method, headers, body })
  }
  const api = (...args) => local.fetch(request(...args), env)
  const state = async () => (await api('/api/state')).json()
  return { env, request, api, state, stored }
}

test('production denies unauthenticated access including HTML and files', async (t) => {
  const { request, env, api } = fixtures(t)
  for (const path of ['/', '/api/state', '/api/labels', '/api/files/some-id']) {
    assert.equal((await worker.fetch(request(path), {})).status, 503)
    const spoofed = request(path, 'GET', undefined, {
      'Cf-Access-Authenticated-User-Email': 'one@example.org',
    })
    assert.equal((await worker.fetch(spoofed, env)).status, 401)
  }
  assert.equal((await local.fetch(new Request('https://lab.example.org/'), env)).status, 403)
  assert.equal((await api('/', 'GET', undefined, { Host: 'lab.example.org' })).status, 403)
  assert.equal(
    (await api('/api/studies', 'POST', study, { Origin: 'https://other.example.org' })).status,
    403,
  )
  const r = await api('/')
  assert.match(r.headers.get('Cache-Control'), /no-store/)
  assert.match(r.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/)
})

test('Access verifies signed app identity, allowlist, audience and expiration', async (t) => {
  const { request, env } = fixtures(t)
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }
  const issuer = 'https://' + env.ACCESS_TEAM_DOMAIN
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), issuer + '/cdn-cgi/access/certs')
    return Response.json({ keys: [jwk] })
  })
  async function session(overrides = {}) {
    const claims = {
      type: 'app',
      email: 'one@example.org',
      sub: 'user',
      iss: issuer,
      aud: [env.ACCESS_AUD],
      exp: Math.floor(Date.now() / 1000) + 120,
      ...overrides,
    }
    const token = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuedAt()
      .sign(privateKey)
    return worker.fetch(
      request('/api/state', 'GET', undefined, { 'Cf-Access-Jwt-Assertion': token }),
      env,
    )
  }
  const initial = await (await session()).json()
  assert.equal(initial.user, 'one@example.org')
  assert.equal(initial.collaboration, true)
  env.ALLOWED_EMAILS = 'one@example.org, ONE@example.org'
  assert.equal((await (await session()).json()).collaboration, false)
  assert.equal((await session({ email: 'not-on-list@example.org' })).status, 403)
  assert.equal((await session({ type: 'org' })).status, 403)
  assert.equal((await session({ aud: ['other-app'] })).status, 401)
  assert.equal((await session({ exp: 1 })).status, 401)
  assert.equal((await session({ iss: 'https://another.cloudflareaccess.com' })).status, 401)
})

test('edits are atomic and approvals remain bound to the exact revision', async (t) => {
  const { api, request, env, state } = fixtures(t)
  const created = await (await api('/api/studies', 'POST', { ...study, author: 'someone' })).json()
  assert.equal(created.author, 'local@localhost')
  const path = '/api/studies/' + created.id
  const approve = path + '/approvals'
  assert.equal((await api(approve, 'POST', { revision: 1 })).status, 201)
  assert.equal((await api(approve, 'POST', { revision: 1 })).status, 409)
  assert.equal(
    (await serve(request(approve, 'POST', { revision: 1 }), env, 'two@example.org', false)).status,
    201,
  )
  const next = { ...study, title: 'Update', revision: 1 }
  assert.equal((await api(path, 'PUT', next)).status, 200)
  assert.equal((await api(path, 'PUT', next)).status, 409)
  assert.equal((await api(approve, 'POST', { revision: 1 })).status, 409)
  const { studies, approvals, history } = await state()
  assert.equal(studies[0].revision, 2)
  assert.deepEqual(history, [created])
  assert.deepEqual(
    approvals.map((a) => a.revision),
    [1, 1],
  )
})

test('journal entries are linked, validated, immutable and server-attributed', async (t) => {
  const { api, state } = fixtures(t)
  const { id } = await (await api('/api/studies', 'POST', study)).json()
  const entry = {
    studyId: id,
    revision: 1,
    kind: 'finding',
    title: 'Notes',
    body: 'A',
    verdict: 'inconclusive',
  }
  const post = (data) => api('/api/entries', 'POST', data)
  assert.equal((await post({ ...entry, verdict: null })).status, 400)
  assert.equal((await post({ ...entry, studyId: 'invalid' })).status, 404)
  assert.equal((await post({ ...entry, title: 'x'.repeat(161) })).status, 400)
  assert.equal((await post({ ...entry, body: 'x'.repeat(400000) })).status, 413)
  assert.equal((await post(entry)).status, 201)
  assert.equal((await api('/api/entries', 'PUT', entry)).status, 404)
  const { entries } = await state()
  assert.equal(entries.length, 1)
  assert.equal(entries[0].author, 'local@localhost')
  assert.equal(entries[0].studyId, id)
})

test('joint experiments and findings require two different people on the same revision', async (t) => {
  const { api, request, env, state } = fixtures(t)
  const makeJoint = () => request('/api/studies', 'POST', { ...study, joint: true })
  assert.equal((await serve(makeJoint(), env, 'one@example.org', false, false)).status, 400)
  const { id } = await (await serve(makeJoint(), env, 'one@example.org', false, true)).json()
  const path = '/api/studies/' + id
  const post = (kind, revision = 1) =>
    api('/api/entries', 'POST', {
      studyId: id,
      kind,
      revision,
      title: 'Test',
      body: 'Test',
      verdict: kind === 'finding' ? 'inconclusive' : null,
    })
  assert.equal((await post('hypothesis')).status, 201)
  assert.equal((await post('experiment')).status, 409)
  assert.equal((await api(path + '/approvals', 'POST', { revision: 1 })).status, 201)
  assert.equal((await api(path + '/approvals', 'POST', { revision: 1 })).status, 409)
  assert.equal((await post('finding')).status, 409)
  assert.equal(
    (await serve(request(path + '/approvals', 'POST', { revision: 1 }), env, 'two@example.org', false))
      .status,
    201,
  )
  assert.equal((await post('experiment')).status, 201)
  assert.equal((await post('finding')).status, 201)
  assert.equal((await api(path, 'PUT', { ...study, revision: 1, joint: false })).status, 200)
  assert.equal((await post('experiment')).status, 409)
  assert.equal((await post('experiment', 2)).status, 409)
  const data = await state()
  assert.equal(data.studies[0].joint, 1)
  assert.deepEqual(
    data.entries.map((e) => e.revision),
    [1, 1, 1],
  )
})

test('personal lab stores and retrieves immutable attachments from KV without R2', async (t) => {
  const { api, env } = fixtures(t)
  delete env.BUCKET
  const kv = new Map()
  env.ATTACHMENTS = {
    put: async (key, value) => kv.set(key, await new Response(value).arrayBuffer()),
    get: async (key, format) => {
      assert.equal(format, 'stream')
      return new Response(kv.get(key)).body
    },
    delete: async (key) => kv.delete(key),
  }
  const { id } = await (await api('/api/studies', 'POST', study)).json()
  for (const data of ['one', 'two']) {
    const form = new FormData()
    form.set('studyId', id)
    form.set('file', new File([data], 'example.csv'))
    const upload = await api('/api/files', 'POST', form)
    assert.equal(upload.status, 201)
    const result = await api('/api/files/' + (await upload.json()).id)
    assert.equal(await result.text(), data)
  }
  assert.equal(kv.size, 2)
})

test('only approved file types are stored, private downloads ignore the supplied MIME type', async (t) => {
  const { api, state, stored } = fixtures(t)
  const { id } = await (await api('/api/studies', 'POST', study)).json()
  function upload(name, content = 'hello') {
    const data = new FormData()
    data.set('studyId', id)
    data.set('file', new File([content], name, { type: 'text/html' }))
    return api('/api/files', 'POST', data)
  }
  assert.equal((await upload('bad.svg')).status, 400)
  assert.equal((await upload('bad.png')).status, 400)
  assert.equal((await upload('empty.txt', '')).status, 400)
  const { id: asset } = await (await upload('datos á.csv')).json()
  const file = await api('/api/files/' + asset)
  assert.equal(await file.text(), 'hello')
  assert.match(file.headers.get('Content-Disposition'), /^attachment;.*datos%20%C3%A1\.csv/)
  assert.equal(file.headers.get('Content-Type'), 'application/octet-stream')
  assert.equal(file.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.match(file.headers.get('Cache-Control'), /no-store/)
  assert.equal((await state()).files.length, 1)
  assert.equal(stored.size, 1)
})

const document = {
  name: 'Synthetic pulse series',
  sourceVersion: 'sample-A',
  locator: 'fixtures/pulses.csv#row=8',
  method: 'Sample the meter every seventeen ticks.',
}
const measurement = {
  ...document,
  sha256: 'ab'.repeat(32),
  nominal: '9007.199254741000',
  tick: '9007199254740993', // One above the largest exactly consecutive integer in a double.
  step: '0.000000000001',
  stride: '17',
  tolerance: '0.000000000007',
  unit: 's',
}

test('clock keeps exact decimal scale and includes the tolerance boundary in both directions', () => {
  assert.deepEqual(clock(measurement), {
    actual: '9007.199254740993',
    delta: '-0.000000000007',
    spacing: '0.000000000017',
    within: true,
  })
  assert.equal(clock({ ...measurement, tolerance: '0.000000000006' }).within, false)
  const fast = {
    nominal: '1.26000000',
    tick: '101',
    step: '0.01250',
    stride: '8',
    tolerance: '0.0025',
    unit: 'ms',
  }
  assert.deepEqual(clock(fast), {
    actual: '1.26250',
    delta: '0.00250000',
    spacing: '0.10000',
    within: true,
  })
  assert.equal(clock({ ...fast, tolerance: '0.002499999' }).within, false)
  assert.deepEqual(
    clock({ nominal: '0', tick: '0', step: '2', stride: '6', tolerance: '0', unit: 's' }),
    {
      actual: '0',
      delta: '0',
      spacing: '12',
      within: true,
    },
  )
  for (const key of clockFields) assert.equal(clock({ ...measurement, [key]: '' }), null, key)
})

test('sources preserve measurement precision, accept untimed documents and retain earlier versions', async (t) => {
  const { api, state } = fixtures(t)
  const post = (data) => api('/api/sources', 'POST', data)
  const original = await post({
    ...measurement,
    id: 'client-id',
    author: 'client',
    createdAt: 'yesterday',
  })
  assert.equal(original.status, 201)
  const first = await original.json()
  assert.equal(first.author, 'local@localhost')
  assert.notEqual(first.id, 'client-id')
  assert.ok(Number.isFinite(Date.parse(first.createdAt)))
  const { id, author, createdAt, ...values } = first
  assert.deepEqual(values, measurement)
  const updated = await post({ ...measurement, sourceVersion: 'sample-B', tolerance: '0' })
  assert.equal(updated.status, 201)
  const second = await updated.json()
  assert.notEqual(first.id, second.id)
  const untimed = await post({
    ...document,
    name: 'Instrument notes',
    locator: 'fixtures/notes.txt',
    method: 'Read the calibration record.',
  })
  assert.equal(untimed.status, 201)
  const notes = await untimed.json()
  for (const key of clockFields) assert.equal(notes[key], '')
  assert.equal(clock(notes), null)
  assert.equal((await api('/api/sources/' + id, 'PUT', measurement)).status, 404)
  const { sources } = await state()
  assert.equal(sources.length, 3)
  assert.deepEqual(
    sources.find((s) => s.id === id),
    first,
  )
  assert.deepEqual(
    sources.find((s) => s.id === notes.id),
    notes,
  )
  const later = sources.find((s) => s.id === second.id)
  assert.deepEqual(later, second)
  assert.equal(clock(later).within, false)
})

test('sources reject incomplete provenance, invalid checksums and malformed or partial clocks', async (t) => {
  const { api, state } = fixtures(t)
  for (const key of [...Object.keys(document), ...clockFields]) {
    assert.equal((await api('/api/sources', 'POST', { ...measurement, [key]: '  ' })).status, 400, key)
  }
  for (const fields of [
    { sha256: 'a'.repeat(63) },
    { sha256: 'g'.repeat(64) },
    { locator: 'x'.repeat(501) },
    { tick: 13 },
    { tick: '-1' },
    { tick: '1234567890123456789' },
    { stride: '0' },
    { stride: '2.5' },
    { step: '0.00' },
    { step: '1e-2' },
    { step: '0.1234567890123' },
    { nominal: '2,5' },
    { tolerance: '-1' },
  ]) {
    const res = await api('/api/sources', 'POST', { ...measurement, ...fields })
    assert.equal(res.status, 400, JSON.stringify(fields))
  }
  assert.deepEqual((await state()).sources, [])
})

test('source links use the current study revision and duplicate concurrent links only succeed once', async (t) => {
  const { api, state } = fixtures(t)
  const { id: sourceId } = await (await api('/api/sources', 'POST', measurement)).json()
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const link = (overrides = {}) =>
    api('/api/source-links', 'POST', { sourceId, studyId, revision: 1, author: 'client', ...overrides })
  for (const revision of [0, 1.5, '1']) assert.equal((await link({ revision })).status, 400)
  assert.equal((await link({ sourceId: 'missing' })).status, 409)
  assert.equal((await link({ studyId: 'missing' })).status, 409)
  assert.equal((await link({ revision: 2 })).status, 409)
  const attempts = await Promise.all([link(), link()])
  assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409])
  const linked = await attempts.find((r) => r.status === 201).json()
  assert.ok(Number.isFinite(Date.parse(linked.createdAt)))
  assert.deepEqual(linked, {
    sourceId,
    studyId,
    revision: 1,
    author: 'local@localhost',
    createdAt: linked.createdAt,
  })
  assert.equal(
    (await api('/api/studies/' + studyId, 'PUT', { ...study, title: 'New revision', revision: 1 }))
      .status,
    200,
  )
  assert.deepEqual((await state()).sourceLinks, [linked])
  const { id: other } = await (await api('/api/sources', 'POST', document)).json()
  assert.equal((await link({ sourceId: other })).status, 409)
  assert.equal((await link({ revision: 2 })).status, 201)
  const { sourceLinks } = await state()
  assert.deepEqual(sourceLinks.map((l) => l.revision).sort(), [1, 2])
  assert.ok(sourceLinks.every((l) => l.studyId === studyId && l.sourceId === sourceId))
})

test('forecast assessments are separate from findings and versioned by finding and manuscript', async (t) => {
  const { api, state } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const createEntry = async (kind) => {
    const res = await api('/api/entries', 'POST', {
      studyId,
      revision: 1,
      kind,
      title: 'Pulse timing',
      body: 'Synthetic observation.',
      verdict: kind === 'finding' ? 'observation' : null,
    })
    assert.equal(res.status, 201)
    return res.json()
  }
  const note = await createEntry('note')
  const finding = await createEntry('finding')
  const other = await createEntry('finding')
  const pending = {
    entryId: finding.id,
    edition: 1,
    umfVersion: 'sample-A',
    claim: 'Predict the peak.',
    reason: 'No validation run yet.',
    result: 'untested',
  }
  const tested = {
    ...pending,
    edition: 2,
    origin: 'Pulse onset',
    horizon: '8 seconds',
    metric: 'Absolute peak error',
    baseline: 'Moving average',
    holdout: 'Reserved pulse sequence',
    reason: 'Matched the baseline.',
    result: 'inconclusive',
  }
  const post = (data) => api('/api/assessments', 'POST', data)
  for (const key of ['claim', 'umfVersion', 'reason', 'entryId']) {
    assert.equal((await post({ ...pending, [key]: ' ' })).status, 400, key)
  }
  for (const result of ['inconclusive', 'supported', 'unsupported']) {
    for (const key of ['origin', 'horizon', 'metric', 'baseline', 'holdout']) {
      assert.equal(
        (await post({ ...tested, edition: 1, result, [key]: '' })).status,
        400,
        result + ' ' + key,
      )
    }
  }
  for (const edition of [-1, 0, '1', 1.5])
    assert.equal((await post({ ...pending, edition })).status, 400)
  assert.equal((await post({ ...pending, result: 'observation' })).status, 400)
  assert.equal((await post({ ...pending, entryId: 'missing' })).status, 409)
  assert.equal((await post({ ...pending, entryId: note.id })).status, 409)
  assert.equal((await post(tested)).status, 409)
  assert.deepEqual((await state()).assessments, [])
  const firstResponse = await post({ ...pending, author: 'client' })
  assert.equal(firstResponse.status, 201)
  const first = await firstResponse.json()
  assert.equal(first.author, 'local@localhost')
  assert.equal(first.result, 'untested')
  assert.equal((await post({ ...tested, edition: 3 })).status, 409)
  const updates = [tested, { ...tested, reason: 'Concurrent edit.' }]
  const attempts = await Promise.all(updates.map(post))
  assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409])
  const winner = attempts.findIndex((r) => r.status === 201)
  const second = await attempts[winner].json()
  for (const [key, value] of Object.entries(updates[winner])) assert.equal(second[key], value, key)
  assert.notEqual(second.id, first.id)
  assert.equal((await post(pending)).status, 409)
  assert.equal((await post({ ...pending, umfVersion: 'sample-B' })).status, 201)
  assert.equal((await post({ ...pending, entryId: other.id })).status, 201)
  const { assessments, entries } = await state()
  assert.equal(assessments.length, 4)
  assert.deepEqual(
    assessments
      .filter((a) => a.entryId === finding.id && a.umfVersion === pending.umfVersion)
      .sort((a, b) => a.edition - b.edition),
    [first, second],
  )
  assert.deepEqual(
    entries.find((e) => e.id === finding.id),
    finding,
  )
})

test('presentation labels are optional, private, and separate from records and attachments', async (t) => {
  const { env, api, stored, state } = fixtures(t)
  const key = 'presentation/labels.json'
  const url = '/api/labels'
  const original = await state()
  assert.deepEqual(await (await api(url)).json(), [])
  const row = { field: 'title', original: 'Prueba', de: 'Versuch' }
  stored.set(key, new Blob([JSON.stringify([{ ...row, extra: 'irrelevant' }])]))
  const res = await api(url)
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await res.json(), [row])
  assert.equal((await api(url, 'POST', {})).status, 404)
  assert.deepEqual(await state(), original)
  delete env.BUCKET
  env.ATTACHMENTS = { get: (k) => stored.get(k).stream() }
  assert.deepEqual(await (await api(url)).json(), [row])
  for (const payload of ['invalid', ' '.repeat(512 * 1024) + JSON.stringify([row])]) {
    stored.set(key, new Blob([payload]))
    assert.deepEqual(await (await api(url)).json(), [])
  }
  env.ATTACHMENTS = {
    get: () => {
      throw new Error('unavailable')
    },
  }
  assert.deepEqual(await (await api(url)).json(), [])
  assert.deepEqual(await state(), original)
})

test('the private priority list is shared, revision guarded and separate from protocol approvals', async (t) => {
  const { api, state, request, env } = fixtures(t)
  const owner = 'one@example.org'
  const save = (data, user = owner) => serve(request('/api/agenda', 'PUT', data), env, user, false, true)
  const path = '/api/studies'
  const a = await (
    await serve(request(path, 'POST', { ...study, joint: true }), env, owner, false, true)
  ).json()
  const b = await (await api(path, 'POST', study)).json()
  const before = await state()
  assert.deepEqual(before.agenda, [])
  const items = [
    { studyId: a.id, focus: true, reason: '<!-- lang:es -->\nEnsayo\n<!-- lang:de -->\nVersuch' },
    { studyId: b.id, focus: false, reason: '' },
  ]
  const body = { revision: 0, items, author: 'untrusted@example.org' }
  assert.equal((await worker.fetch(request('/api/agenda', 'PUT', body), env)).status, 401)
  assert.equal(
    (await api('/api/agenda', 'PUT', body, { Origin: 'https://other.example.org' })).status,
    403,
  )
  assert.deepEqual((await state()).agenda, [])
  const first = await save(body)
  assert.equal(first.status, 200)
  assert.match(first.headers.get('Cache-Control'), /private, no-store/)
  const row = await first.json()
  assert.ok(Number.isFinite(Date.parse(row.createdAt)))
  assert.deepEqual(
    { ...row, items: JSON.parse(row.items) },
    {
      id: 1,
      revision: 1,
      items,
      author: owner,
      createdAt: row.createdAt,
    },
  )
  assert.deepEqual(await state(), { ...before, agenda: [row] })
  assert.equal((await save(body)).status, 409)
  const edits = [[items[1], { ...items[0], focus: false }], [items[0]]]
  const attempts = await Promise.all(
    edits.map((items, i) => save({ revision: 1, items }, i ? 'two@example.org' : owner)),
  )
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409])
  const winner = attempts.findIndex((r) => r.status === 200)
  const saved = await attempts[winner].json()
  assert.equal(saved.author, winner ? 'two@example.org' : owner)
  assert.equal(saved.revision, 2)
  assert.deepEqual(JSON.parse(saved.items), edits[winner])
  assert.deepEqual(await state(), { ...before, agenda: [saved] })
  const cleared = await (await save({ revision: 2, items: [] })).json()
  assert.equal(cleared.revision, 3)
  assert.equal(cleared.items, '[]')
  assert.deepEqual(await state(), { ...before, agenda: [cleared] })
  assert.equal((await save(body)).status, 409)
})

test('priorities reject malformed items, re-used studies, misplaced focus and unsupported revisions', async (t) => {
  const { api, state } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const { id: otherId } = await (await api('/api/studies', 'POST', study)).json()
  const row = { studyId, reason: '', focus: false }
  const put = (items, revision = 0) => api('/api/agenda', 'PUT', { items, revision })
  for (const revision of [-1, 0.5, '1', null, Number.MAX_SAFE_INTEGER])
    assert.equal((await put([], revision)).status, 400)
  assert.equal((await api('/api/agenda', 'PUT', { items: [] })).status, 400)
  for (const items of [
    {},
    null,
    JSON.stringify([row]),
    [null],
    [row, row],
    [row, { ...row, studyId: otherId, focus: true }],
    [{ ...row, studyId: 'invalid/id' }],
    [{ ...row, studyId: 'x'.repeat(65) }],
    [{ ...row, reason: 'x'.repeat(1001) }],
    [{ ...row, reason: ' Leading whitespace' }],
    [{ ...row, reason: '\u0000' }],
    [{ ...row, reason: '\ud800' }],
    [{ ...row, reason: 10 }],
    [{ ...row, focus: 1 }],
    [{ studyId, focus: true }],
    [{ ...row, extra: 'unexpected' }],
  ])
    assert.equal((await put(items)).status, 400)
  assert.equal((await put([{ ...row, reason: 'x'.repeat(400000) }])).status, 413)
  assert.deepEqual((await state()).agenda, [])
  assert.equal((await put([{ ...row, reason: 'x'.repeat(1000) }])).status, 200)
})

test('priorities track pending ideas across revisions and reject completed ideas on the next save', async (t) => {
  const { api, state, env } = fixtures(t)
  const { id } = await (await api('/api/studies', 'POST', { ...study, status: 'active' })).json()
  const row = { studyId: id, reason: '', focus: false }
  const save = (items, revision = 0) => api('/api/agenda', 'PUT', { items, revision })
  const edit = (revision, status) => api('/api/studies/' + id, 'PUT', { ...study, status, revision })
  const post = (revision, kind) =>
    api('/api/entries', 'POST', { studyId: id, body: 'Test', title: 'Test', revision, kind })
  assert.equal((await save([row])).status, 409)
  assert.equal((await post(1, 'experiment')).status, 201)
  assert.equal((await edit(1, 'idea')).status, 200)
  assert.equal((await post(2, 'hypothesis')).status, 201)
  assert.equal((await edit(2, 'active')).status, 200)
  const saved = await (await save([row])).json()
  assert.equal(saved.revision, 1)
  assert.equal((await save([row, { ...row, studyId: 'missing' }], 1)).status, 409)
  assert.equal((await post(3, 'experiment')).status, 201)
  assert.equal((await edit(3, 'idea')).status, 200)
  assert.equal((await save([row], 1)).status, 409)
  assert.deepEqual((await state()).agenda, [saved])
  assert.equal((await save([], 1)).status, 200)
  // Legacy records compare the entry's date against the earliest idea revision.
  const other = await (await api('/api/studies', 'POST', study)).json()
  const item = { ...row, studyId: other.id }
  const insert = env.DB.prepare(
    "INSERT INTO entries (id,studyId,title,body,kind,verdict,author,createdAt) VALUES (?,?,'T','T','finding','observation','a@example.org',?)",
  )
  insert.bind('old', other.id, '2000-01-01T00:00:00.000Z').run()
  assert.equal((await save([item], 2)).status, 200)
  insert.bind('same', other.id, other.updatedAt).run()
  assert.equal((await save([item], 3)).status, 409)
})

test('development tracks multiple pending ideas independently of focus, study revisions and approvals', async (t) => {
  const { api, state, env, request } = fixtures(t)
  const url = '/api/development'
  const owner = 'one@example.org'
  const other = 'two@example.org'
  const save = (body, user = owner) => serve(request(url, 'PUT', body), env, user, false, true)
  const { id: a } = await (
    await serve(request('/api/studies', 'POST', { ...study, joint: true }), env, owner, false, true)
  ).json()
  const { id: b } = await (await api('/api/studies', 'POST', study)).json()
  assert.equal((await api('/api/studies/' + a + '/approvals', 'POST', { revision: 1 })).status, 201)
  const items = [{ studyId: a, focus: true, reason: 'A synthetic focus' }]
  assert.equal((await api('/api/agenda', 'PUT', { revision: 0, items })).status, 200)
  const before = await state()
  assert.deepEqual(before.development, [])
  const start = { studyId: a, startedOn: '2024-02-29', revision: 0 }
  assert.equal((await worker.fetch(request(url, 'PUT', start), env)).status, 401)
  assert.equal((await api(url, 'PUT', start, { Origin: 'https://other.example.org' })).status, 403)
  assert.deepEqual(await state(), before)
  const response = await save({ ...start, author: other, createdAt: '2000-01-01T00:00:00Z' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('Cache-Control'), /private, no-store/)
  const rowA = await response.json()
  assert.deepEqual(rowA, { ...start, revision: 1, author: owner, createdAt: rowA.createdAt })
  assert.ok(Number.isFinite(Date.parse(rowA.createdAt)))
  assert.notEqual(rowA.createdAt, '2000-01-01T00:00:00Z')
  const rowB = await (await save({ ...start, studyId: b }, other)).json()
  assert.deepEqual(rowB, { ...start, studyId: b, revision: 1, author: other, createdAt: rowB.createdAt })
  const rows = (a, b) => [a, b].sort((x, y) => x.studyId.localeCompare(y.studyId))
  assert.deepEqual(await state(), { ...before, development: rows(rowA, rowB) })
  const edits = ['2024-02-28', '2024-03-01']
  const attempts = await Promise.all(
    edits.map((startedOn, i) => save({ ...start, revision: 1, startedOn }, i ? other : owner)),
  )
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409])
  const winner = attempts.findIndex((r) => r.status === 200)
  const saved = await attempts[winner].json()
  assert.equal(saved.author, winner ? other : owner)
  assert.equal(saved.startedOn, edits[winner])
  assert.equal(saved.revision, 2)
  const cleared = await (await save({ studyId: a, revision: 2, startedOn: null }, other)).json()
  assert.deepEqual(cleared, {
    studyId: a,
    revision: 3,
    startedOn: null,
    author: other,
    createdAt: cleared.createdAt,
  })
  assert.equal((await save(start)).status, 409)
  assert.deepEqual(await state(), { ...before, development: rows(cleared, rowB) })
  assert.equal((await save({ ...start, revision: 3 })).status, 200)
  const entry = { studyId: a, revision: 1, kind: 'experiment', title: 'Test', body: 'Test' }
  assert.equal((await api('/api/entries', 'POST', entry)).status, 409)
})

test('development validates IDs, revisions and civil days through UTC+14', async (t) => {
  const { api, state } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const start = { studyId, startedOn: '2024-02-29', revision: 0 }
  const put = (changes) => api('/api/development', 'PUT', { ...start, ...changes })
  assert.ok(isCalendarDay('0001-01-01'))
  assert.ok(isCalendarDay('2000-02-29'))
  assert.equal(maxCalendarDay('2023-12-31T09:59:59.999Z'), '2023-12-31')
  assert.equal(maxCalendarDay('2023-12-31T10:00:00.000Z'), '2024-01-01')
  assert.equal(maxCalendarDay('9999-12-31T23:59:59Z'), '9999-12-31')
  for (const studyId of [null, 0, 'invalid/id', ' a', 'x'.repeat(65), '', undefined])
    assert.equal((await put({ studyId })).status, 400)
  for (const revision of [undefined, -1, 1.5, '0', null, Number.MAX_SAFE_INTEGER])
    assert.equal((await put({ revision })).status, 400)
  for (const startedOn of [
    undefined,
    0,
    '',
    {},
    '0000-01-01',
    '1900-02-29',
    '2023-02-29',
    '2024-04-31',
    '2024-13-01',
    '2024-01-00',
    '2024-2-1',
    '2024-01-01 ',
    ' 2024-01-01',
    '2024-01-01T00:00:00Z',
  ]) {
    assert.equal(isCalendarDay(startedOn), false)
    assert.equal((await put({ startedOn })).status, 400)
  }
  assert.equal((await put({ studyId: 'missing' })).status, 409)
  assert.equal((await put({ revision: 1 })).status, 409)
  const lastDay = maxCalendarDay(new Date().toISOString())
  const future = new Date(Date.parse(lastDay) + 86400000).toISOString().slice(0, 10)
  assert.equal((await put({ startedOn: future })).status, 400)
  assert.deepEqual((await state()).development, [])
  assert.equal((await put({ startedOn: lastDay })).status, 200)
})

test('only current ideas without recorded work since the first idea revision can change development', async (t) => {
  const { api, state, env } = fixtures(t)
  const { id } = await (await api('/api/studies', 'POST', { ...study, status: 'active' })).json()
  const edit = (revision, status) => api('/api/studies/' + id, 'PUT', { ...study, status, revision })
  const post = (revision, kind) =>
    api('/api/entries', 'POST', { studyId: id, revision, kind, title: 'Test', body: 'Test' })
  const put = (studyId, revision, startedOn = '2024-02-29') =>
    api('/api/development', 'PUT', { studyId, revision, startedOn })
  assert.equal((await put(id, 0)).status, 409)
  assert.equal((await post(1, 'experiment')).status, 201)
  assert.equal((await edit(1, 'idea')).status, 200)
  assert.equal((await post(2, 'note')).status, 201)
  const first = await (await put(id, 0)).json()
  assert.equal(first.revision, 1)
  for (const [revision, status] of [
    [2, 'active'],
    [3, 'review'],
    [4, 'closed'],
  ]) {
    assert.equal((await edit(revision, status)).status, 200)
    assert.equal((await put(id, 1, null)).status, 409)
  }
  assert.equal((await edit(5, 'idea')).status, 200)
  assert.equal((await post(6, 'experiment')).status, 201)
  assert.equal((await edit(6, 'idea')).status, 200)
  assert.equal((await put(id, 1)).status, 409)
  assert.deepEqual((await state()).development, [first])
  const other = await (await api('/api/studies', 'POST', study)).json()
  const insert = env.DB.prepare(
    "INSERT INTO entries (id,studyId,title,body,kind,verdict,author,createdAt) VALUES (?,?,'T','T','finding','observation','a@example.org',?)",
  )
  insert.bind('old', other.id, '2000-01-01T00:00:00.000Z').run()
  assert.equal((await put(other.id, 0)).status, 200)
  insert.bind('same', other.id, other.updatedAt).run()
  assert.equal((await put(other.id, 1, null)).status, 409)
})
