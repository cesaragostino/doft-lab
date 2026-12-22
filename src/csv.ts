// Bound the preview independently of the file size. A tiny field repeated
// millions of times can otherwise cost far more memory than its source.
const maxColumns = 128
const maxRows = 100_000
const maxCells = 1_500_000

export function parseCsv(text: string) {
  const records: string[][] = []
  let pos = text.charCodeAt(0) === 0xfeff ? 1 : 0
  if (text.includes('\0')) return null

  while (pos < text.length) {
    const row: string[] = []
    for (;;) {
      let value: string
      if (text[pos] === '"') {
        const start = ++pos
        for (;;) {
          const quote = text.indexOf('"', pos)
          if (quote < 0) return null
          pos = quote + 1
          if (text[pos] !== '"') break
          pos++
        }
        value = text.slice(start, pos - 1).replaceAll('""', '"')
      } else {
        const start = pos
        while (pos < text.length && text[pos] !== ',' && text[pos] !== '\r' && text[pos] !== '\n') {
          if (text[pos] === '"') return null
          pos++
        }
        value = text.slice(start, pos)
      }

      if (row.length >= maxColumns || value.length > 65_536) return null
      row.push(value)
      if (pos === text.length) break
      const delimiter = text[pos++]
      if (delimiter === ',') continue
      if (delimiter !== '\n' && delimiter !== '\r') return null
      if (delimiter === '\r' && text[pos] === '\n') pos++
      break
    }

    if (records.length && row.length !== records[0].length) return null
    if (records.length > maxRows || records.length * row.length > maxCells) return null
    records.push(row)
  }
  const header = records.shift()
  if (!header?.some((cell) => cell.trim())) return null
  return { header, rows: records }
}
