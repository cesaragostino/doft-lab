// Only the glossary lives here. Never include raw records or the private label index.
const groups = ['model', 'methods', 'measures', 'reading', 'history'] as const
type Edition = [name: string, text: string]
export type Term = {
  id: string
  group: (typeof groups)[number]
  es: Edition
  en: Edition
  de: Edition
  tags: string[]
}
const validText = (s: unknown, max: number): s is string =>
  typeof s === 'string' && !!s.trim() && s.length <= max
const edition = (v: unknown): v is Edition =>
  Array.isArray(v) && v.length === 2 && validText(v[0], 110) && validText(v[1], 1200)
export function readGlossary(rows: unknown, reviewer = false): Term[] {
  if (!Array.isArray(rows) || rows.length > 300) return []
  const result: Term[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row || typeof row !== 'object' || (reviewer && row.review !== true)) continue
    const { id, group, es, en, de, tags = [] } = row
    if (
      typeof id !== 'string' ||
      !/^[a-z][a-z0-9-]{0,47}$/.test(id) ||
      seen.has(id) ||
      !groups.includes(group) ||
      !edition(es) ||
      !edition(en) ||
      !edition(de) ||
      !Array.isArray(tags) ||
      tags.length > 25 ||
      !tags.every((tag) => validText(tag, 96))
    )
      continue
    seen.add(id)
    result.push({ id, group, es, en, de, tags })
  }
  return result
}
