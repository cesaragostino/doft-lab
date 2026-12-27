import {
  discussionLimit,
  kinds,
  statuses,
  studyOutcomes,
  trialLimits,
  trialOutcomes,
  validTrial,
  verdicts,
} from './shared.ts'
import type { DiscussionPost, Entry, State, Study, TrialFields } from './shared.ts'
import { parseAgenda } from './agenda.ts'
import { isCalendarDay, maxCalendarDay } from './development.ts'
import {
  assessmentFields,
  outcomes,
  sourceFields,
  validAssessment,
  validSource,
  type Evidence,
} from './evidence.ts'

type LegacyStudy = Omit<Study, 'studyOutcome'>
type LegacyRecords = Pick<State, 'files' | 'approvals'> & {
  studies: LegacyStudy[]
  history: LegacyStudy[]
  entries: Omit<Entry, keyof TrialFields>[]
}
type EvidenceRecords = LegacyRecords & Evidence
type AgendaRecords = EvidenceRecords & Pick<State, 'agenda'>
type DevelopmentRecords = AgendaRecords & Pick<State, 'development'>
type TrialRecords = Omit<DevelopmentRecords, 'entries'> & Pick<State, 'entries' | 'discussions'>
export type RecordsSnapshot = Omit<TrialRecords, 'studies' | 'history'> &
  Pick<State, 'studies' | 'history'>

type Check = (v: unknown) => boolean
type Rules<T> = { [K in keyof T]: Check }
type TableRules<T extends Record<keyof T, unknown[]>> = { [K in keyof T]: Rules<T[K][number]> }

const id: Check = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v)
const positiveInt = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const text =
  (limit: number, optional = false) =>
  (v: unknown): v is string =>
    typeof v === 'string' &&
    v.length <= limit &&
    (optional || !!v) &&
    v === v.trim() &&
    !/[\0\ud800-\udfff]/u.test(v)

const iso: Check = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)) return false
  const date = new Date(v)
  return (
    Number.isFinite(+date) && date.toISOString() === (v.length === 20 ? v.slice(0, -1) + '.000Z' : v)
  )
}
const oneOf =
  (options: readonly string[]): Check =>
  (v) =>
    typeof v === 'string' && options.includes(v)
const fileName: Check = (v) =>
  text(240)(v) &&
  v === v.normalize('NFC') &&
  !/[/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v) &&
  /^.+\.(png|jpe?g|webp|pdf|csv|txt|md|json|zip|npz)$/i.test(v)

// Access normalizes identities before writing. SQLite's approval key is case-sensitive.
const stamp = {
  createdAt: iso,
  author: (v: unknown) => text(320)(v) && v === v.toLowerCase() && /^[^\s@]+@[^\s@]+$/.test(v),
}
const study = {
  ...stamp,
  id,
  revision: positiveInt,
  updatedAt: iso,
  title: text(160),
  question: text(12000),
  topic: text(80, true),
  status: oneOf(statuses),
  joint: (v) => v === 0 || v === 1,
} satisfies Rules<LegacyStudy>
const legacyTables = {
  studies: study,
  history: study,
  entries: {
    ...stamp,
    id,
    studyId: id,
    title: text(160),
    body: text(50000),
    kind: oneOf(kinds),
    verdict: (v) => v === null || oneOf(verdicts)(v),
    revision: (v) => v === null || positiveInt(v),
  },
  files: {
    ...stamp,
    id,
    studyId: id,
    name: fileName,
    size: (v) => positiveInt(v) && v <= 20 * 1024 * 1024,
  },
  approvals: { ...stamp, studyId: id, revision: positiveInt },
} satisfies TableRules<LegacyRecords>

function textRules<T extends Record<string, number>>(limits: T) {
  const rules = {} as Rules<T>
  for (const key in limits) rules[key] = text(limits[key], true)
  return rules
}

const v2Tables = {
  ...legacyTables,
  sources: { ...stamp, id, ...textRules(sourceFields) },
  sourceLinks: { ...stamp, studyId: id, revision: positiveInt, sourceId: id },
  assessments: {
    ...stamp,
    id,
    entryId: id,
    edition: positiveInt,
    ...textRules(assessmentFields),
    result: oneOf(outcomes),
  },
} satisfies TableRules<EvidenceRecords>

const v3Tables = {
  ...v2Tables,
  agenda: {
    ...stamp,
    id: (v) => v === 1,
    revision: positiveInt,
    items: (v) => text(320 * 1024)(v) && new TextEncoder().encode(v).length <= 320 * 1024,
  },
} satisfies TableRules<AgendaRecords>

const v4Tables = {
  ...v3Tables,
  development: {
    ...stamp,
    studyId: id,
    revision: positiveInt,
    startedOn: (v) => v === null || isCalendarDay(v),
  },
} satisfies TableRules<DevelopmentRecords>

const nullable =
  (check: Check): Check =>
  (v) =>
    v === null || check(v)
const v5Tables = {
  ...v4Tables,
  entries: {
    ...legacyTables.entries,
    trialOutcome: nullable(oneOf(trialOutcomes)),
    trialSummary: nullable(text(trialLimits.trialSummary)),
    trialLimit: nullable(text(trialLimits.trialLimit)),
    trialSource: nullable(text(trialLimits.trialSource)),
  },
  discussions: { ...stamp, id, entryId: id, parentId: nullable(id), body: text(discussionLimit) },
} satisfies TableRules<TrialRecords>

const assessedStudy = { ...study, studyOutcome: nullable(oneOf(studyOutcomes)) }
const tables = {
  ...v5Tables,
  studies: assessedStudy,
  history: assessedStudy,
} satisfies TableRules<RecordsSnapshot>

// Restore uses only these trusted identifiers, in foreign-key dependency order.
export const archiveColumns = Object.fromEntries(
  Object.entries(tables).map(([table, fields]) => [table, Object.keys(fields)]),
)

function exact(value: unknown, schema: object): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === Object.keys(schema).length &&
    Object.keys(schema).every((key) => Object.hasOwn(value, key))
  )
}

export function decodeRecords(value: unknown, version: 1 | 2 | 3 | 4 | 5 | 6): RecordsSnapshot {
  if (version === 1) {
    if (!exact(value, legacyTables)) throw new Error('La copia v1 debe contener cinco listas.')
    value = { ...value, sources: [], sourceLinks: [], assessments: [] }
  }
  if (version === 1 || version === 2) {
    if (!exact(value, v2Tables)) throw new Error('La copia v2 debe contener ocho listas.')
    value = { ...value, agenda: [] }
  }
  if (version === 1 || version === 2 || version === 3) {
    if (!exact(value, v3Tables)) throw new Error('La copia v3 debe contener nueve listas.')
    value = { ...value, development: [] }
  }
  if ([1, 2, 3, 4].includes(version)) {
    if (!exact(value, v4Tables)) throw new Error('La copia v4 debe contener diez listas.')
    if (!Array.isArray(value.entries)) throw new Error('Se esperaba una lista en entries.')
    const entries = value.entries.map((row, i) => {
      if (!exact(row, legacyTables.entries))
        throw new Error(`Campos incorrectos en entries, fila ${i + 1}.`)
      return { ...row, trialOutcome: null, trialSummary: null, trialLimit: null, trialSource: null }
    })
    value = { ...value, entries, discussions: [] }
  }
  if ([1, 2, 3, 4, 5].includes(version)) {
    if (!exact(value, v5Tables)) throw new Error('La copia v5 debe contener once listas.')
    const migrate = (table: 'studies' | 'history', rows: unknown) => {
      if (!Array.isArray(rows)) throw new Error(`Se esperaba una lista en ${table}.`)
      return rows.map((row, i) => {
        if (!exact(row, study)) throw new Error(`Campos incorrectos en ${table}, fila ${i + 1}.`)
        return { ...row, studyOutcome: null }
      })
    }
    value = {
      ...value,
      studies: migrate('studies', value.studies),
      history: migrate('history', value.history),
    }
  } else if (version !== 6) throw new Error('Versión de copia desconocida.')
  validateRecords(value)
  return value
}

function validateShape(value: unknown): asserts value is RecordsSnapshot {
  if (!exact(value, tables)) throw new Error('La copia v6 debe contener once listas.')
  for (const [table, rules] of Object.entries(tables)) {
    const rows = value[table]
    if (!Array.isArray(rows)) throw new Error(`Se esperaba una lista en ${table}.`)
    const checks = Object.entries(rules)
    for (const [i, row] of rows.entries()) {
      if (!exact(row, rules)) throw new Error(`Campos incorrectos en ${table}, fila ${i + 1}.`)
      for (const [field, check] of checks) {
        if (!check(row[field])) throw new Error(`Campo ${field} inválido en ${table}, fila ${i + 1}.`)
      }
    }
  }
}

// Insert parents first, preserving the original order when possible (timestamps can tie).
// Walk each chain iteratively to avoid recursion limits on deeply nested replies.
export function orderDiscussions(posts: DiscussionPost[]) {
  const byId = new Map(posts.map((post) => [post.id, post]))
  if (byId.size !== posts.length) throw new Error('Hay comentarios duplicados.')
  const ordered = new Map<string, DiscussionPost>()
  const visiting = new Set<string>()
  for (const start of posts) {
    let post = start
    const chain: DiscussionPost[] = []
    while (!ordered.has(post.id)) {
      if (visiting.has(post.id)) throw new Error('Hay un ciclo en los comentarios de prueba.')
      visiting.add(post.id)
      chain.push(post)
      if (post.parentId === null) break
      const parent = byId.get(post.parentId)
      if (!parent || parent.entryId !== post.entryId)
        throw new Error('Una respuesta debe citar un comentario de la misma prueba.')
      post = parent
    }
    for (const item of chain.reverse()) {
      visiting.delete(item.id)
      ordered.set(item.id, item)
    }
  }
  return [...ordered.values()]
}

export function validateRecords(value: unknown): asserts value is RecordsSnapshot {
  validateShape(value)
  for (const group of [value.studies, value.history]) {
    if (group.some((s) => s.studyOutcome !== null && s.status !== 'closed'))
      throw new Error('Solo se admite un balance en una versión cerrada del estudio.')
  }
  const studies = new Map(value.studies.map((s) => [s.id, s]))
  if (studies.size !== value.studies.length) throw new Error('Hay estudios duplicados.')
  const history = new Map<string, Set<number>>()
  for (const h of value.history) {
    const study = studies.get(h.id)
    if (
      !study ||
      h.joint !== study.joint ||
      h.createdAt !== study.createdAt ||
      h.revision >= study.revision
    )
      throw new Error('El historial no coincide con el estudio actual.')
    const versions = history.get(h.id) ?? new Set<number>()
    if (versions.has(h.revision)) throw new Error('El historial contiene una versión duplicada.')
    versions.add(h.revision)
    history.set(h.id, versions)
  }
  // All old revisions are distinct and within [1, current). Count them without looping to an input value.
  for (const s of studies.values()) {
    if ((history.get(s.id)?.size ?? 0) !== s.revision - 1)
      throw new Error('Faltan versiones en el historial de un estudio.')
  }

  // Both the saved plan and start dates can refer to ideas completed since they were edited.
  const ideas = new Set<string>()
  for (const s of value.studies) if (s.status === 'idea') ideas.add(s.id)
  for (const h of value.history) if (h.status === 'idea') ideas.add(h.id)

  if (value.agenda.length > 1) throw new Error('Hay listas de prioridades duplicadas.')
  if (value.agenda.length) {
    let raw: unknown
    try {
      raw = JSON.parse(value.agenda[0].items)
    } catch {
      throw new Error('La lista de prioridades es inválida.')
    }
    const items = parseAgenda(raw)
    if (!items) throw new Error('La lista de prioridades es inválida.')
    if (items.some((item) => !ideas.has(item.studyId)))
      throw new Error('Una prioridad debe corresponder a un estudio que haya sido una idea.')
  }

  const development = new Set<string>()
  for (const row of value.development) {
    if (!ideas.has(row.studyId))
      throw new Error('El inicio del trabajo debe corresponder a un estudio que haya sido una idea.')
    if (development.has(row.studyId))
      throw new Error('Hay registros de desarrollo duplicados para un estudio.')
    if (row.startedOn !== null && row.startedOn > maxCalendarDay(row.createdAt))
      throw new Error('La fecha de inicio es posterior al registro de desarrollo.')
    development.add(row.studyId)
  }

  const approvals = new Map<string, Set<string>>()
  for (const a of value.approvals) {
    const study = studies.get(a.studyId)
    if (!study || a.revision > study.revision)
      throw new Error('Una aprobación cita una versión inexistente.')
    const key = a.studyId + ':' + a.revision
    const authors = approvals.get(key) ?? new Set<string>()
    if (authors.has(a.author))
      throw new Error('Hay dos aprobaciones de la misma cuenta para una versión.')
    authors.add(a.author)
    approvals.set(key, authors)
  }

  const entries = new Map<string, State['entries'][number]>()
  for (const e of value.entries) {
    if (entries.has(e.id)) throw new Error('Hay entradas duplicadas.')
    entries.set(e.id, e)
    if ((e.kind === 'finding') !== (e.verdict !== null))
      throw new Error('Cada hallazgo necesita un resultado y sólo los hallazgos lo admiten.')
    if (!validTrial(e)) throw new Error('Los datos de una prueba son inválidos.')
    const study = studies.get(e.studyId)
    // The migration kept unversioned entries on the original, individual studies.
    if (!study || (e.revision === null ? study.joint : e.revision > study.revision))
      throw new Error('Una entrada no está vinculada a una versión válida de su estudio.')
    if (
      study.joint &&
      (e.kind === 'finding' || e.kind === 'experiment') &&
      (approvals.get(e.studyId + ':' + e.revision)?.size ?? 0) < 2
    )
      throw new Error('Una entrada conjunta requiere dos aprobaciones distintas para su versión.')
  }

  for (const post of value.discussions) {
    if (entries.get(post.entryId)?.kind !== 'experiment')
      throw new Error('Un comentario debe corresponder a una prueba.')
  }
  orderDiscussions(value.discussions)

  const files = new Set<string>()
  for (const f of value.files) {
    if (files.has(f.id)) throw new Error('Hay adjuntos duplicados.')
    if (!studies.has(f.studyId)) throw new Error('Un adjunto cita un estudio inexistente.')
    files.add(f.id)
  }

  const sources = new Set<string>()
  for (const source of value.sources) {
    if (sources.has(source.id)) throw new Error('Hay fuentes duplicadas.')
    if (!validSource(source)) throw new Error('Los datos de una fuente son inválidos.')
    sources.add(source.id)
  }
  const links = new Set<string>()
  for (const link of value.sourceLinks) {
    const study = studies.get(link.studyId)
    if (!study || link.revision > study.revision || !sources.has(link.sourceId))
      throw new Error('Un vínculo cita una fuente o versión de estudio inexistente.')
    const key = link.sourceId + ':' + link.studyId + ':' + link.revision
    if (links.has(key)) throw new Error('Hay vínculos de fuentes duplicados.')
    links.add(key)
  }

  const assessments = new Set<string>()
  const editions = new Map<string, Set<number>>()
  for (const a of value.assessments) {
    if (assessments.has(a.id)) throw new Error('Hay evaluaciones duplicadas.')
    assessments.add(a.id)
    if (entries.get(a.entryId)?.kind !== 'finding')
      throw new Error('Una evaluación debe corresponder a un hallazgo.')
    if (!validAssessment(a)) throw new Error('Los datos de una evaluación son inválidos.')
    const key = a.entryId + ':' + a.umfVersion
    const series = editions.get(key) ?? new Set<number>()
    if (series.has(a.edition)) throw new Error('Hay ediciones de evaluación duplicadas.')
    series.add(a.edition)
    editions.set(key, series)
  }
  // Editions can arrive newest first. Bound this check by the row count, never by an input edition.
  for (const series of editions.values()) {
    for (let n = 1; n <= series.size; n++)
      if (!series.has(n)) throw new Error('Faltan ediciones de una evaluación.')
  }
}
