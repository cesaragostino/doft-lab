import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { validateRecords } from '../archive-state.ts'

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
    history: [study],
    entries: [
      { ...approval, id: 'e', title: 'Prueba', body: '🔍', kind: 'finding', verdict: 'supported' },
    ],
    approvals: [approval, { ...approval, author: 'b@example.org' }],
    files: [{ studyId, author, createdAt, id: 'f', name: 'Medición.PDF', size: 20 * 1024 * 1024 }],
  }
}

test('acepta la demo migrada con fechas sin milisegundos y entradas sin versión', () => {
  const db = new DatabaseSync(':memory:')
  try {
    for (const file of ['migrations/0001_lab.sql', 'tools/demo.sql', 'migrations/0002_joint.sql']) {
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
  validateRecords({ studies: [], history: [], entries: [], approvals: [], files: [] })
})

test('exige sólo las cinco listas y los campos de la base, sin exponer datos en errores', () => {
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
    if (key === 'studies') continue
    data[key].pop()
    data[key][0][key === 'history' ? 'id' : 'studyId'] = 'otra'
    assert.throws(() => validateRecords(data), /estudio|versión/)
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
  ]) {
    const data = snapshot()
    Object.assign(data[list][0], patch)
    assert.throws(() => validateRecords(data), /historial|versión|versiones/)
  }
})

test('exige resultado sólo para hallazgos y dos cuentas distintas en la misma versión conjunta', () => {
  const data = snapshot()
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
