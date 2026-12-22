import type { Attachment, State, Kind, Verdict, Status } from '../shared'

export const demo = import.meta.env.MODE === 'demo'
export const language = localStorage.getItem('lab.lang') === 'en' ? 'en' : 'es'
export const t = (es: string, en: string) => (language === 'en' ? en : es)
export const locale = t('es-AR', 'en-GB')
export const statusName: Record<Status, string> = {
  idea: t('Idea', 'Idea'),
  active: t('En curso', 'Active'),
  review: t('En revisión', 'In review'),
  closed: t('Cerrado', 'Closed'),
}
export const kindName: Record<Kind, string> = {
  note: t('Nota', 'Note'),
  hypothesis: t('Hipótesis', 'Hypothesis'),
  experiment: t('Experimento', 'Experiment'),
  comment: t('Comentario', 'Comment'),
  finding: t('Hallazgo', 'Finding'),
}
export const verdictName: Record<Verdict, string> = {
  observation: t('Observación', 'Observation'),
  supported: t('Con respaldo', 'Supported'),
  inconclusive: t('Inconcluso', 'Inconclusive'),
  unsupported: t('Sin respaldo', 'Unsupported'),
  withdrawn: t('Retirado', 'Withdrawn'),
}
export const date = (v: string, time = false) =>
  new Date(v)
    .toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
    })
    .replaceAll('.', '')
export const author = (addr: string) =>
  addr === 'local@localhost' ? t('Usuario local', 'Local user') : addr
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export const size = (n: number) =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'
export const fileUrl = (id: string) => '/api/files/' + encodeURIComponent(id)
export const avatar = (s: string) => (s === 'local@localhost' ? 'DL' : s.slice(0, 2).toUpperCase())
export function relative(v: string) {
  const elapsed = (Date.now() - Date.parse(v)) / 60000
  if (elapsed < 1) return t('Ahora', 'Now')
  if (elapsed < 60) return t('Hace ', '') + Math.floor(elapsed) + ' min' + t('', ' ago')
  if (elapsed < 24 * 60) return t('Hace ', '') + Math.floor(elapsed / 60) + ' h' + t('', ' ago')
  return new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replaceAll('.', '')
}

export async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const form = data instanceof FormData
  const res = await fetch('/api/' + path, {
    method,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers: data && !form ? { 'Content-Type': 'application/json' } : {},
    body: form ? data : data ? JSON.stringify(data) : undefined,
  })
  const result = await res.json().catch(() => null)
  if (!res.ok || !result)
    throw new Error(result?.error || t('Error al consultar el laboratorio.', 'Unable to reach the lab.'))
  return result as T
}
export function save(name: string, body: string | Blob, type = 'text/plain') {
  const url = URL.createObjectURL(
    body instanceof Blob ? body : new Blob([body], { type: type + ';charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function markdownExport(s: State, path?: (file: Attachment) => string) {
  const links = new Map(path ? s.files.map((f) => [f.id, path(f)]) : [])
  const offline = (text: string) =>
    path
      ? text.replace(/\]\(\/api\/files\/([\w-]+)\)/g, (match, id) =>
          links.has(id) ? '](' + links.get(id) + ')' : match,
        )
      : text
  return s.studies
    .map((st) => {
      const entries = s.entries.filter((e) => e.studyId === st.id)
      const files = s.files.filter((f) => f.studyId === st.id)
      return [
        '# ' + st.title,
        st.topic + ' · ' + statusName[st.status] + ' · v' + st.revision,
        offline(st.question),
        ...entries.map(
          (e) =>
            '## ' +
            e.title +
            '\n\n' +
            [
              date(e.createdAt, true),
              author(e.author),
              kindName[e.kind],
              e.verdict && verdictName[e.verdict],
            ]
              .filter(Boolean)
              .join(' · ') +
            '\n\n' +
            offline(e.body),
        ),
        ...(files.length
          ? [
              '## ' + t('Archivos', 'Files'),
              files
                .map((f) => {
                  const name = path
                    ? '[' + f.name.replace(/[\\[\]]/g, '\\$&') + '](' + path(f) + ')'
                    : f.name
                  return '- ' + name + ' (' + size(f.size) + ')'
                })
                .join('\n'),
            ]
          : []),
      ].join('\n\n')
    })
    .join('\n\n---\n\n')
}
