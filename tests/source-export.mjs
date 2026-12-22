import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceCsv } from '../src/sourceExport.ts'
import { parseCsv } from '../src/csv.ts'

const source = {
  id: 'foo-1',
  name: 'A, "B" · τ',
  sourceVersion: 'v1',
  locator: 'data.csv · 2',
  sha256: 'a'.repeat(64),
  nominal: '5',
  tick: '4999',
  step: '0.00100',
  stride: '8',
  tolerance: '0.01',
  unit: 's',
  method: 'Método\r\nlínea 2',
  author: 'private@example.org',
  createdAt: '2026-01-01',
}
test('CSV de fuentes conserva escala, signo, orden y procedencia sin datos de la cuenta', () => {
  const text = sourceCsv([source, { ...source, id: 'foo-2', tick: '5100' }])
  assert.ok(text.startsWith('\ufeff'))
  assert.ok(text.endsWith('\r\n'))
  assert.ok(!text.includes(source.author))
  const { header, rows } = parseCsv(text)
  assert.equal(header.length, 16)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows[0], [
    source.id,
    source.name,
    source.sourceVersion,
    source.locator,
    source.sha256,
    '5',
    '4.99900',
    '-0.00100',
    '4999',
    '0.00100',
    '8',
    '0.00800',
    '0.01',
    'true',
    's',
    source.method,
  ])
  assert.equal(rows[1][0], 'foo-2')
  assert.equal(rows[1][header.indexOf('within_tolerance')], 'false')
})
test('CSV de referencias no inventa un reloj y protege los campos de texto de las hojas de cálculo', () => {
  const doc = {
    ...source,
    nominal: '',
    step: '',
    tick: '',
    stride: '',
    tolerance: '',
    unit: '',
    name: '=2+2',
    method: '@formula',
    locator: '+123',
  }
  const {
    rows: [row],
  } = parseCsv(sourceCsv([doc]))
  assert.deepEqual(row.slice(5, 15), Array(10).fill(''))
  assert.equal(row[1], "'=2+2")
  assert.equal(row[3], "'+123")
  assert.equal(row[15], "'@formula")
})
