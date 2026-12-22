import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-custom.js'
import { fileLimit } from '../archive.ts'
import { readPackage } from '../src/packageReader.ts'

async function zip(items) {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false, dataDescriptor: false })
  for (const [name, body, options] of items)
    await writer.add(name, body === null ? undefined : new BlobReader(new Blob([body])), options)
  return writer.close()
}

test('el visor conserva rutas, bytes y huella sin interpretar contenido ni asignar MIME', async () => {
  const nested = 'ejemplo/medición.py'
  const text = 'print("ejemplo")\n'.repeat(1000)
  const bytes = Uint8Array.of(0, 1, 255)
  const data = await zip([
    ['ejemplo/', null, { directory: true }],
    [nested, text],
    ['ejemplo/img/muestra.bin', bytes, { level: 0 }],
    ['muestra.html', '<b>test</b>'],
    ['vacío', ''],
  ])
  const { digest, members } = await readPackage(data)
  assert.equal(
    digest,
    createHash('sha256')
      .update(new Uint8Array(await data.arrayBuffer()))
      .digest('hex'),
  )
  assert.deepEqual(
    members.map((m) => m.path),
    [nested, 'ejemplo/img/muestra.bin', 'muestra.html', 'vacío'],
  )
  assert.equal(members[0].size, Buffer.byteLength(text))
  assert.equal(await (await members[0].read()).text(), text)
  assert.deepEqual(new Uint8Array(await (await members[1].read()).arrayBuffer()), bytes)
  const html = await members[2].read()
  assert.equal(html.type, '')
  assert.equal(await html.text(), '<b>test</b>')
  assert.equal((await members[3].read()).size, 0)
  assert.equal(await (await members[0].read()).text(), text)
})

test('el visor rechaza rutas inseguras, ambiguas y duplicadas', async () => {
  for (const name of [
    '../x',
    '/x',
    'C:/x',
    'a//b',
    'a/./b',
    'a\\b',
    'a/\u202eb',
    'a/'.repeat(520) + 'z',
  ]) {
    await assert.rejects(readPackage(await zip([[name, 'x']])), undefined, name)
  }
  for (const paths of [
    ['a', 'a/b'],
    ['a/b', 'a'],
    ['é', 'e\u0301'],
  ])
    await assert.rejects(readPackage(await zip(paths.map((name) => [name, 'x']))))
  await assert.rejects(readPackage(await zip([['enlace', 'x', { unixMode: 0o120777 }]])))
  await assert.rejects(readPackage(await zip([['a/', null, { directory: true }]])))
  await assert.rejects(readPackage(new Blob(['inválido'])))
})

test('el visor detiene la lectura de un archivo truncado o alterado', async () => {
  const data = await zip([['f', 'contenido de prueba', { level: 0 }]])
  const buffer = Buffer.from(await data.arrayBuffer())
  buffer[buffer.indexOf('contenido')] ^= 1
  const { members } = await readPackage(new Blob([buffer]))
  await assert.rejects(members[0].read())
})

// Set consistent local and central size fields so checks comparing the two
// headers alone would pass. The actual stream still has to match.
function setSize(buffer, n) {
  for (const [signature, offset] of [
    ['PK\x03\x04', 22],
    ['PK\x01\x02', 24],
  ]) {
    let position = buffer.indexOf(signature)
    while (position >= 0) {
      buffer.writeUInt32LE(n, position + offset)
      position = buffer.indexOf(signature, position + 4)
    }
  }
  return new Blob([buffer])
}

test('el visor limita los tamaños declarados y los bytes que se descomprimen', async () => {
  await assert.rejects(readPackage(new Blob([new Uint8Array(fileLimit + 1)])))
  const buffer = Buffer.from(await (await zip([['f', 'a'.repeat(100000)]])).arrayBuffer())
  await assert.rejects(readPackage(setSize(buffer, fileLimit + 1)))
  const { members } = await readPackage(setSize(buffer, 1))
  await assert.rejects(members[0].read())
})

test('el visor limita el total de archivos y el volumen acumulado antes de extraerlos', async () => {
  const folders = Array.from({ length: 1001 }, (_, i) => ['dir' + i + '/', null, { directory: true }])
  await assert.rejects(readPackage(await zip(folders)), /límite de archivos/)
  const data = await zip(['a', 'b', 'c', 'd'].map((name) => [name, 'texto']))
  const inflated = setSize(Buffer.from(await data.arrayBuffer()), fileLimit)
  await assert.rejects(readPackage(inflated), /límite de lectura/)
})

test('cancelar la apertura o una lectura no impide volver a consultar el archivo', async () => {
  const data = await zip([['f', 'prueba']])
  const cancelled = AbortSignal.abort()
  await assert.rejects(readPackage(data, cancelled), { name: 'AbortError' })
  const { members } = await readPackage(data)
  await assert.rejects(members[0].read(cancelled), { name: 'AbortError' })
  assert.equal(await (await members[0].read()).text(), 'prueba')
})
