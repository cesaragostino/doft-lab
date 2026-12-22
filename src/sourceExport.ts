import { clock, type Source } from '../evidence.ts'

// A catalog row describes a source. Only export the measurement fields, never
// a user's identity or unrelated study records. Keep decimal strings intact.
function cell(text: string) {
  // Quote CSV delimiters and neutralize formula prefixes in free-text fields.
  const value = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text
  return '"' + value.replaceAll('"', '""') + '"'
}

export function sourceCsv(sources: Source[]) {
  const lines = [
    'id,name,source_version,locator,sha256,nominal,actual,delta,tick,step,stride,spacing,tolerance,within_tolerance,unit,method',
  ]
  for (const s of sources) {
    const c = clock(s)
    lines.push(
      [
        cell(s.id),
        cell(s.name),
        cell(s.sourceVersion),
        cell(s.locator),
        cell(s.sha256),
        s.nominal,
        c?.actual ?? '',
        c?.delta ?? '',
        s.tick,
        s.step,
        s.stride,
        c?.spacing ?? '',
        s.tolerance,
        c?.within ?? '',
        cell(s.unit),
        cell(s.method),
      ].join(','),
    )
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}
