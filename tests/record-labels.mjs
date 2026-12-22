import test from 'node:test'
import assert from 'node:assert/strict'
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
