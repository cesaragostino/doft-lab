import { BlobReader, BlobWriter, ZipReader } from '@zip.js/zip.js/lib/zip-core-custom.js'
import {
  attachmentPath,
  checksum,
  documentLimit,
  fileLimit,
  format,
  itemLimit,
  manifestLimit,
  version,
  verifyAttachment,
} from '../archive.ts'
import { decodeRecords } from '../archive-state.ts'

function limit(path) {
  if (path === 'manifest.json') return manifestLimit
  if (path === 'bitacora.md' || path === 'records.json') return documentLimit
  if (/^attachments\/[\w-]{1,64}\.[a-z0-9]{2,4}$/.test(path)) return fileLimit
  throw new Error('El ZIP incluye una ruta no admitida.')
}

function parseManifest(manifest, entries) {
  if (
    manifest?.format !== format ||
    Object.keys(manifest).length !== 4 ||
    (manifest.version !== 1 && manifest.version !== version) ||
    typeof manifest.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(manifest.createdAt)) ||
    new Date(manifest.createdAt).toISOString() !== manifest.createdAt ||
    !Array.isArray(manifest.items) ||
    manifest.items.length !== entries.size - 1
  )
    throw new Error('Formato de copia desconocido o índice incompleto.')
  const items = new Map()
  for (const item of manifest.items) {
    if (
      !item ||
      Object.keys(item).length !== 3 ||
      item.path === 'manifest.json' ||
      items.has(item.path) ||
      !entries.has(item.path) ||
      entries.get(item.path).uncompressedSize !== item.size ||
      typeof item.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.sha256)
    )
      throw new Error('El índice de la copia no coincide con el ZIP.')
    items.set(item.path, item)
  }
  return items
}

// No file is extracted to disk. Callers that persist data must stage it until this promise resolves.
export async function readBackup(blob, onFile = async () => {}) {
  const zip = new ZipReader(new BlobReader(blob), { useWebWorkers: false })
  const entries = new Map()
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      const path = entry.filename
      if (
        entries.size >= itemLimit ||
        entries.has(path) ||
        entry.directory ||
        entry.encrypted ||
        entry.compressionMethod !== 0 ||
        entry.uncompressedSize !== entry.compressedSize ||
        entry.uncompressedSize > limit(path)
      )
        throw new Error('El ZIP contiene archivos no admitidos o repetidos.')
      entries.set(path, entry)
    }
    const extract = async (path) => {
      const entry = entries.get(path)
      if (!entry) throw new Error('Falta un archivo obligatorio en la copia.')
      const data = await entry.getData(new BlobWriter(), {
        checkSignature: true,
        checkOverlappingEntry: true,
      })
      if (data.size !== entry.uncompressedSize) throw new Error('Archivo truncado en la copia.')
      return data
    }
    const decoder = new TextDecoder('utf-8', { fatal: true })
    const json = async (blob) => JSON.parse(decoder.decode(await blob.arrayBuffer()))
    const manifest = await json(await extract('manifest.json'))
    const items = parseManifest(manifest, entries)
    const checked = async (path) => {
      const data = await extract(path)
      if ((await checksum(data)) !== items.get(path)?.sha256)
        throw new Error('La suma de verificación no coincide en ' + path)
      return data
    }
    const records = decodeRecords(await json(await checked('records.json')), manifest.version)
    if (records.files.length + 3 !== entries.size) throw new Error('Cantidad de adjuntos incorrecta.')
    await checked('bitacora.md')
    for (const file of records.files) {
      const path = attachmentPath(file)
      const data = await checked(path)
      await verifyAttachment(file, data)
      await onFile(file, data)
    }
    return records
  } finally {
    await zip.close()
  }
}
