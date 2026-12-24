import type { AgendaItem } from './shared.ts'

// The order is explicit. Unlisted ideas have no rank and focus is never inferred.
export function parseAgenda(value: unknown): AgendaItem[] | null {
  if (!Array.isArray(value)) return null
  const ids = new Set<string>()
  const items: AgendaItem[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 3)
      return null
    const { studyId, reason, focus } = row
    if (
      typeof studyId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(studyId) ||
      ids.has(studyId) ||
      typeof reason !== 'string' ||
      reason !== reason.trim() ||
      reason.length > 1000 ||
      /[\0\ud800-\udfff]/u.test(reason) ||
      typeof focus !== 'boolean' ||
      (focus && items.length !== 0)
    )
      return null
    ids.add(studyId)
    items.push({ studyId, reason, focus })
  }
  return items
}
