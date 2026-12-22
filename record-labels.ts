// Optional display text. An exact match is required, so editing a record cannot
// silently retain an old translation. Never merge a label into the saved record.
const fields = [
  'title',
  'topic',
  'name',
  'method',
  'locator',
  'claim',
  'reason',
  'origin',
  'horizon',
  'metric',
  'baseline',
  'holdout',
] as const
type Field = (typeof fields)[number]
type Row = { field: Field; original: string; en?: string; de?: string }

export function readLabels(input: unknown): Row[] {
  if (!Array.isArray(input) || input.length > 5000) return []
  const rows: Row[] = []
  const text = (s: unknown) => (typeof s === 'string' && s.length <= 8192 && s.trim() ? s : undefined)
  for (const item of input) {
    if (!item || !fields.includes(item.field)) continue
    const original = text(item.original)
    const de = text(item.de)
    const en = text(item.en)
    if (original && (de || en)) rows.push({ field: item.field, original, de, en })
  }
  return rows
}

export function indexLabels(input: unknown) {
  const byField = new Map<Field, Map<string, Row>>()
  for (const row of readLabels(input)) {
    let index = byField.get(row.field)
    if (!index) {
      index = new Map()
      byField.set(row.field, index)
    }
    index.set(row.original, row)
  }
  return (lang: 'es' | 'en' | 'de') => ({
    label(field: Field, value = '') {
      return lang === 'es' ? value : (byField.get(field)?.get(value)?.[lang] ?? value)
    },
    terms(field: Field, value = '') {
      const row = byField.get(field)?.get(value)
      return row ? [value, row.de, row.en].filter(Boolean).join(' ') : value
    },
  })
}
export type RecordLabels = ReturnType<ReturnType<typeof indexLabels>>
