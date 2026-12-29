import {
  readStationRow,
  stationKey,
  type StationRow,
  type StationRecord,
  type Station,
} from './stations.ts'
// Optional display text. An exact match is required, so editing a record cannot
// silently retain an old translation. Never merge a label into the saved record.
const fields = [
  'title',
  'mapTitle',
  'mapHint',
  'sourceName',
  'sourceMethod',
  'readingNote',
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
type Row = { field: Field; original: string; es?: string; en?: string; de?: string }

export function readLabels(input: unknown): (Row | StationRow)[] {
  if (!Array.isArray(input) || input.length > 5000) return []
  const rows: (Row | StationRow)[] = []
  const text = (s: unknown) => (typeof s === 'string' && s.length <= 8192 && s.trim() ? s : undefined)
  for (const item of input) {
    if (item?.field === 'stations') {
      const row = readStationRow(text(item.original) ?? '', item.codes)
      if (row) rows.push(row)
      continue
    }
    if (!item || !fields.includes(item.field)) continue
    const original = text(item.original)
    const es = ['mapTitle', 'mapHint', 'sourceName', 'sourceMethod', 'readingNote'].includes(item.field)
      ? text(item.es)
      : undefined
    const de = text(item.de)
    const en = text(item.en)
    if (original && (de || en || es))
      rows.push({ field: item.field, original, ...(es ? { es } : {}), de, en })
  }
  return rows
}

type SourceRef = { id: string; name: string; method: string }
const sourceKey = (s: SourceRef, field: 'name' | 'method') => JSON.stringify([s.id, s[field]])

export function indexLabels(input: unknown) {
  const byField = new Map<Field, Map<string, Row>>()
  const stations = new Map<string, Station[]>()
  for (const row of readLabels(input)) {
    if (row.field === 'stations') {
      stations.set(row.original, row.codes)
      continue
    }
    let index = byField.get(row.field)
    if (!index) {
      index = new Map()
      byField.set(row.field, index)
    }
    index.set(row.original, row)
  }
  return (lang: 'es' | 'en' | 'de') => ({
    hasStations: stations.size > 0,
    stations(record: StationRecord) {
      return stations.get(stationKey(record)) ?? []
    },
    label(field: Field, value = '') {
      return lang === 'es' ? value : (byField.get(field)?.get(value)?.[lang] ?? value)
    },
    sourceName(s: SourceRef) {
      return byField.get('sourceName')?.get(sourceKey(s, 'name'))?.[lang] ?? this.label('name', s.name)
    },
    sourceMethod(s: SourceRef) {
      return (
        byField.get('sourceMethod')?.get(sourceKey(s, 'method'))?.[lang] ??
        this.label('method', s.method)
      )
    },
    sourceTerms(s: SourceRef) {
      const title = byField.get('sourceName')?.get(sourceKey(s, 'name'))
      const method = byField.get('sourceMethod')?.get(sourceKey(s, 'method'))
      return [
        this.terms('name', s.name),
        this.terms('method', s.method),
        title?.es,
        title?.en,
        title?.de,
        method?.es,
        method?.en,
        method?.de,
      ]
        .filter(Boolean)
        .join(' ')
    },
    mapText(field: 'mapTitle' | 'mapHint' | 'readingNote', key: string) {
      return byField.get(field)?.get(key)?.[lang]
    },
    terms(field: Field, value = '') {
      const row = byField.get(field)?.get(value)
      const short = field === 'title' ? byField.get('mapTitle')?.get(value) : undefined
      return [value, row?.de, row?.en, short?.es, short?.en, short?.de].filter(Boolean).join(' ')
    },
  })
}
export type RecordLabels = ReturnType<ReturnType<typeof indexLabels>>
