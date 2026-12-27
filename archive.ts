// The ZIP is also a readable folder. Stored entries need no codecs or background workers.
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-custom.js'
import { validateRecords, type RecordsSnapshot } from './archive-state.ts'
import { validImageHeader, type Attachment } from './shared.ts'

export const format = 'doft-lab'
export const version = 6
export const manifestLimit = 16 * 1024 ** 2
export const documentLimit = 128 * 1024 ** 2
export const fileLimit = 20 * 1024 ** 2
export const itemLimit = 100000

type Item = { path: string; size: number; sha256: string }

// Never interpret a file's display name as a path. Names and associations live in records.json.
export function attachmentPath(file: Attachment) {
  return 'attachments/' + file.id + '.' + file.name.split('.').pop()!.toLowerCase()
}

export async function verifyAttachment(file: Attachment, data: Blob) {
  if (data.size !== file.size || data.size > fileLimit) throw new Error('Adjunto incompleto.')
  const ext = attachmentPath(file).split('.').pop()!
  if (!validImageHeader(ext, new Uint8Array(await data.slice(0, 12).arrayBuffer())))
    throw new Error('El contenido de la imagen no coincide con su extensión.')
}

export async function checksum(data: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await data.arrayBuffer())
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('')
}

export async function writeBackup(
  records: RecordsSnapshot,
  markdown: string,
  load: (file: Attachment) => Promise<Blob>,
  signal: AbortSignal,
  progress: (completed: number, total: number) => void,
) {
  signal.throwIfAborted()
  validateRecords(records)
  const total = records.files.length
  if (total + 3 > itemLimit) throw new Error('Demasiados archivos en la copia.')
  progress(0, total)
  const items: Item[] = []
  const createdAt = new Date().toISOString()
  const zip = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  async function add(path: string, data: Blob) {
    signal.throwIfAborted()
    if (data.size > documentLimit) throw new Error('El documento supera el límite de la copia.')
    items.push({ path, size: data.size, sha256: await checksum(data) })
    await zip.add(path, new BlobReader(data), { signal })
  }
  await add('records.json', new Blob([JSON.stringify(records, null, 2)]))
  await add('bitacora.md', new Blob([markdown]))
  for (const file of records.files) {
    signal.throwIfAborted()
    const data = await load(file)
    await verifyAttachment(file, data)
    await add(attachmentPath(file), data)
    progress(items.length - 2, total)
  }
  const manifest = new Blob([JSON.stringify({ format, version, createdAt, items }, null, 2)])
  if (manifest.size > manifestLimit) throw new Error('El índice de archivos es demasiado grande.')
  await zip.add('manifest.json', new BlobReader(manifest), { signal })
  const blob = await zip.close()
  signal.throwIfAborted()
  return blob
}
