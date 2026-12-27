import { elapsedDays } from './studyTree'
import { ideaHistory } from './priorityOrder'
import { evidenceExport } from './evidenceLabels'
import type {
  StudyOutcome,
  Attachment,
  State,
  Kind,
  Verdict,
  Status,
  TrialOutcome,
  Entry,
} from '../shared'

export const demo = import.meta.env.MODE === 'demo'

export const languages = { es: 'Español', en: 'English', de: 'Deutsch' } as const
export type Language = keyof typeof languages
const storedLanguage = localStorage.getItem('lab.lang')
export let language: Language =
  storedLanguage === 'de' || storedLanguage === 'en' ? storedLanguage : 'es'
export const t = (es: string, en: string, de: string) =>
  language === 'de' ? de : language === 'en' ? en : es
const locales = { es: 'es-AR', en: 'en-GB', de: 'de-DE' }
export let locale = locales[language]

export const inProgress = () => t('En desarrollo', 'In progress', 'In Arbeit')
export const waiting = () => t('En espera', 'Waiting', 'Wartend')
export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(day))
export function duration(start: string, today: string) {
  const n = elapsedDays(start, today)
  return !n
    ? t('Desde hoy', 'Today', 'Seit heute')
    : n === 1
      ? t('1 día', '1 day', '1 Tag')
      : t(n + ' días', n + ' days', n + ' Tage')
}

// Update the open view in place. A reload would lose drafts and selected files.
const languageListeners = new Set<() => void>()
export function subscribeLanguage(listener: () => void) {
  languageListeners.add(listener)
  return () => {
    languageListeners.delete(listener)
  }
}
export function changeLanguage(value: Language) {
  if (value === language) return
  language = value
  locale = locales[value]
  document.documentElement.lang = value
  localStorage.setItem('lab.lang', value)
  languageListeners.forEach((listener) => listener())
}
export const studyOutcomeName = (key: StudyOutcome | null) =>
  key
    ? {
        achieved: t('Objetivo logrado', 'Objective met', 'Ziel erreicht'),
        partial: t('Parcial', 'Partial', 'Teilweise'),
        failed: t('Fallido', 'Failed', 'Fehlgeschlagen'),
        inconclusive: t('Inconcluso', 'Inconclusive', 'Nicht eindeutig'),
      }[key]
    : t('Sin evaluar', 'Not assessed', 'Nicht bewertet')
export const statusName: Record<Status, string> = {
  get idea() {
    return t('Idea', 'Idea', 'Idee')
  },
  get active() {
    return t('En curso', 'Active', 'Aktiv')
  },
  get review() {
    return t('En revisión', 'In review', 'In Prüfung')
  },
  get closed() {
    return t('Cerrado', 'Closed', 'Abgeschlossen')
  },
}
export const trialsName = () => t('Pruebas', 'Tests', 'Tests')
export const trialLabel = (outcome: TrialOutcome) =>
  ({
    positive: t('Indicio a favor', 'Supporting evidence', 'Hinweis dafür'),
    negative: t('Resultado negativo', 'Negative result', 'Negatives Ergebnis'),
    undetected: t('Sin señal detectable', 'No detectable signal', 'Kein nachweisbares Signal'),
    inconclusive: t('Inconclusa', 'Inconclusive', 'Nicht eindeutig'),
  })[outcome]
export const trialScope = () => t('Alcance y límites', 'Scope and limits', 'Aussagekraft und Grenzen')
export const trialOrigin = () => t('Fuente o referencia', 'Source or reference', 'Quelle oder Referenz')
export const kindName: Record<Kind, string> = {
  get note() {
    return t('Nota', 'Note', 'Notiz')
  },
  get hypothesis() {
    return t('Hipótesis', 'Hypothesis', 'Hypothese')
  },
  get experiment() {
    return t('Experimento', 'Experiment', 'Experiment')
  },
  get comment() {
    return t('Comentario', 'Comment', 'Kommentar')
  },
  get finding() {
    return t('Hallazgo', 'Finding', 'Befund')
  },
}
export const verdictName: Record<Verdict, string> = {
  get observation() {
    return t('Observación', 'Observation', 'Beobachtung')
  },
  get supported() {
    return t('Con respaldo', 'Supported', 'Gestützt')
  },
  get inconclusive() {
    return t('Inconcluso', 'Inconclusive', 'Nicht eindeutig')
  },
  get unsupported() {
    return t('Sin respaldo', 'Unsupported', 'Nicht gestützt')
  },
  get withdrawn() {
    return t('Retirado', 'Withdrawn', 'Zurückgezogen')
  },
}
const shortDate = (s: string) => (language === 'de' ? s : s.replaceAll('.', ''))
export const date = (v: string, time = false) =>
  shortDate(
    new Date(v).toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
    }),
  )
export const author = (addr: string) =>
  addr === 'local@localhost'
    ? t('Usuario local', 'Local user', 'Lokaler Benutzer')
    : addr === 'import@lab.invalid'
      ? t('Importación del Lab', 'Lab import', 'Laborimport')
      : addr

// A single journal entry can contain parallel editions. Keep the complete original for export.
export function markdownEdition(text: string): {
  text: string
  lang?: Language
  available?: Language[]
} {
  if (!text.startsWith('<!-- lang:')) return { text }
  const parts = text.split(/^<!-- lang:(es|en|de) -->\r?\n/gm)
  if (parts.length < 5 || parts[0] !== '') return { text }
  const available: Language[] = []
  for (let i = 1; i < parts.length; i += 2) {
    const lang = parts[i] as Language
    if (lang === language) return { text: parts[i + 1].trim(), lang }
    available.push(lang)
  }
  return { text: parts[2].trim(), lang: available[0], available }
}
export const localizedMarkdown = (text: string) => markdownEdition(text).text
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export const size = (n: number) =>
  n >= 1048576
    ? (n / 1048576).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) +
      ' MB'
    : Math.ceil(n / 1024) + ' KB'
export const fileUrl = (id: string) => '/api/files/' + encodeURIComponent(id)
export const avatar = (s: string) => (s === 'local@localhost' ? 'DL' : s.slice(0, 2).toUpperCase())
export function relative(v: string) {
  const elapsed = (Date.now() - Date.parse(v)) / 60000
  if (elapsed < 1) return t('Ahora', 'Now', 'Jetzt')
  if (elapsed < 24 * 60) {
    const amount =
      elapsed < 60
        ? Math.floor(elapsed) + t(' min', ' min', ' Min.')
        : Math.floor(elapsed / 60) + t(' h', ' h', ' Std.')
    return t('Hace ' + amount, amount + ' ago', 'vor ' + amount)
  }
  return shortDate(new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'short' }))
}

// The Worker returns Spanish messages. Translate them at render time so an open form can switch language.
const messages: Record<string, [en: string, de: string]> = {
  'Acceso no permitido.': ['Access denied.', 'Zugriff verweigert.'],
  'Revisá el resultado, el resumen y el alcance de la prueba.': [
    'Check the outcome, summary and scope of this test.',
    'Prüfe Ergebnis, Zusammenfassung und Aussagekraft des Tests.',
  ],
  'No se encontró la prueba o el comentario en esa prueba.': [
    'The test or comment on this test was not found.',
    'Der Test oder der Kommentar zu diesem Test wurde nicht gefunden.',
  ],
  'Revisá la idea y la fecha de inicio.': [
    'Check the idea and start date.',
    'Prüfe die Idee und das Startdatum.',
  ],
  'La idea o su seguimiento cambió. Recargá y revisá el estado.': [
    'This idea or its tracking changed. Refresh and check its status.',
    'Idee oder Bearbeitungsstand haben sich geändert. Lade die Ansicht neu.',
  ],
  'La lista de pendientes cambió. Recargá y revisá el orden.': [
    'The list has changed. Refresh and review the order.',
    'Die Liste wurde geändert. Aktualisiere die Ansicht und prüfe die Reihenfolge.',
  ],
  'Revisá las prioridades y el foco.': [
    'Check the priorities and current focus.',
    'Prüfe die Prioritäten und den Schwerpunkt.',
  ],
  'Disponible únicamente en este equipo.': [
    'Only available on this device.',
    'Nur auf diesem Gerät verfügbar.',
  ],
  'Falta configurar el acceso privado.': [
    'Private access is not configured yet.',
    'Der private Zugang ist noch nicht eingerichtet.',
  ],
  'Ingresá con Cloudflare Access.': [
    'Sign in with Cloudflare Access.',
    'Melde dich über Cloudflare Access an.',
  ],
  'Se necesita una cuenta personal.': [
    'A personal account is required.',
    'Ein persönliches Konto ist erforderlich.',
  ],
  'No se pudo validar tu sesión. Volvé a ingresar.': [
    'Your session could not be verified. Sign in again.',
    'Deine Sitzung konnte nicht bestätigt werden. Melde dich erneut an.',
  ],
  'Esta cuenta no tiene acceso al laboratorio.': [
    'This account cannot access the lab.',
    'Dieses Konto hat keinen Zugriff auf das Labor.',
  ],
  'Revisá los campos y su longitud.': [
    'Check the fields and their length.',
    'Prüfe die Eingaben und ihre Länge.',
  ],
  'Opción no válida.': ['Invalid option.', 'Ungültige Auswahl.'],
  'Versión no válida.': ['Invalid revision.', 'Ungültige Version.'],
  'Formato no admitido.': ['Unsupported format.', 'Dieses Format wird nicht unterstützt.'],
  'El contenido supera el límite de tamaño.': [
    'Content exceeds the size limit.',
    'Der Inhalt überschreitet die zulässige Größe.',
  ],
  'Solicitud vacía.': ['Empty request.', 'Die Anfrage ist leer.'],
  'No se pudo leer el contenido.': [
    'Could not read the content.',
    'Der Inhalt konnte nicht gelesen werden.',
  ],
  'El estudio cambió. Recargá y revisá la nueva versión.': [
    'This study has changed. Reload it and review the new revision.',
    'Die Studie hat sich geändert. Lade sie neu und prüfe die neue Version.',
  ],
  'Un estudio conjunto necesita dos cuentas habilitadas.': [
    'A joint study needs two enabled accounts.',
    'Für eine gemeinsame Studie sind zwei freigeschaltete Konten erforderlich.',
  ],
  'La versión cambió o ya la aprobaste. Recargá el estudio.': [
    'The revision changed or you already approved it. Reload the study.',
    'Die Version wurde geändert oder du hast sie bereits freigegeben. Lade die Studie neu.',
  ],
  'No se encontró el estudio.': ['Study not found.', 'Studie nicht gefunden.'],
  'El resultado sólo corresponde a hallazgos.': [
    'Only findings can have an outcome.',
    'Nur Befunden kann ein Ergebnis zugeordnet werden.',
  ],
  'Faltan dos aprobaciones distintas para habilitar esta versión del estudio.': [
    'This revision requires approval from two different people.',
    'Für diese Version der Studie ist die Freigabe durch zwei verschiedene Personen erforderlich.',
  ],
  'Verificá la versión y si ya se vinculó esa fuente.': [
    'Check the revision and whether the source is already linked.',
    'Prüfe die Version und ob die Quelle bereits verknüpft ist.',
  ],
  'Revisá los datos de la fuente, el reloj y la huella.': [
    'Check the source details, time settings and checksum.',
    'Prüfe die Angaben zur Quelle, die Zeitangaben und die Prüfsumme.',
  ],
  'Revisá el criterio y los datos de la prueba de pronóstico.': [
    'Check the criterion and the data for the forecast test.',
    'Prüfe das Kriterium und die Daten für den Prognosetest.',
  ],
  'Verificá el hallazgo y la última edición de su evaluación.': [
    'Check the finding and the latest revision of its assessment.',
    'Prüfe den Befund und die letzte Fassung seiner Bewertung.',
  ],
  'Falta el archivo o está vacío.': ['The file is missing or empty.', 'Die Datei fehlt oder ist leer.'],
  'El archivo supera 20 MiB.': ['The file exceeds 20 MiB.', 'Die Datei ist größer als 20 MiB.'],
  'Nombre o tipo de archivo no permitido.': [
    'This file name or type is not allowed.',
    'Dieser Dateiname oder Dateityp ist nicht zulässig.',
  ],
  'El contenido de la imagen no coincide con su extensión.': [
    'The image format does not match its file extension.',
    'Das Bildformat stimmt nicht mit der Dateiendung überein.',
  ],
  'Revisá la configuración del almacenamiento de adjuntos.': [
    'Check the attachment storage settings.',
    'Prüfe die Speichereinstellungen für Anhänge.',
  ],
  'Archivo no disponible.': ['File unavailable.', 'Datei nicht verfügbar.'],
  'Origen no permitido.': [
    'Origin not allowed.',
    'Diese Anfrage stammt von einer nicht zugelassenen Website.',
  ],
  'Ruta no disponible.': ['Route not available.', 'Der angeforderte Pfad ist nicht verfügbar.'],
  'No se pudo completar la operación.': [
    'Could not complete the operation.',
    'Der Vorgang konnte nicht abgeschlossen werden.',
  ],
  'Elegí un archivo.': ['Choose a file.', 'Wähle eine Datei aus.'],
  'El máximo es 20 MiB.': ['Maximum size is 20 MiB.', 'Die Datei darf höchstens 20 MiB groß sein.'],
}
export function errorMessage(message: string) {
  if (Object.hasOwn(messages, message)) return t(message, ...messages[message])
  return t(
    'Error al consultar el laboratorio.',
    'Unable to reach the lab.',
    'Das Labor ist nicht erreichbar.',
  )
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
  if (!res.ok || !result) throw new Error(result?.error || 'Error al consultar el laboratorio.')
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
  const renderEntry = (e: Entry) => {
    const parts = [
      '## ' + e.title,
      [
        date(e.createdAt, true),
        author(e.author),
        kindName[e.kind],
        e.revision && 'v' + e.revision,
        e.verdict && verdictName[e.verdict],
        e.trialOutcome && trialLabel(e.trialOutcome),
      ]
        .filter(Boolean)
        .join(' · '),
      e.trialSummary,
      offline(e.body),
      e.trialLimit && '**' + trialScope() + '**\n\n' + e.trialLimit,
      e.trialSource && '**' + trialOrigin() + '** · ' + e.trialSource,
    ]
    const posts = (s.discussions ?? []).filter((p) => p.entryId === e.id)
    if (posts.length) {
      parts.push(
        '### ' + t('Discusión de la prueba', 'Test discussion', 'Diskussion zum Test') + ' · ' + e.id,
      )
      const order = new Map(posts.map((p, i) => [p.id, i + 1]))
      for (const p of posts) {
        const parent = p.parentId
          ? ' · ' + t('En respuesta a', 'Reply to', 'Antwort auf') + ' #' + order.get(p.parentId)
          : ''
        parts.push(
          '**#' +
            order.get(p.id) +
            parent +
            '** · ' +
            author(p.author) +
            ' · ' +
            date(p.createdAt, true),
        )
        // Comments are plain text, including in offline Markdown readers.
        parts.push(
          p.body
            .split(/\r\n?|\n/)
            .map((line) => '    ' + line)
            .join('\n'),
        )
      }
    }
    return parts.filter(Boolean).join('\n\n')
  }
  const ideas = ideaHistory(s)
  const order = ideas.plan
  const starts = new Map(s.development?.map((r) => [r.studyId, r.startedOn]))
  const plan = order?.length
    ? '# ' +
      t('Prioridades', 'Priorities', 'Prioritäten') +
      '\n\n' +
      order
        .map((item, i) => {
          const study = s.studies.find((st) => st.id === item.studyId)!
          return (
            i +
            1 +
            '. ' +
            (item.focus
              ? '**' + t('Foco actual', 'Current focus', 'Aktueller Schwerpunkt') + '** · '
              : '') +
            study.title +
            (item.reason ? ' — ' + localizedMarkdown(item.reason) : '')
          )
        })
        .join('\n') +
      '\n\n---\n\n'
    : ''
  return (
    plan +
    s.studies
      .map((st) => {
        const entries = s.entries.filter((e) => e.studyId === st.id)
        const files = s.files.filter((f) => f.studyId === st.id)
        return [
          '# ' + st.title,
          st.topic + ' · ' + statusName[st.status] + ' · v' + st.revision,
          ...(starts.get(st.id) && st.status === 'idea' && !ideas.work.has(st.id)
            ? [t('En desarrollo desde', 'In progress since', 'In Arbeit seit') + ' ' + starts.get(st.id)]
            : []),
          ...(st.status === 'closed'
            ? [
                t('Balance del estudio', 'Study outcome', 'Studienbilanz') +
                  ' · ' +
                  studyOutcomeName(st.studyOutcome),
              ]
            : []),
          offline(st.question),
          ...entries.map(renderEntry),
          ...(files.length
            ? [
                '## ' + t('Archivos', 'Files', 'Dateien'),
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
      .join('\n\n---\n\n') +
    evidenceExport(s, t)
  )
}
