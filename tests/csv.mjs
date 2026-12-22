import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCsv } from '../src/csv.ts'

test('lee encabezados con BOM, decimales, espacios, ceros y campos vacíos intactos', () => {
  const input = '\ufeffid,tiempo,valor,observación\r\n007,3.01000,"0,04",\r\n2,,+6,"  ✓  "\r\n'
  assert.deepEqual(parseCsv(input), {
    header: ['id', 'tiempo', 'valor', 'observación'],
    rows: [
      ['007', '3.01000', '0,04', ''],
      ['2', '', '+6', '  ✓  '],
    ],
  })
  assert.deepEqual(parseCsv('a,b\nx,'), { header: ['a', 'b'], rows: [['x', '']] })
  assert.deepEqual(parseCsv('a,b\n'), { header: ['a', 'b'], rows: [] })
})

test('conserva comillas dobles, saltos de línea citados y valores de texto literal', () => {
  const input = '"frase","otros, datos"\n"«A""B»\r\nC",<tag>\r"línea\nsiguiente",=3+4'
  assert.deepEqual(parseCsv(input), {
    header: ['frase', 'otros, datos'],
    rows: [
      ['«A"B»\r\nC', '<tag>'],
      ['línea\nsiguiente', '=3+4'],
    ],
  })
})

test('detecta filas desiguales, comillas inválidas y datos sin encabezado', () => {
  for (const text of [
    '',
    '\ufeff',
    ',,\n',
    'a,b\nx',
    'a,b\nx,y,z',
    'a\n"x',
    'a\n"x"y',
    'a\nx"y',
    'a\n\0',
  ]) {
    assert.equal(parseCsv(text), null, text)
  }
  assert.equal(parseCsv('x,'.repeat(128) + 'x'), null)
  assert.equal(parseCsv('x\n' + 'y'.repeat(65537)), null)
})

test('lee más de 35 mil filas de 15 columnas sin modificar el número de registros', () => {
  const columns = Array.from({ length: 15 }, (_, i) => 'v' + i).join(',')
  const row = Array(15).fill('0.12000').join(',') + '\r\n'
  const data = parseCsv(columns + '\r\n' + row.repeat(35001))
  assert.equal(data.rows.length, 35001)
  assert.equal(data.rows.at(-1)[14], '0.12000')
})
