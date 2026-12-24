import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { archiveColumns, validateRecords } from '../archive-state.ts'

function snapshot() {
  const createdAt = '2024-02-29T11:00:00.000Z'
  const author = 'a@example.org'
  const studyId = 'test_1-ABC'
  const study = {
    id: studyId,
    title: 'Medición',
    topic: '',
    question: '¿Qué cambia?',
    createdAt,
    updatedAt: createdAt,
    author,
    revision: 1,
    joint: 1,
    status: 'active',
  }
  const approval = { studyId, revision: 1, author, createdAt }
  return {
    studies: [{ ...study, revision: 2, updatedAt: '2024-03-01T00:00:00.123Z' }],
    history: [{ ...study, status: 'idea' }],
    agenda: [
      {
        id: 1,
        revision: 2,
        createdAt,
        author,
        items: JSON.stringify([{ studyId, reason: 'Abrir la comparación', focus: true }]),
      },
    ],
    entries: [
      { ...approval, id: 'e', title: 'Prueba', body: '🔍', kind: 'finding', verdict: 'supported' },
    ],
    approvals: [approval, { ...approval, author: 'b@example.org' }],
    files: [{ studyId, author, createdAt, id: 'f', name: 'Medición.PDF', size: 20 * 1024 * 1024 }],
    sources: [
      {
        id: 's',
        name: 'Medición',
        sourceVersion: '1',
        locator: 'serie.csv',
        sha256: 'a'.repeat(64),
        method: 'Muestreo periódico',
        nominal: '1.00',
        tick: '99',
        step: '0.01000',
        stride: '4',
        tolerance: '0.01',
        unit: 'u.t.',
        author,
        createdAt,
      },
    ],
    sourceLinks: [{ ...approval, sourceId: 's' }],
    assessments: [
      {
        id: 'a',
        entryId: 'e',
        edition: 1,
        umfVersion: 'demo:A',
        claim: 'Orden',
        origin: 'Primera muestra',
        horizon: 'Cinco pasos',
        metric: 'Aciertos',
        baseline: 'Media',
        holdout: 'Serie B',
        reason: 'Sin diferencia',
        result: 'inconclusive',
        author,
        createdAt,
      },
    ],
  }
}

test('acepta la demo migrada con fechas sin milisegundos y entradas sin versión', () => {
  const db = new DatabaseSync(':memory:')
  try {
    for (const file of [
      'migrations/0001_lab.sql',
      'tools/demo.sql',
      'migrations/0002_joint.sql',
      'migrations/0003_evidence.sql',
      'migrations/0004_agenda.sql',
    ]) {
      db.exec(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
    }
    const data = Object.fromEntries(
      Object.keys(snapshot()).map((key) => [key, db.prepare('SELECT * FROM ' + key).all()]),
    )
    assert.equal(data.entries[0].revision, null)
    validateRecords(data)
  } finally {
    db.close()
  }
})

test('acepta el historial aprobado sin modificar datos y permite nombres de archivo repetidos', () => {
  const data = snapshot()
  data.files.push({ ...data.files[0], id: 'g', size: 1 })
  const original = structuredClone(data)
  validateRecords(data)
  assert.deepEqual(data, original)
  validateRecords(Object.fromEntries(Object.keys(data).map((key) => [key, []])))
})

test('exige sólo las nueve listas y los campos de la base, sin exponer datos en errores', () => {
  for (const value of [null, [], {}, { ...snapshot(), files: {} }, { ...snapshot(), user: 'privado' }]) {
    assert.throws(() => validateRecords(value), Error)
  }
  const data = snapshot()
  data.studies[0].privado = 'privado'
  assert.throws(() => validateRecords(data), /^Error: Campos incorrectos en studies, fila 1\.$/)
  delete data.studies[0].privado
  delete data.studies[0].topic
  assert.throws(() => validateRecords(data), /Campos incorrectos/)
  data.studies[0] = null
  assert.throws(() => validateRecords(data), /Campos incorrectos/)
})

test('valida tipos, longitudes, fechas de calendario y metadatos de archivos', () => {
  for (const [table, field, badValues] of [
    ['studies', 'id', ['', '../x', 'x'.repeat(65), 'a.b', 'a/b', 1]],
    ['studies', 'createdAt', ['2025-02-29T12:00:00Z', '2024-01-01', '2024-01-01T24:00:00Z', null]],
    ['studies', 'joint', [true, '1', 2]],
    ['studies', 'status', ['invalid']],
    ['studies', 'revision', [0, -1, '1', 1.5, Number.MAX_SAFE_INTEGER + 1]],
    ['history', 'title', ['', ' ', 'x'.repeat(161), 'a\0b', '\ud800']],
    ['studies', 'question', ['x'.repeat(12001)]],
    ['studies', 'topic', ['x'.repeat(81), 0]],
    ['entries', 'kind', ['result']],
    ['entries', 'body', ['x'.repeat(50001), null]],
    ['entries', 'verdict', ['active']],
    ['approvals', 'author', ['', 'a', 'a @b']],
    [
      'files',
      'name',
      [
        '../x.txt',
        'a\\b.md',
        'x.svg',
        'a\u202e.txt',
        'a\n.txt',
        'a\u0301.txt',
        'x'.repeat(237) + '.png',
      ],
    ],
    ['files', 'size', [0, 1.5, 20 * 1024 * 1024 + 1, '1']],
    ['sources', 'name', [1, 'a'.repeat(161)]],
    ['sources', 'step', [0.01, null]],
    ['sourceLinks', 'revision', [0, -1, '1', null]],
    ['assessments', 'edition', [0, -1, 1.5, '1']],
    ['assessments', 'result', ['observation', 'withdrawn', null]],
    ['agenda', 'id', [0, 2, '1', true]],
    ['agenda', 'revision', [0, '1', 2.5, null]],
    ['agenda', 'items', [null, [], 'ä'.repeat(170000)]],
  ]) {
    for (const invalid of badValues) {
      const data = snapshot()
      data[table][0][field] = invalid
      assert.throws(() => validateRecords(data), new RegExp('Campo ' + field + ' inválido en ' + table))
    }
  }
})

test('rechaza claves duplicadas y referencias huérfanas en todas las listas', () => {
  for (const key of Object.keys(snapshot())) {
    const data = snapshot()
    data[key].push({ ...data[key][0] })
    assert.throws(() => validateRecords(data), /duplicad|misma cuenta/)
    if (key === 'studies' || key === 'sources' || key === 'agenda') continue
    data[key].pop()
    if (key === 'assessments') {
      data[key][0].entryId = 'otra'
      assert.throws(() => validateRecords(data), /hallazgo/)
      continue
    }
    data[key][0][key === 'history' ? 'id' : 'studyId'] = 'otra'
    assert.throws(() => validateRecords(data), /estudio|versión/)
  }
})

test('valida la agenda guardada aunque la idea ya tenga un hallazgo o cambie de estado', () => {
  const data = snapshot()
  validateRecords(data)
  data.history[0].status = 'active'
  assert.throws(() => validateRecords(data), /estudio/)
  data.studies[0].status = 'idea'
  validateRecords(data)
  const item = JSON.parse(data.agenda[0].items)[0]
  for (const bad of [
    '{contenido privado',
    'null',
    JSON.stringify([item, item]),
    JSON.stringify([{ ...item, studyId: 'otro' }]),
    JSON.stringify([{ ...item, reason: 'A'.repeat(1001) }]),
    JSON.stringify([{ ...item, focus: 1 }]),
    JSON.stringify([{ ...item, hidden: 1 }]),
  ]) {
    data.agenda[0].items = bad
    assert.throws(() => validateRecords(data), /^Error: (La lista de prioridades|Una prioridad)/)
  }
})

test('exige historial continuo, estable y referencias a versiones existentes', () => {
  for (const [list, patch] of [
    ['studies', { revision: Number.MAX_SAFE_INTEGER }],
    ['history', { revision: 2 }],
    ['history', { joint: 0 }],
    ['history', { createdAt: '2024-02-28T11:00:00.000Z' }],
    ['entries', { revision: 3 }],
    ['entries', { revision: null }],
    ['approvals', { revision: 3 }],
    ['sourceLinks', { sourceId: 'otra' }],
    ['sourceLinks', { revision: 3 }],
  ]) {
    const data = snapshot()
    Object.assign(data[list][0], patch)
    assert.throws(() => validateRecords(data), /historial|versión|versiones/)
  }
})

test('exige resultado sólo para hallazgos y dos cuentas distintas en la misma versión conjunta', () => {
  const data = snapshot()
  data.assessments = []
  const entry = data.entries[0]
  entry.verdict = null
  assert.throws(() => validateRecords(data), /hallazgo/)
  entry.kind = 'experiment'
  entry.verdict = 'observation'
  assert.throws(() => validateRecords(data), /hallazgo/)
  entry.verdict = null
  validateRecords(data)
  data.approvals[1].author = data.approvals[0].author.toUpperCase()
  assert.throws(() => validateRecords(data), /author/)
  data.approvals[1].author = data.approvals[0].author
  data.approvals[1].revision = 2
  assert.throws(() => validateRecords(data), /aprobaciones/)
  data.approvals = []
  entry.kind = 'finding'
  entry.verdict = 'observation'
  assert.throws(() => validateRecords(data), /aprobaciones/)
  entry.kind = 'note'
  entry.verdict = null
  validateRecords(data)
})

test('acepta referencias históricas y actuales y exige relojes completos o en blanco', () => {
  const data = snapshot()
  data.sourceLinks.push({ ...data.sourceLinks[0], revision: 2 })
  validateRecords(data)
  const source = data.sources[0]
  source.tick = ''
  assert.throws(() => validateRecords(data), /fuente/)
  Object.assign(source, { nominal: '', step: '', tolerance: '', stride: '', unit: '' })
  validateRecords(data)
  source.sha256 = 'invalid'
  assert.throws(() => validateRecords(data), /fuente/)
})

test('sólo evalúa hallazgos y exige el protocolo salvo para pruebas no realizadas', () => {
  const data = snapshot()
  const a = data.assessments[0]
  a.holdout = ''
  assert.throws(() => validateRecords(data), /evaluación/)
  a.result = 'untested'
  validateRecords(data)
  Object.assign(data.entries[0], { kind: 'note', verdict: null })
  assert.throws(() => validateRecords(data), /hallazgo/)
})

test('cada hallazgo y versión UMF lleva ediciones consecutivas desde uno en cualquier orden', () => {
  const data = snapshot()
  const a = data.assessments[0]
  data.entries.push({ ...data.entries[0], id: 'e2' })
  data.assessments.unshift(
    { ...a, edition: 2, id: 'a2' },
    { ...a, umfVersion: 'demo:B', id: 'b1' },
    { ...a, entryId: 'e2', id: 'c1' },
  )
  validateRecords(data)
  for (const edition of [1, 3, Number.MAX_SAFE_INTEGER]) {
    data.assessments[0].edition = edition
    assert.throws(() => validateRecords(data), /ediciones/)
  }
  data.assessments[0].edition = 2
  data.assessments[1].edition = 2
  assert.throws(() => validateRecords(data), /ediciones/)
})

test('las columnas de restauración reproducen las nueve listas en SQLite con claves foráneas', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('PRAGMA foreign_keys = ON')
    for (const file of ['0001_lab.sql', '0002_joint.sql', '0003_evidence.sql', '0004_agenda.sql']) {
      db.exec(readFileSync(new URL('../migrations/' + file, import.meta.url), 'utf8'))
    }
    const records = snapshot()
    const restored = {}
    for (const [table, keys] of Object.entries(archiveColumns)) {
      const statement = db.prepare(
        'INSERT INTO ' +
          table +
          ' (' +
          keys.join(',') +
          ') VALUES (' +
          keys.map(() => '?').join(',') +
          ')',
      )
      for (const row of records[table]) statement.run(...keys.map((k) => row[k]))
      restored[table] = db
        .prepare('SELECT * FROM ' + table)
        .all()
        .map((row) => ({ ...row }))
    }
    assert.deepEqual(restored, records)
    validateRecords(restored)
  } finally {
    db.close()
  }
})
