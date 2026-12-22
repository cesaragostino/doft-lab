import { BlobReader, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-custom.js'
import { checksum, fileLimit } from '../archive.ts'

const maxEntries = 1000
const maxTotal = 64 * 1024 ** 2

export type PackageMember = {
  path: string
  size: number
  read: (signal?: AbortSignal) => Promise<Blob>
}

// Keep the original path for display, but detect collisions after Unicode normalization.
// zip.js strict mode already rejects absolute paths and empty, "." and ".." components.
function indexPath(path: string, directory: boolean, files: Set<string>, folders: Set<string>) {
  if (path.length > 1024 || /[\\:\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(path))
    throw new Error('Ruta de archivo no admitida.')
  const name = path.normalize('NFC').replace(/\/$/, '')
  const parts = name.split('/')
  let parent = ''
  for (const part of parts) {
    if (part.length > 255 || part !== part.trim() || part.endsWith('.'))
      throw new Error('Nombre de archivo no admitido.')
    if (parent) folders.add(parent)
    parent = parent ? parent + '/' + part : part
    if (files.has(parent)) throw new Error('Archivo duplicado o usado como carpeta.')
  }
  if (directory) folders.add(name)
  else {
    if (folders.has(name)) throw new Error('La carpeta también aparece como archivo.')
    files.add(name)
  }
}

// Stream only the requested member. Never allocate a buffer from a declared size,
// interpret the contents, or allow an entry to supply its own media type.
async function extract(entry: FileEntry, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const chunks: BlobPart[] = []
  let bytes = 0
  const output = new WritableStream<Uint8Array>({
    write(chunk) {
      signal?.throwIfAborted()
      bytes += chunk.byteLength
      if (bytes > entry.uncompressedSize || bytes > fileLimit)
        throw new Error('Se superó el tamaño declarado del archivo.')
      chunks.push(new Uint8Array(chunk))
    },
  })
  await entry.getData(output, { signal, checkCrc32: true, checkOverlappingEntry: true })
  signal?.throwIfAborted()
  if (bytes !== entry.uncompressedSize) throw new Error('Archivo incompleto.')
  return new Blob(chunks)
}

export async function readPackage(data: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!data.size || data.size > fileLimit) throw new Error('Tamaño de ZIP no admitido.')
  const reader = new ZipReader(new BlobReader(data), { useWebWorkers: false, strictness: 'strict' })
  const members: PackageMember[] = []
  const files = new Set<string>()
  const folders = new Set<string>()
  let count = 0
  let total = 0
  try {
    for await (const entry of reader.getEntriesGenerator({ signal })) {
      signal?.throwIfAborted()
      const { filename: path, uncompressedSize: size } = entry
      if (++count > maxEntries || !Number.isSafeInteger(size) || size < 0 || size > fileLimit)
        throw new Error('El ZIP supera el límite de archivos o tamaño.')
      total += size
      if (total > maxTotal) throw new Error('El contenido del ZIP supera el límite de lectura.')
      if (entry.symlink || entry.encrypted || ![0, 8].includes(entry.compressionMethod))
        throw new Error('El ZIP contiene una entrada no admitida.')
      indexPath(path, entry.directory, files, folders)
      if (!entry.directory) members.push({ path, size, read: (signal) => extract(entry, signal) })
    }
  } finally {
    await reader.close()
  }
  if (!members.length) throw new Error('El ZIP no contiene archivos.')
  signal?.throwIfAborted()
  const digest = await checksum(data)
  signal?.throwIfAborted()
  return { members, digest }
}
