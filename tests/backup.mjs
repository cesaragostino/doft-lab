import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '@zip.js/zip.js/lib/zip-core-custom.js'
import { writeBackup } from '../archive.ts'
import { readBackup } from '../tools/read-backup.mjs'

const markdown = '# Bitácora\n\nMedición de Δt 🔍\n'
const contents = new Map([
  ['a', new Blob(['tiempo,Δt\n1,2\n'])],
  ['b', new Blob(['tiempo,Δt\n3,4\n'])],
])
const load = async (file) => contents.get(file.id)
const signal = new AbortController().signal

function sample() {
  const stamp = { author: 'local@localhost', createdAt: '2026-01-01T00:00:00.000Z' }
  const studyId = 'test'
  const study = {
    ...stamp,
    id: studyId,
    title: 'Medición 🔍',
    topic: '',
    question: '¿Qué cambia?',
    updatedAt: stamp.createdAt,
    revision: 1,
    joint: 0,
    status: 'active',
    studyOutcome: null,
  }
  const approval = { ...stamp, studyId, revision: 1 }
  return {
    studies: [
      { ...study, revision: 2, updatedAt: '2026-01-02T00:00:00.123Z' },
      { ...study, id: 'next', status: 'idea' },
    ],
    history: [{ ...study, status: 'idea' }],
    development: [
      { ...approval, startedOn: '2026-01-01' },
      { ...approval, studyId: 'next', startedOn: null, revision: 2 },
    ],
    agenda: [
      {
        ...stamp,
        id: 1,
        revision: 4,
        items: JSON.stringify([
          {
            studyId: 'next',
            reason: '<!-- lang:es -->\nMedición\n<!-- lang:de -->\nMessung',
            focus: true,
          },
          { studyId, reason: '', focus: false },
        ]),
      },
    ],
    approvals: [approval],
    entries: [
      {
        ...approval,
        id: 'e',
        title: 'Observación',
        body: 'Δt ≠ 0',
        kind: 'finding',
        verdict: 'observation',
        trialOutcome: null,
        trialSummary: null,
        trialLimit: null,
        trialSource: null,
      },
    ],
    discussions: [],
    files: Array.from(contents, ([id, blob]) => ({
      ...stamp,
      studyId,
      id,
      name: 'Datos de medición.CSV',
      size: blob.size,
    })),
    sources: [
      {
        ...stamp,
        id: 's',
        name: 'Reloj',
        sourceVersion: 'v1',
        locator: 'serie.csv',
        sha256: '',
        method: 'Observación',
        nominal: '1.00',
        tick: '99',
        step: '0.01000',
        stride: '4',
        tolerance: '0.01',
        unit: 'u.t.',
      },
    ],
    sourceLinks: [{ ...approval, sourceId: 's' }],
    assessments: [
      {
        ...stamp,
        id: 'a',
        entryId: 'e',
        edition: 1,
        umfVersion: 'demo',
        claim: 'Orden',
        origin: '',
        horizon: '',
        metric: '',
        baseline: '',
        holdout: '',
        reason: 'Exploración',
        result: 'untested',
      },
    ],
  }
}

async function unpack(blob) {
  const reader = new ZipReader(new BlobReader(blob), { useWebWorkers: false })
  try {
    const parts = new Map()
    for (const entry of await reader.getEntries()) {
      parts.set(entry.filename, await entry.getData(new BlobWriter(), { checkSignature: true }))
    }
    return parts
  } finally {
    await reader.close()
  }
}

// Repack from scratch so every ZIP member has a valid CRC, even after tampering.
async function repack(parts) {
  const writer = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  for (const [name, data] of parts) await writer.add(name, new BlobReader(data))
  return writer.close()
}

test('exporta y lee una copia vacía sin solicitar adjuntos', async () => {
  const empty = Object.fromEntries(Object.keys(sample()).map((key) => [key, []]))
  const blob = await writeBackup(empty, '', assert.fail, signal, () => {})
  assert.deepEqual(await readBackup(blob, assert.fail), empty)
})

test('conserva Unicode, historial, conversaciones y archivos homónimos con sus sumas SHA-256', async () => {
  const records = sample()
  Object.assign(records.studies[0], { status: 'closed', studyOutcome: 'partial' })
  records.history.push({ ...records.studies[0] })
  Object.assign(records.studies[0], { revision: 3, studyOutcome: 'achieved' })
  const { author, createdAt } = records.entries[0]
  records.entries.push({
    ...records.entries[0],
    id: 'test1',
    kind: 'experiment',
    verdict: null,
    trialOutcome: 'negative',
    trialSummary: 'Predicción descartada',
    trialLimit: 'Sólo para la serie A',
    trialSource: 'serie.csv',
  })
  records.discussions.push(
    { id: 'p2', entryId: 'test1', parentId: 'p1', body: 'Sólo la A', author, createdAt },
    {
      id: 'p1',
      entryId: 'test1',
      parentId: null,
      body: '¿Y la serie B?',
      author: 'b@example.org',
      createdAt,
    },
  )
  const progress = []
  const blob = await writeBackup(records, markdown, load, signal, (...args) => progress.push(args))
  assert.deepEqual(progress, [
    [0, 2],
    [1, 2],
    [2, 2],
  ])
  const parts = await unpack(blob)
  assert.equal(await parts.get('bitacora.md').text(), markdown)
  assert.deepEqual(JSON.parse(await parts.get('records.json').text()), records)
  const manifest = JSON.parse(await parts.get('manifest.json').text())
  assert.equal(manifest.version, 6)
  assert.deepEqual(manifest.items.map((item) => item.path).sort(), [
    'attachments/a.csv',
    'attachments/b.csv',
    'bitacora.md',
    'records.json',
  ])
  for (const item of manifest.items) {
    const data = parts.get(item.path)
    assert.equal(item.size, data.size)
    assert.equal(
      item.sha256,
      createHash('sha256')
        .update(new Uint8Array(await data.arrayBuffer()))
        .digest('hex'),
    )
  }

  const restored = new Map()
  const result = await readBackup(blob, async (file, data) => {
    assert.ok(data instanceof Blob)
    assert.deepEqual(
      file,
      records.files.find((f) => f.id === file.id),
    )
    assert.ok(!restored.has(file.id))
    restored.set(file.id, await data.text())
  })
  assert.deepEqual(result, records)
  assert.equal(restored.size, 2)
  for (const [id, data] of contents) assert.equal(restored.get(id), await data.text())
})

test('lee v1 a v5 sin inferir fechas, resultados ni balances y exige el esquema de cada versión', async () => {
  const records = sample()
  records.studies[0].status = 'closed'
  const v5 = structuredClone(records)
  for (const s of [...v5.studies, ...v5.history]) delete s.studyOutcome
  const { discussions, ...v4 } = structuredClone(v5)
  for (const entry of v4.entries) {
    for (const field of ['trialOutcome', 'trialSummary', 'trialLimit', 'trialSource'])
      delete entry[field]
  }
  const { development, ...v3 } = v4
  const { agenda, ...v2 } = v3
  const { studies, history, entries, files, approvals } = v2
  const legacy = { studies, history, entries, files, approvals }
  const parts = await unpack(await writeBackup(records, markdown, load, signal, () => {}))
  async function fixture(version, data) {
    const manifest = JSON.parse(await parts.get('manifest.json').text())
    manifest.version = version
    const json = JSON.stringify(data)
    const part = new Blob([json])
    Object.assign(
      manifest.items.find((item) => item.path === 'records.json'),
      {
        size: part.size,
        sha256: createHash('sha256').update(json).digest('hex'),
      },
    )
    parts.set('manifest.json', new Blob([JSON.stringify(manifest)]))
    parts.set('records.json', part)
    return repack(parts)
  }
  const restoredFiles = []
  const restored = await readBackup(await fixture(1, legacy), async (file, blob) => {
    restoredFiles.push(file.id)
    assert.equal(await blob.text(), await contents.get(file.id).text())
  })
  assert.deepEqual(restoredFiles, ['a', 'b'])
  assert.deepEqual(restored, {
    ...legacy,
    studies: records.studies,
    history: records.history,
    entries: records.entries,
    discussions,
    sources: [],
    sourceLinks: [],
    assessments: [],
    agenda: [],
    development: [],
  })
  assert.deepEqual(await readBackup(await fixture(2, v2)), { ...records, agenda: [], development: [] })
  assert.deepEqual(await readBackup(await fixture(3, v3)), { ...records, development: [] })
  assert.deepEqual(await readBackup(await fixture(4, v4)), records)
  assert.deepEqual(await readBackup(await fixture(5, v5)), records)
  assert.deepEqual(
    await readBackup(await writeBackup(restored, markdown, load, signal, () => {})),
    restored,
  )
  await assert.rejects(
    writeBackup(legacy, markdown, load, signal, () => {}),
    /once listas/,
  )
  for (const [version, invalid] of [
    [1, records],
    [1, { ...legacy, sources: [] }],
    [2, legacy],
    [2, { ...v2, sourceLinks: undefined }],
    [2, { ...v2, assessments: [{ ...records.assessments[0], edition: 2 }] }],
    [2, { ...v2, sources: [{ ...records.sources[0], extra: true }] }],
    [2, { ...v2, sourceLinks: [{ ...records.sourceLinks[0], author: undefined }] }],
    [2, records],
    ['2', v2],
    [3, v2],
    [3, { ...v3, agenda: [{ ...agenda[0], items: '[' }] }],
    [3, { ...v3, agenda: [...agenda, ...agenda] }],
    [3, records],
    [4, v3],
    [4, { ...v4, development: null }],
    [4, { ...v4, development: [...development, ...development] }],
    [4, { ...v4, development: [{ ...development[0], studyId: 'missing' }] }],
    [4, { ...v4, development: [{ ...development[0], startedOn: '2025-02-29' }] }],
    [4, { ...v4, development: [{ ...development[0], extra: true }] }],
    [4, { ...v4, entries: records.entries }],
    [4, records],
    [5, v4],
    [5, { ...v5, entries: v4.entries }],
    [5, { ...v5, discussions: null }],
    [5, { ...v5, studies: records.studies }],
    [5, { ...v5, history: records.history }],
    [5, records],
    [6, v5],
    [7, records],
  ]) {
    const delivered = []
    await assert.rejects(
      readBackup(await fixture(version, invalid), async (file) => delivered.push(file.id)),
    )
    assert.deepEqual(delivered, [])
  }
})

test('descarta la exportación si recibe un adjunto truncado o si se cancela a mitad de la descarga', async () => {
  await assert.rejects(
    writeBackup(
      sample(),
      markdown,
      async () => new Blob(['x']),
      signal,
      () => {},
    ),
  )
  const controller = new AbortController()
  const requests = []
  await assert.rejects(
    writeBackup(
      sample(),
      markdown,
      async (file) => {
        requests.push(file.id)
        controller.abort()
        return load(file)
      },
      controller.signal,
      () => {},
    ),
    { name: 'AbortError' },
  )
  assert.deepEqual(requests, ['a'])
})

test('rechaza un adjunto adulterado aunque el tamaño y el CRC del ZIP sean válidos', async () => {
  const parts = await unpack(await writeBackup(sample(), markdown, load, signal, () => {}))
  const changed = 'attachments/a.csv'
  const original = parts.get(changed)
  const replacement = contents.get('b')
  assert.equal(original.size, replacement.size)
  assert.notEqual(await original.text(), await replacement.text())
  parts.set(changed, replacement)
  const corrupted = await repack(parts)
  assert.equal(await (await unpack(corrupted)).get(changed).text(), await replacement.text())
  await assert.rejects(readBackup(corrupted))
})

test('rechaza archivos faltantes, sobrantes o con rutas inválidas aunque figuren en el índice', async () => {
  const parts = await unpack(await writeBackup(sample(), markdown, load, signal, () => {}))
  const path = 'attachments/a.csv'
  const missing = new Map(parts)
  missing.delete(path)
  await assert.rejects(readBackup(await repack(missing)))
  const extra = new Map(parts)
  extra.set('attachments/extra.csv', parts.get(path))
  await assert.rejects(readBackup(await repack(extra)))
  const extraIndex = JSON.parse(await parts.get('manifest.json').text())
  extraIndex.items.push({
    ...extraIndex.items.find((item) => item.path === path),
    path: 'attachments/extra.csv',
  })
  extra.set('manifest.json', new Blob([JSON.stringify(extraIndex)]))
  await assert.rejects(readBackup(await repack(extra)))
  for (const invalid of ['../a.csv', 'attachments/otro.csv']) {
    const renamed = new Map(missing)
    renamed.set(invalid, parts.get(path))
    const manifest = JSON.parse(await parts.get('manifest.json').text())
    manifest.items.find((item) => item.path === path).path = invalid
    renamed.set('manifest.json', new Blob([JSON.stringify(manifest)]))
    await assert.rejects(readBackup(await repack(renamed)))
  }
})

test('impide exportar y restaurar una imagen falsa aunque tenga sumas válidas', async () => {
  const records = sample()
  records.files[0].name = 'imagen.png'
  await assert.rejects(writeBackup(records, markdown, load, signal, () => {}))

  const image = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), contents.get('a').slice(8)])
  const valid = await writeBackup(
    records,
    markdown,
    async (f) => (f.id === 'a' ? image : load(f)),
    signal,
    () => {},
  )
  assert.deepEqual(await readBackup(valid), records)
  const parts = await unpack(valid)
  const manifest = JSON.parse(await parts.get('manifest.json').text())
  const path = 'attachments/a.png'
  parts.set(path, contents.get('a'))
  manifest.items.find((item) => item.path === path).sha256 = createHash('sha256')
    .update(await contents.get('a').text())
    .digest('hex')
  parts.set('manifest.json', new Blob([JSON.stringify(manifest)]))
  const restored = []
  await assert.rejects(readBackup(await repack(parts), async (file) => restored.push(file.id)))
  assert.ok(!restored.includes(records.files[0].id))
})
