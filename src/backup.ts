import { attachmentPath, writeBackup } from '../archive.ts'
import type { State } from '../shared.ts'
import { fileUrl, markdownExport } from './data.ts'

export async function createBackup(
  signal: AbortSignal,
  onProgress: (completed: number, total: number) => void,
) {
  const options = { signal, credentials: 'same-origin', redirect: 'error', cache: 'no-store' } as const
  // One fresh transaction per export. Every attachment has an immutable ID.
  const res = await fetch('/api/state', options)
  if (!res.ok || !res.headers.get('Content-Type')?.startsWith('application/json'))
    throw new Error('No se pudo leer el laboratorio.')
  const state: State = await res.json()
  const {
    studies,
    history,
    entries,
    approvals,
    files,
    sources,
    sourceLinks,
    assessments,
    agenda,
    development,
    discussions,
  } = state
  return writeBackup(
    {
      studies,
      history,
      entries,
      approvals,
      files,
      sources,
      sourceLinks,
      assessments,
      agenda,
      development,
      discussions,
    },
    markdownExport(state, attachmentPath),
    async (file) => {
      const response = await fetch(fileUrl(file.id), options)
      if (!response.ok || !response.headers.has('Content-Disposition'))
        throw new Error('No se pudo descargar un adjunto.')
      return response.blob()
    },
    signal,
    onProgress,
  )
}
