// Program identifiers are public. Their assignment to records lives only in
// the private presentation catalog. A tag describes a question, not a verdict.
export const codes = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10'] as const
export type Station = (typeof codes)[number]
export type StationRecord =
  { id: string; revision: number } | { id: string; kind: string } | { id: string; entryId: string }
export type StationRow = { field: 'stations'; original: string; codes: Station[] }

export function stationKey(record: StationRecord) {
  if ('kind' in record) return JSON.stringify(['entry', record.id])
  if ('entryId' in record) return JSON.stringify(['assessment', record.id])
  // Both entries and assessments are immutable. A revised study needs review.
  return JSON.stringify(['study', record.id, record.revision])
}

export function readStationRow(original: string, input: unknown): StationRow | undefined {
  if (!Array.isArray(input) || input.length > codes.length || !input.every((c) => codes.includes(c)))
    return
  const selected = codes.filter((c) => input.includes(c))
  if (!selected.length) return
  try {
    const key = JSON.parse(original)
    if (!Array.isArray(key) || typeof key[1] !== 'string' || !/^[\w-]{1,64}$/.test(key[1])) return
    const ok =
      key[0] === 'study'
        ? key.length === 3 && Number.isSafeInteger(key[2]) && key[2] > 0
        : key.length === 2 && (key[0] === 'entry' || key[0] === 'assessment')
    if (ok) return { field: 'stations', original: JSON.stringify(key), codes: selected }
  } catch {
    /* Ignore a malformed catalog row independently of valid labels. */
  }
}

export function stationQuery(q: string) {
  const code = q.trim().replace(/^#/, '').toUpperCase()
  return codes.find((c) => code === c)
}
