import test from 'node:test'
import assert from 'node:assert/strict'
import { readGlossary } from '../glossary.ts'
import { indexLabels, readLabels } from '../record-labels.ts'

test('localized display and search respect source text and field boundaries', () => {
  const item = Object.freeze({ field: 'title', original: 'Medición', de: 'Messung', en: 'Measurement' })
  const catalog = indexLabels([item, { field: 'name', original: 'Medición', de: 'Messreihe' }])
  assert.equal(catalog('es').label('title', 'Medición'), item.original)
  assert.equal(catalog('de').label('title', 'Medición'), 'Messung')
  assert.equal(catalog('en').label('title', 'Medición'), 'Measurement')
  assert.equal(catalog('de').label('title', 'Medición v2'), 'Medición v2')
  assert.equal(catalog('de').label('name', 'Medición'), 'Messreihe')
  assert.equal(catalog('en').label('name', 'Medición'), 'Medición')
  assert.equal(catalog('de').label('topic', 'Medición'), 'Medición')
  assert.equal(catalog('de').terms('title', 'Medición'), 'Medición Messung Measurement')
  assert.equal(catalog('de').label('title', undefined), '')
  assert.equal(item.original, 'Medición')
})

test('unsupported or malformed labels leave the original available', () => {
  assert.deepEqual(readLabels(null), [])
  assert.deepEqual(
    readLabels([
      null,
      42,
      {},
      { field: 'title', original: 'X', en: 3, de: '  ' },
      { field: 'body', original: 'X', de: 'Y' },
      { field: 'name', original: 'X', de: 'a'.repeat(8193) },
    ]),
    [],
  )
  assert.equal(indexLabels([])('de').label('title', 'constructor'), 'constructor')
  assert.equal(
    indexLabels([{ field: 'title', original: '__proto__', de: 'A' }])('de').label('title', '__proto__'),
    'A',
  )
})

test('source aliases require the exact id and original value independently for name and method', () => {
  const source = Object.freeze({ id: 'sensor-1', name: 'A1', method: 'Muestreo' })
  const catalog = indexLabels([
    {
      field: 'sourceName',
      original: JSON.stringify([source.id, source.name]),
      es: 'Sensor 1',
      en: 'Probe 1',
    },
    {
      field: 'sourceMethod',
      original: JSON.stringify([source.id, source.method]),
      es: 'Muestreo continuo',
      de: 'Laufende Messung',
    },
    { field: 'name', original: source.name, de: 'Gerät' },
    { field: 'method', original: source.method, en: 'Sampling' },
  ])
  const es = catalog('es')
  assert.equal(es.sourceName(source), 'Sensor 1')
  assert.equal(es.sourceMethod(source), 'Muestreo continuo')
  assert.equal(es.label('name', source.name), 'A1')
  assert.equal(es.label('method', source.method), 'Muestreo')
  assert.equal(catalog('de').sourceName(source), 'Gerät')
  assert.equal(catalog('en').sourceMethod(source), 'Sampling')
  for (const term of [
    'A1',
    'Muestreo',
    'Sensor 1',
    'Probe 1',
    'Muestreo continuo',
    'Laufende Messung',
    'Gerät',
    'Sampling',
  ])
    assert.ok(es.sourceTerms(source).includes(term), term)

  const other = { ...source, id: 'sensor-2' }
  assert.equal(es.sourceName(other), other.name)
  assert.equal(es.sourceMethod(other), other.method)
  assert.doesNotMatch(es.sourceTerms(other), /Sensor 1|Probe 1|continuo|Laufende/)
  const renamed = { ...source, name: 'a1' }
  assert.equal(es.sourceName(renamed), renamed.name)
  assert.equal(es.sourceMethod(renamed), 'Muestreo continuo')
  assert.doesNotMatch(es.sourceTerms(renamed), /Sensor 1|Probe 1/)
  const revised = { ...source, method: 'Muestreo ' }
  assert.equal(es.sourceName(revised), 'Sensor 1')
  assert.equal(es.sourceMethod(revised), revised.method)
  assert.doesNotMatch(es.sourceTerms(revised), /continuo|Laufende/)
})

test('Spanish reading notes are presentation text only, separate from original record fields', () => {
  const note = { field: 'readingNote', original: 'sensor', es: 'Cómo leer el sensor', de: 'Lesehilfe' }
  const overrides = ['name', 'method', 'title', 'body', 'claim'].map((field) => ({
    ...note,
    field,
    de: undefined,
  }))
  assert.deepEqual(readLabels(overrides), [])
  const labels = indexLabels([note, ...overrides])
  assert.equal(labels('es').mapText('readingNote', 'sensor'), note.es)
  assert.equal(labels('de').mapText('readingNote', 'sensor'), note.de)
  assert.equal(labels('en').mapText('readingNote', 'sensor'), undefined)
  assert.equal(labels('es').mapText('mapHint', 'sensor'), undefined)
  assert.equal(labels('es').label('title', 'sensor'), 'sensor')
  assert.equal(labels('de').terms('name', 'sensor'), 'sensor')
})

const term = {
  id: 'sensor-1',
  group: 'measures',
  es: ['Sensor', 'Registra señales.'],
  en: ['Sensor', 'Records signals.'],
  de: ['Sensor', 'Zeichnet Signale auf.'],
}

test('glossary projects only term fields and grants reviewer visibility only for boolean true', () => {
  const terms = [undefined, false, 'true', 1, true].map((review, index) => ({
    ...term,
    id: 'term-' + index,
    review,
    extra: 'not for display',
  }))
  const visible = terms.map(({ id }) => ({ ...term, id, tags: [] }))
  assert.deepEqual(readGlossary(terms), visible)
  assert.deepEqual(readGlossary(terms, true), [visible[4]])
  const tagged = { ...term, tags: ['sample'] }
  assert.deepEqual(readGlossary([tagged, { ...term, group: 'model' }]), [tagged])
})

test('glossary skips malformed terms without hiding valid ones or reserving their ids', () => {
  for (const invalid of [null, {}, '[]', Array(301).fill(term)])
    assert.deepEqual(readGlossary(invalid), [])
  const invalidFields = [
    { id: 'Invalid' },
    { id: 'a'.repeat(49) },
    { id: '../term' },
    { group: 'all' },
    { es: undefined },
    { en: 'only a title' },
    { de: ['a'] },
    { de: ['a', 'b', 'c'] },
    { es: ['  ', 'ok'] },
    { en: ['a', 1] },
    { de: ['a'.repeat(111), 'ok'] },
    { es: ['ok', 'x'.repeat(1201)] },
    { tags: null },
    { tags: [false] },
    { tags: [' '] },
    { tags: ['a'.repeat(97)] },
    { tags: Array(26).fill('ok') },
  ]
  const invalid = [
    null,
    42,
    {},
    ...invalidFields.map((fields) => ({ ...term, ...fields, review: true })),
  ]
  assert.deepEqual(readGlossary(invalid), [])
  assert.deepEqual(readGlossary(invalid, true), [])
  assert.deepEqual(readGlossary([...invalid, term]), [{ ...term, tags: [] }])
})

test('station tags use the record identity, never the title or the parent study', () => {
  const raw = [
    { field: 'stations', original: JSON.stringify(['study', 'x', 2]), codes: ['E10', 'E1', 'E1'] },
    { field: 'stations', original: JSON.stringify(['entry', 'x']), codes: ['E7'] },
    { field: 'stations', original: JSON.stringify(['assessment', 'x']), codes: ['E3', 'E9'] },
  ]
  const st = { id: 'x', title: 'A', revision: 2 }
  for (const language of ['es', 'en', 'de']) {
    const c = indexLabels(readLabels(raw))(language)
    assert.equal(c.hasStations, true)
    assert.deepEqual(c.stations(st), ['E1', 'E10'])
    assert.deepEqual(c.stations({ ...st, revision: 3 }), [])
    assert.deepEqual(c.stations({ ...st, kind: 'experiment', studyId: 'x' }), ['E7'])
    assert.deepEqual(c.stations({ ...st, id: 'y', kind: 'experiment', studyId: 'x' }), [])
    assert.deepEqual(c.stations({ id: 'x', entryId: 'x' }), ['E3', 'E9'])
    assert.equal(c.label('title', st.title), 'A')
  }
})
test('invalid station metadata fails closed while translations survive', async () => {
  const { stationQuery } = await import('../stations.ts')
  const row = { field: 'stations', original: '["entry","id"]', codes: ['E10'] }
  const translation = { field: 'title', original: 'Red', en: 'Network', de: 'Netz' }
  const invalid = [
    ...[
      'null',
      '[123]',
      'x',
      '["study","id"]',
      '["study","id",0]',
      '["entry","id",1]',
      '["other","id"]',
    ].map((original) => ({ ...row, original })),
    ...[['E11'], ['E1', 'unknown'], [], null, 'E1', Array(11).fill('E2')].map((codes) => ({
      ...row,
      codes,
    })),
  ]
  assert.deepEqual(readLabels([...invalid, translation]), [translation])
  assert.equal(indexLabels(invalid)('es').hasStations, false)
  assert.equal(stationQuery(' e10 '), 'E10')
  assert.equal(stationQuery('#E1'), 'E1')
  assert.equal(stationQuery('E100'), undefined)
  assert.equal(stationQuery('test E1'), undefined)
  assert.equal(stationQuery('S2'), undefined)
})
