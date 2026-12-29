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
  db.exec(readFileSync(new URL('../migrations/0006_trials.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../migrations/0007_study_outcome.sql', import.meta.url), 'utf8'))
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
  for (const path of ['/', '/api/state', '/api/labels', '/api/glossary', '/api/files/some-id']) {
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

async function signedRequests(t, request, env) {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }
  const issuer = 'https://' + env.ACCESS_TEAM_DOMAIN
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), issuer + '/cdn-cgi/access/certs')
    return Response.json({ keys: [jwk] })
  })
  return async function session(overrides = {}, path = '/api/state', method = 'GET', data, headers) {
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
      request(path, method, data, { ...headers, 'Cf-Access-Jwt-Assertion': token }),
      env,
    )
  }
}

test('Access verifies signed app identity, allowlist, audience and expiration', async (t) => {
  const { request, env } = fixtures(t)
  const session = await signedRequests(t, request, env)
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

test('invalid reviewer configuration or overlapping roles fail closed', async (t) => {
  const { request, env } = fixtures(t)
  for (const invalid of [
    '',
    '{',
    'null',
    '[]',
    'false',
    '{"bad":["entry"]}',
    '{"*@example.org":["entry"]}',
    '{"user@*.org":["entry"]}',
    '{"ONE@example.org":["entry"]}',
    '{"guest@example.org":["*"]}',
    '{"guest@example.org":["entry","entry"]}',
    '{"guest@example.org":["entry/1"]}',
    '{"guest@example.org":"entry"}',
    '{"guest@example.org":[]}',
    '{"guest@example.org":[1]}',
    '{"guest@example.org":["entry"],"GUEST@example.org":["other"]}',
    '{"guest@example.org":["entry"],"guest@example.org":["other"]}',
  ]) {
    env.REVIEWER_TRIALS = invalid
    assert.equal((await worker.fetch(request('/api/state'), env)).status, 503)
  }
})

const glossaryTerm = {
  id: 'counter',
  group: 'measures',
  es: ['Contador', 'Cuenta los eventos.'],
  en: ['Counter', 'Counts events.'],
  de: ['Zähler', 'Zählt Ereignisse.'],
  tags: ['count'],
}

test('reviewers only read and discuss their assigned trials, without editorial privileges', async (t) => {
  const { api, request, env, stored } = fixtures(t)
  env.ACCESS_TEAM_DOMAIN = 'review-test.cloudflareaccess.com'
  env.ALLOWED_EMAILS = 'one@example.org'
  const session = await signedRequests(t, request, env)
  const guest = (...args) => session({ email: 'guest@example.org' }, ...args)
  const other = (...args) => session({ email: 'other@example.org' }, ...args)
  assert.equal((await guest()).status, 403)

  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const studyPath = '/api/studies/' + studyId
  const add = async (title, kind = 'experiment') =>
    (await api('/api/entries', 'POST', { studyId, title, kind, revision: 1, body: title })).json()
  const trial = await add('Trial A')
  const second = await add('Trial B')
  const privateNote = await add('Private note', 'note')
  await api('/api/studies', 'POST', { ...study, title: 'Other study' })
  await api(studyPath + '/approvals', 'POST', { revision: 1 })
  await api(studyPath, 'PUT', { ...study, revision: 1, title: 'Revised title' })
  const form = new FormData()
  form.set('studyId', studyId)
  form.set('file', new File(['Not shared'], 'private.txt'))
  const file = await (await api('/api/files', 'POST', form)).json()
  const label = { field: 'title', original: 'Test', de: 'Versuch' }
  const note = { field: 'readingNote', original: 'counter', es: 'Nota privada' }
  const station = { field: 'stations', original: JSON.stringify(['entry', trial.id]), codes: ['E8'] }
  stored.set('presentation/labels.json', new Blob([JSON.stringify([label, note, station])]))
  env.REVIEWER_TRIALS = JSON.stringify({
    'GUEST@example.org': [trial.id, privateNote.id, 'unknown'],
    'other@example.org': [second.id],
  })
  const editor = await (await session()).json()
  assert.equal(editor.reviewer, undefined)
  assert.equal(editor.collaboration, false)
  assert.equal(editor.entries.length, 3)
  assert.equal(editor.approvals.length, 1)
  assert.equal(editor.history.length, 1)
  assert.equal(editor.files[0].id, file.id)
  assert.deepEqual(await (await session({}, '/api/labels')).json(), [label, note, station])
  assert.equal(await (await guest('/')).text(), 'app')
  assert.deepEqual(await (await guest('/api/labels')).json(), [])
  const view = await (await guest()).json()
  const terms = [
    glossaryTerm,
    { ...glossaryTerm, id: 'hidden' },
    { ...glossaryTerm, id: 'unmarked' },
    { ...glossaryTerm, id: 'string' },
  ]
  stored.set(
    'presentation/glossary.json',
    new Blob([
      JSON.stringify([
        { ...glossaryTerm, review: true, extra: 'not shared' },
        { ...terms[1], review: false },
        terms[2],
        { ...terms[3], review: 'true' },
      ]),
    ]),
  )
  assert.deepEqual(await (await session({}, '/api/glossary')).json(), terms)
  assert.deepEqual(await (await guest('/api/glossary')).json(), [glossaryTerm])
  assert.deepEqual(await (await guest('/api/labels')).json(), [])
  assert.deepEqual(await (await guest()).json(), view)
  assert.deepEqual(await (await session()).json(), editor)
  assert.equal(view.reviewer, true)
  assert.equal(view.collaboration, false)
  assert.equal(view.user, 'guest@example.org')
  assert.deepEqual(view.entries, [trial])
  assert.deepEqual(view.studies, [
    {
      id: studyId,
      title: study.title,
      question: '',
      topic: '',
      author: '',
      createdAt: '',
      updatedAt: '',
      status: 'review',
      studyOutcome: null,
      revision: 0,
      joint: 0,
    },
  ])
  for (const key of [
    'files',
    'approvals',
    'agenda',
    'development',
    'history',
    'sources',
    'sourceLinks',
    'assessments',
    'discussions',
  ])
    assert.deepEqual(view[key], [])

  const path = '/api/discussions'
  const data = { entryId: trial.id, body: 'Question', author: 'one@example.org' }
  for (const [url, method] of [
    ['/', 'POST'],
    ['/api/files/' + file.id, 'GET'],
    ['/api/files', 'POST'],
    ['/api/glossary', 'PUT'],
    ['/api/labels', 'POST'],
    [studyPath + '/approvals', 'POST'],
    [studyPath, 'PUT'],
    ['/api/studies', 'POST'],
    ['/api/agenda', 'PUT'],
    ['/api/development', 'PUT'],
    ['/api/entries', 'POST'],
    ['/api/sources', 'POST'],
    ['/api/source-links', 'POST'],
    ['/api/assessments', 'POST'],
    [path, 'GET'],
    [path, 'DELETE'],
  ])
    assert.equal((await guest(url, method, method === 'GET' ? undefined : data)).status, 403)
  assert.equal((await guest(path, 'POST', data, { Origin: 'https://other.example.org' })).status, 403)
  assert.equal((await guest(path, 'POST', { ...data, entryId: second.id })).status, 403)
  assert.equal((await guest(path, 'POST', { ...data, entryId: privateNote.id })).status, 404)
  const root = await (await guest(path, 'POST', data)).json()
  assert.equal(root.author, 'guest@example.org')
  const reply = await (
    await session({}, path, 'POST', { ...data, parentId: root.id, body: 'Reply' })
  ).json()
  assert.equal(reply.author, 'one@example.org')
  const third = await (await guest(path, 'POST', { ...data, parentId: reply.id })).json()
  assert.equal(third.parentId, reply.id)
  assert.equal((await other(path, 'POST', data)).status, 403)
  assert.equal(
    (await other(path, 'POST', { ...data, entryId: second.id, parentId: root.id })).status,
    404,
  )
  const separate = await (await other(path, 'POST', { ...data, entryId: second.id })).json()
  assert.equal(separate.author, 'other@example.org')
  const otherView = await (await other()).json()
  assert.deepEqual(otherView.entries, [second])
  assert.deepEqual(otherView.discussions, [separate])
  assert.deepEqual(await (await guest()).json(), { ...view, discussions: [root, reply, third] })
  const after = await (await session()).json()
  assert.deepEqual(after, { ...editor, discussions: [root, reply, third, separate] })
  delete env.REVIEWER_TRIALS
  assert.equal((await guest()).status, 403)
  assert.equal((await guest(path, 'POST', data)).status, 403)
})

test('reader package configuration rejects ambiguous, broad or overlapping grants', async (t) => {
  const { request, env } = fixtures(t)
  const grant = { studyId: 'a', revision: 1, entries: ['b'], files: [] }
  const list = JSON.stringify([grant])
  for (const invalid of [
    '',
    '{',
    'null',
    '[]',
    'false',
    '{"guest@example.org":[]}',
    '{"guest@example.org":[null]}',
    '{"guest@example.org":' + list + ',"guest@example.org":' + list + '}',
    '{"guest@example.org":' + list + ',"GUEST@example.org":' + list + '}',
    '{"guest@example.org":' + list.replace('"revision":1', '"revision":1,"revision":2') + '}',
    '{"guest@example.org":' + JSON.stringify([grant, grant]) + '}',
    '{"ONE@example.org":' + list + '}',
    '{"*@example.org":' + list + '}',
    ...[
      { studyId: '*' },
      { studyId: '../a' },
      { revision: '1' },
      { revision: 0 },
      { revision: 1.1 },
      { entries: [] },
      { entries: ['e', 'e'] },
      { entries: ['*'] },
      { files: undefined },
      { files: ['f', 'f'] },
      { files: ['*'] },
      { files: 'file' },
      { files: [1] },
      { all: true },
    ].map((change) => JSON.stringify({ 'guest@example.org': [{ ...grant, ...change }] })),
  ]) {
    env.READER_PACKAGES = invalid
    assert.equal((await worker.fetch(request('/api/state'), env)).status, 503)
  }
})

test('readers get only explicitly selected historical texts and files, even via direct links', async (t) => {
  const { env, api, request, stored } = fixtures(t)
  env.ACCESS_TEAM_DOMAIN = 'reader-test.cloudflareaccess.com'
  env.ALLOWED_EMAILS = 'one@example.org'
  const session = await signedRequests(t, request, env)
  const guest = (...args) => session({ email: 'guest@example.org' }, ...args)
  const create = async (title) => (await api('/api/studies', 'POST', { ...study, title })).json()
  const { id: studyId } = await create('Private study title')
  const { id: otherId } = await create('Another study')
  const add = async (title, kind = 'note', id = studyId, revision = 1) =>
    (
      await api('/api/entries', 'POST', {
        studyId: id,
        revision,
        title,
        kind,
        body: 'Text ' + title,
        verdict: kind === 'finding' ? 'observation' : null,
      })
    ).json()
  const attach = async (name, id = studyId) => {
    const form = new FormData()
    form.set('studyId', id)
    form.set('file', new File([name], name))
    return (await api('/api/files', 'POST', form)).json()
  }
  const finding = await add('Historical finding', 'finding')
  const first = await attach('first.txt')
  const note = await add('Historical note')
  const second = await attach('second.txt')
  const trial = await add('Experiment', 'experiment')
  const other = await add('Other', 'note', otherId)
  const otherFile = await attach('other.txt', otherId)
  const hidden = await attach('hidden.txt')
  await add('Unlisted')
  const path = '/api/studies/' + studyId
  await api(path + '/approvals', 'POST', { revision: 1 })
  await api(path, 'PUT', { ...study, revision: 1, title: 'New title' })
  const recent = await add('New note', 'note', studyId, 2)
  const grant = { studyId, revision: 1, entries: [note.id, finding.id], files: [second.id, first.id] }
  const filePath = (f) => '/api/files/' + f.id
  const share = (packages) => {
    env.READER_PACKAGES = JSON.stringify({ 'GUEST@example.org': packages })
  }
  const post = { entryId: trial.id, body: 'Private discussion' }
  await api('/api/discussions', 'POST', post)
  stored.set(
    'presentation/glossary.json',
    new Blob([
      JSON.stringify([
        { ...glossaryTerm, review: true },
        { ...glossaryTerm, id: 'secret' },
      ]),
    ]),
  )
  const baseline = await (await session()).json()
  share([grant])
  assert.equal((await worker.fetch(request(filePath(first)), env)).status, 401)
  assert.equal((await session({ email: 'another@example.org' }, filePath(first))).status, 403)
  assert.equal((await guest('/')).status, 200)
  const state = async () => (await guest()).json()
  const view = await state()
  assert.equal(view.reviewer, true)
  assert.equal(view.collaboration, false)
  assert.deepEqual(view.readings, [
    {
      studyId,
      revision: 1,
      entries: [note, finding].map(({ id, title, body, kind }) => ({ id, title, body, kind })),
      files: [second, first].map(({ id, name, size }) => ({ id, name, size })),
    },
  ])
  for (const key of [
    'studies',
    'entries',
    'history',
    'discussions',
    'approvals',
    'agenda',
    'development',
    'assessments',
    'files',
    'sources',
    'sourceLinks',
  ])
    assert.deepEqual(view[key], [])
  assert.deepEqual(await (await guest('/api/glossary')).json(), [glossaryTerm])
  assert.deepEqual(await (await guest('/api/labels')).json(), [])
  for (const file of [first, second]) {
    const response = await guest(filePath(file))
    assert.equal(response.status, 200)
    assert.match(response.headers.get('Cache-Control'), /no-store/)
    assert.equal(await response.text(), file.name)
  }
  for (const file of [hidden, otherFile]) assert.equal((await guest(filePath(file))).status, 403)
  for (const [url, method] of [
    [filePath(first), 'PUT'],
    ['/api/discussions', 'POST'],
    ['/api/entries', 'POST'],
    [path + '/approvals', 'POST'],
    [path, 'PUT'],
    ['/api/files', 'POST'],
  ])
    assert.equal((await guest(url, method, post)).status, 403)
  assert.deepEqual(await (await session()).json(), baseline)

  // Invalid scope or a missing item blocks all access to the affected package.
  const otherGrant = { studyId: otherId, revision: 1, entries: [other.id], files: [] }
  for (const change of [
    { revision: 2 },
    { studyId: otherId },
    { entries: [note.id, trial.id] },
    { entries: [note.id, other.id] },
    { entries: [note.id, recent.id] },
    { entries: [note.id, 'missing'] },
    { files: [first.id, 'missing'] },
    { files: [first.id, otherFile.id] },
  ]) {
    share([{ ...grant, ...change }])
    assert.deepEqual((await state()).readings, [])
    assert.equal((await guest(filePath(first))).status, 403)
    assert.equal((await guest(filePath(otherFile))).status, 403)
  }
  share([otherGrant, grant])
  assert.deepEqual(
    (await state()).readings.map((r) => r.studyId),
    [otherId, studyId],
  )
  assert.equal((await guest(filePath(otherFile))).status, 403)

  // Discussion access remains an independent, revocable grant for a trial.
  env.REVIEWER_TRIALS = JSON.stringify({ 'guest@example.org': [trial.id] })
  const both = await state()
  assert.equal(both.readings.length, 2)
  assert.deepEqual(both.entries, [trial])
  assert.equal(both.discussions.length, 1)
  assert.equal((await guest('/api/discussions', 'POST', { ...post, entryId: note.id })).status, 403)
  assert.equal((await guest('/api/discussions', 'POST', post)).status, 201)
  delete env.READER_PACKAGES
  assert.equal((await state()).readings, undefined)
  assert.equal((await guest(filePath(first))).status, 403)
  delete env.REVIEWER_TRIALS
  assert.equal((await guest()).status, 403)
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

test('the study outcome belongs to a closed revision and never follows a reopened study', async (t) => {
  const { api, state } = fixtures(t)
  const closed = { ...study, status: 'closed' }
  for (const invalid of [
    { ...closed, studyOutcome: 'negative' },
    { ...closed, studyOutcome: '' },
    { ...closed, studyOutcome: false },
    { ...study, studyOutcome: 'partial' },
  ])
    assert.equal((await api('/api/studies', 'POST', invalid)).status, 400)
  const create = async (body) => (await api('/api/studies', 'POST', body)).json()
  assert.equal((await create(closed)).studyOutcome, null)
  const saved = await create({ ...closed, studyOutcome: 'partial' })
  assert.equal(saved.studyOutcome, 'partial')
  const path = '/api/studies/' + saved.id
  const edit = (data) => api(path, 'PUT', { ...closed, ...data })
  assert.equal((await edit({ revision: 1, status: 'active', studyOutcome: 'failed' })).status, 400)
  assert.equal((await edit({ revision: 1, studyOutcome: 'supported' })).status, 400)
  assert.equal((await state()).history.length, 0)
  const keep = await (await edit({ revision: 1, title: 'New title' })).json()
  assert.equal(keep.studyOutcome, 'partial')
  assert.equal((await edit({ revision: 1, studyOutcome: 'achieved' })).status, 409)
  const reset = await (await edit({ revision: 2, studyOutcome: null })).json()
  assert.equal(reset.studyOutcome, null)
  const failed = await (await edit({ revision: 3, studyOutcome: 'failed' })).json()
  assert.equal(failed.studyOutcome, 'failed')
  assert.equal((await api(path + '/approvals', 'POST', { revision: 4 })).status, 201)
  const reopened = await (await edit({ revision: 4, status: 'active' })).json()
  assert.equal(reopened.studyOutcome, null)
  const reclosed = await (await edit({ revision: 5 })).json()
  assert.equal(reclosed.studyOutcome, null)
  const inconclusive = await (await edit({ revision: 6, studyOutcome: 'inconclusive' })).json()
  assert.equal(inconclusive.studyOutcome, 'inconclusive')
  const final = await (await edit({ revision: 7, studyOutcome: 'achieved' })).json()
  assert.equal(final.studyOutcome, 'achieved')
  const data = await state()
  assert.deepEqual(
    data.studies.find((s) => s.id === saved.id),
    final,
  )
  assert.deepEqual(
    data.history.sort((a, b) => a.revision - b.revision),
    [saved, keep, reset, failed, reopened, reclosed, inconclusive],
  )
  assert.deepEqual(
    data.approvals.map((a) => a.revision),
    [4],
  )
  assert.deepEqual(data.entries, [])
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

test('trial outcomes and scope are optional as a group, only for experiments', async (t) => {
  const { api, state } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const entry = { studyId, revision: 1, kind: 'experiment', title: 'Test', body: 'Method' }
  const post = (data) => api('/api/entries', 'POST', { ...entry, ...data })
  const legacy = await (await post({})).json()
  for (const key of ['trialOutcome', 'trialSummary', 'trialLimit', 'trialSource'])
    assert.equal(legacy[key], null)
  const trial = { trialOutcome: 'undetected', trialSummary: ' Summary ', trialLimit: ' Scope ' }
  for (const overrides of [
    { kind: 'note' },
    { kind: 'finding', verdict: 'observation' },
    { verdict: 'observation' },
    { trialOutcome: 'observation' },
    { trialOutcome: null },
    { trialSummary: undefined },
    { trialLimit: '  ' },
    { trialSummary: 'x'.repeat(501) },
    { trialLimit: 'x'.repeat(1001) },
    { trialSource: 'x'.repeat(301) },
  ]) {
    assert.equal((await post({ ...trial, ...overrides })).status, 400)
  }
  assert.equal((await post({ trialSource: 'Source' })).status, 400)
  for (const trialOutcome of ['positive', 'negative', 'undetected', 'inconclusive']) {
    const res = await post({ ...trial, trialOutcome })
    assert.equal(res.status, 201)
    const result = await res.json()
    assert.equal(result.trialOutcome, trialOutcome)
    assert.equal(result.verdict, null)
    assert.equal(result.trialSummary, 'Summary')
    assert.equal(result.trialLimit, 'Scope')
    assert.equal(result.trialSource, null)
  }
  const withSource = await (await post({ ...trial, trialSource: ' Source ' })).json()
  assert.equal(withSource.trialSource, 'Source')
  const { entries, approvals, assessments } = await state()
  assert.equal(entries.length, 6)
  assert.deepEqual(
    entries.find((e) => e.id === withSource.id),
    withSource,
  )
  assert.deepEqual(approvals, [])
  assert.deepEqual(assessments, [])
})

test('a discussion stays with one immutable experiment across study revisions', async (t) => {
  const { api, state, env, request } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const entry = { studyId, revision: 1, kind: 'experiment', title: 'Test', body: 'Method' }
  const { id: entryId } = await (await api('/api/entries', 'POST', entry)).json()
  const path = '/api/discussions'
  const post = (data) => api(path, 'POST', { entryId, ...data })
  const first = await post({
    parentId: null,
    body: '  First 🔎  ',
    author: 'fake',
    id: 'fake',
    createdAt: 'fake',
  })
  assert.equal(first.status, 201)
  const root = await first.json()
  assert.equal(root.entryId, entryId)
  assert.equal(root.parentId, null)
  assert.equal(root.body, 'First 🔎')
  assert.equal(root.author, 'local@localhost')
  assert.notEqual(root.id, 'fake')
  assert.equal(new Date(root.createdAt).toISOString(), root.createdAt)

  const updated = { ...study, title: 'Updated', revision: 1 }
  assert.equal((await api('/api/studies/' + studyId, 'PUT', updated)).status, 200)
  const before = await state()
  assert.deepEqual(before.discussions, [root])
  assert.equal(before.entries[0].revision, 1)
  const req = request(path, 'POST', { entryId, parentId: root.id, body: 'Reply', author: 'fake' })
  const reply = await (await serve(req, env, 'two@example.org', false, true)).json()
  assert.equal(reply.author, 'two@example.org')
  assert.equal(reply.parentId, root.id)
  const nested = await (await post({ parentId: reply.id, body: 'x'.repeat(5000) })).json()
  assert.equal(nested.parentId, reply.id)
  assert.equal((await api(path, 'PUT', nested)).status, 404)
  assert.equal((await api(path + '/' + root.id, 'DELETE')).status, 404)
  assert.deepEqual(await state(), { ...before, discussions: [root, reply, nested] })
})

test('discussion writes require authentication, same origin and a parent from the same experiment', async (t) => {
  const { api, state, env, request } = fixtures(t)
  const { id: studyId } = await (await api('/api/studies', 'POST', study)).json()
  const add = async (kind) =>
    (
      await (
        await api('/api/entries', 'POST', {
          studyId,
          revision: 1,
          kind,
          title: 'Test',
          body: 'Body',
        })
      ).json()
    ).id
  const entryId = await add('experiment')
  const other = await add('experiment')
  const note = await add('note')
  const path = '/api/discussions'
  const data = { entryId, parentId: null, body: 'Comment' }
  assert.equal((await worker.fetch(request(path, 'POST', data), env)).status, 401)
  assert.equal((await api(path, 'POST', data, { Origin: 'https://other.example.org' })).status, 403)
  const post = (patch) => api(path, 'POST', { ...data, ...patch })
  const root = await (await post({})).json()
  for (const patch of [
    { entryId: 'missing' },
    { entryId: note },
    { parentId: 'missing' },
    { entryId: other, parentId: root.id },
  ])
    assert.equal((await post(patch)).status, 404)
  for (const patch of [
    { entryId: null },
    { parentId: '' },
    { body: [] },
    { body: '\n \t' },
    { body: 'x'.repeat(5001) },
    { body: 'a\0b' },
    { body: '\ud800' },
  ])
    assert.equal((await post(patch)).status, 400)
  assert.deepEqual((await state()).discussions, [root])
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
      ...(kind === 'experiment'
        ? { trialOutcome: 'negative', trialSummary: 'Summary', trialLimit: 'Scope' }
        : {}),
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
  const experiment = await post('experiment')
  assert.equal(experiment.status, 201)
  assert.equal((await post('finding')).status, 201)
  assert.equal((await api(path, 'PUT', { ...study, revision: 1, joint: false })).status, 200)
  const entryId = (await experiment.json()).id
  const reply = await api('/api/discussions', 'POST', { entryId, body: 'Question' })
  assert.equal(reply.status, 201)
  assert.equal((await post('experiment')).status, 409)
  assert.equal((await post('experiment', 2)).status, 409)
  const data = await state()
  assert.deepEqual(
    data.approvals.map((a) => a.revision),
    [1, 1],
  )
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

for (const [section, row] of [
  ['labels', { field: 'readingNote', original: 'counter', es: 'Cómo leer el contador' }],
  ['glossary', glossaryTerm],
]) {
  test(
    'presentation ' + section + ' is optional, private, and separate from records and attachments',
    async (t) => {
      const { env, api, stored, state } = fixtures(t)
      const key = 'presentation/' + section + '.json'
      const url = '/api/' + section
      const original = await state()
      assert.deepEqual(await (await api(url)).json(), [])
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
    },
  )
}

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
