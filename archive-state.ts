import { kinds, statuses, verdicts } from './shared.ts'
import type { State, Study } from './shared.ts'

export type RecordsSnapshot = Pick<State, 'studies' | 'history' | 'entries' | 'files' | 'approvals'>

type Check = (v: unknown) => boolean
type Rules<T> = { [K in keyof T]: Check }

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
} satisfies Rules<Study>
const tables = {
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
} satisfies { [K in keyof RecordsSnapshot]: Rules<RecordsSnapshot[K][number]> }

function exact(value: unknown, schema: object): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === Object.keys(schema).length &&
    Object.keys(schema).every((key) => Object.hasOwn(value, key))
  )
}

function validateShape(value: unknown): asserts value is RecordsSnapshot {
  if (!exact(value, tables)) throw new Error('La copia debe contener las cinco listas de registros.')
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

export function validateRecords(value: unknown): asserts value is RecordsSnapshot {
  validateShape(value)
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

  const entries = new Set<string>()
  for (const e of value.entries) {
    if (entries.has(e.id)) throw new Error('Hay entradas duplicadas.')
    entries.add(e.id)
    if ((e.kind === 'finding') !== (e.verdict !== null))
      throw new Error('Cada hallazgo necesita un resultado y sólo los hallazgos lo admiten.')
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

  const files = new Set<string>()
  for (const f of value.files) {
    if (files.has(f.id)) throw new Error('Hay adjuntos duplicados.')
    if (!studies.has(f.studyId)) throw new Error('Un adjunto cita un estudio inexistente.')
    files.add(f.id)
  }
}
