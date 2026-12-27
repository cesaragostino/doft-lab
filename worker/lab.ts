import {
  assessmentFields,
  outcomes,
  sourceFields,
  validAssessment,
  validSource,
  type Assessment,
  type Source,
  type SourceLink,
} from '../evidence.ts'
import { isCalendarDay, maxCalendarDay } from '../development.ts'
import { parseAgenda } from '../agenda.ts'
import { readGlossary } from '../glossary.ts'
import { readLabels } from '../record-labels.ts'
import {
  validImageHeader,
  kinds,
  statuses,
  studyOutcomes,
  verdicts,
  discussionLimit,
  trialLimits,
  trialOutcomes,
  validTrial,
} from '../shared.ts'
import type {
  AgendaRow,
  Approval,
  Attachment,
  DevelopmentRow,
  DiscussionPost,
  Entry,
  SharedReading,
  State,
  Study,
} from '../shared.ts'

export interface LabEnv {
  DB: D1Database
  BUCKET?: R2Bucket
  ATTACHMENTS?: KVNamespace
  ASSETS: Fetcher
}

const maxFile = 20 * 1024 * 1024
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
}

export function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers })
}

function json(
  value:
    | AgendaRow
    | DevelopmentRow
    | DiscussionPost
    | Source
    | SourceLink
    | Assessment
    | Study
    | State
    | Approval
    | Attachment
    | Entry,
  status = 200,
) {
  return Response.json(value, { status, headers })
}

function text(value: unknown, limit: number, optional = false): string {
  const s = typeof value === 'string' ? value.trim() : ''
  if (
    (!s && !optional) ||
    typeof value !== 'string' ||
    s.length > limit ||
    /[\0\ud800-\udfff]/u.test(s)
  ) {
    throw failure(400, 'Revisá los campos y su longitud.')
  }
  return s
}

function option<T extends string>(value: unknown, options: readonly T[]): T {
  if (typeof value === 'string' && options.includes(value as T)) return value as T
  throw failure(400, 'Opción no válida.')
}

function revision(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value
  throw failure(400, 'Versión no válida.')
}

// Bound both ordinary requests and requests without a declared length.
async function readBody(request: Request, multipart: true): Promise<FormData>
async function readBody(request: Request, multipart?: false): Promise<Record<string, unknown>>
async function readBody(request: Request, multipart = false) {
  const type = request.headers.get('Content-Type') || ''
  const expected = multipart ? 'multipart/form-data' : 'application/json'
  if (type.split(';')[0].trim().toLowerCase() !== expected) throw failure(415, 'Formato no admitido.')
  const limit = multipart ? maxFile + 64 * 1024 : 320 * 1024
  const tooBig = failure(413, 'El contenido supera el límite de tamaño.')
  if (Number(request.headers.get('Content-Length')) > limit) throw tooBig
  const reader = request.body?.getReader()
  if (!reader) throw failure(400, 'Solicitud vacía.')
  let bytes = 0
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await reader.read()
      if (chunk.done) return controller.close()
      bytes += chunk.value.byteLength
      if (bytes > limit) {
        controller.error(tooBig)
        return reader.cancel()
      }
      controller.enqueue(chunk.value)
    },
    cancel() {
      return reader.cancel()
    },
  })
  const body = new Response(stream, { headers: { 'Content-Type': type } })
  try {
    if (multipart) return await body.formData()
    const data: unknown = await body.json()
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {
    if (bytes > limit) throw tooBig
  }
  throw failure(400, 'No se pudo leer el contenido.')
}

// Keep the private catalog out of static assets, application state, and exports.
// The caller has passed the same authorization checks as for reading records.
async function presentation(env: LabEnv, section: 'labels' | 'glossary', reviewer = false) {
  const key = 'presentation/' + section + '.json'
  const max = 512 * 1024
  try {
    const blob = env.ATTACHMENTS
      ? await env.ATTACHMENTS.get(key, 'stream')
      : (await env.BUCKET?.get(key))?.body
    if (blob) {
      const reader = blob.getReader()
      const decoder = new TextDecoder()
      let bytes = 0
      let text = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        bytes += value.byteLength
        if (bytes > max) {
          await reader.cancel()
          return Response.json([], { headers })
        }
        text += decoder.decode(value, { stream: true })
      }
      const decoded = JSON.parse(text + decoder.decode())
      return Response.json(
        section === 'glossary' ? readGlossary(decoded, reviewer) : readLabels(decoded),
        { headers },
      )
    }
  } catch {
    // A missing or malformed translation must not hide the canonical records.
  }
  return Response.json([], { headers })
}

async function state(env: LabEnv, user: string, local: boolean, collaboration: boolean) {
  const result = await env.DB.batch([
    env.DB.prepare('SELECT * FROM studies ORDER BY updatedAt DESC, id'),
    env.DB.prepare('SELECT * FROM entries ORDER BY createdAt DESC, id'),
    env.DB.prepare('SELECT * FROM files ORDER BY createdAt DESC, id'),
    env.DB.prepare('SELECT * FROM history ORDER BY updatedAt DESC, id, revision DESC'),
    env.DB.prepare('SELECT * FROM approvals ORDER BY createdAt DESC, author'),
    env.DB.prepare('SELECT * FROM sources ORDER BY createdAt DESC, id'),
    env.DB.prepare('SELECT * FROM sourceLinks ORDER BY createdAt DESC, sourceId'),
    env.DB.prepare('SELECT * FROM assessments ORDER BY createdAt DESC, edition DESC, id'),
    env.DB.prepare('SELECT * FROM agenda'),
    env.DB.prepare('SELECT * FROM development ORDER BY studyId'),
    env.DB.prepare('SELECT * FROM discussions ORDER BY createdAt, rowid'),
  ])
  // A single D1 transaction keeps all lists on the same revision.
  const [
    studies,
    entries,
    files,
    history,
    approvals,
    sources,
    sourceLinks,
    assessments,
    agenda,
    development,
    discussions,
  ] = result.map((row) => row.results) as unknown as [
    Study[],
    Entry[],
    Attachment[],
    Study[],
    Approval[],
    Source[],
    SourceLink[],
    Assessment[],
    AgendaRow[],
    DevelopmentRow[],
    DiscussionPost[],
  ]
  return json({
    user,
    local,
    collaboration,
    studies,
    entries,
    files,
    history,
    approvals,
    sources,
    sourceLinks,
    assessments,
    agenda,
    development,
    discussions,
  })
}

export type ReadingGrant = {
  studyId: string
  revision: number
  entries: string[]
  files: string[]
}

type ReviewAccess = { trials: readonly string[]; packages: readonly ReadingGrant[] }

// Entries are immutable and carry a revision. Files have only a study and an
// immutable ID. Never infer a file grant from links or the current study.
async function sharedReadings(
  db: D1Database,
  packages: readonly ReadingGrant[],
): Promise<SharedReading[]> {
  if (!packages.length) return []
  const grants = JSON.stringify(packages)
  const [texts, attachments] = await db.batch([
    db
      .prepare(
        `
      SELECT p.key AS packet, e.id, e.title, e.kind, e.body
      FROM json_each(?) p, json_each(p.value, '$.entries') item
      JOIN entries e ON e.id=item.value AND e.studyId=json_extract(p.value, '$.studyId')
      WHERE e.revision=json_extract(p.value, '$.revision') AND e.kind IN ('finding','note')
      ORDER BY p.key, item.key
    `,
      )
      .bind(grants),
    db
      .prepare(
        `
      SELECT p.key AS packet, f.id, f.name, f.size
      FROM json_each(?) p, json_each(p.value, '$.files') item
      JOIN files f ON f.id=item.value AND f.studyId=json_extract(p.value, '$.studyId')
      ORDER BY p.key, item.key
    `,
      )
      .bind(grants),
  ])
  const readings: SharedReading[] = packages.map(({ studyId, revision }) => ({
    studyId,
    revision,
    entries: [],
    files: [],
  }))
  for (const { packet, id, title, kind, body } of texts.results as (SharedReading['entries'][number] & {
    packet: number
  })[]) {
    readings[packet].entries.push({ id, title, kind, body })
  }
  for (const { packet, id, name, size } of attachments.results as (SharedReading['files'][number] & {
    packet: number
  })[]) {
    readings[packet].files.push({ id, name, size })
  }
  // Reject the entire package if any item has disappeared or changed scope.
  return readings.filter(
    (reading, i) =>
      reading.entries.length === packages[i].entries.length &&
      reading.files.length === packages[i].files.length,
  )
}

// Never return current study content, editorial metadata or private catalogs.
async function reviewerState(db: D1Database, user: string, access: ReviewAccess) {
  const ids = JSON.stringify(access.trials)
  const allowed = "e.kind='experiment' AND e.id IN (SELECT value FROM json_each(?))"
  const [results, posts] = await db.batch([
    db
      .prepare(
        `SELECT e.id, e.studyId, e.title, e.body, e.kind, e.verdict, e.author, e.createdAt, e.revision,
        e.trialOutcome, e.trialSummary, e.trialLimit, e.trialSource,
        COALESCE(s.title, h.title, e.title) AS studyTitle
       FROM entries e
       LEFT JOIN studies s ON s.id=e.studyId AND s.revision=e.revision
       LEFT JOIN history h ON h.id=e.studyId AND h.revision=e.revision
       WHERE ${allowed} ORDER BY e.createdAt DESC, e.id`,
      )
      .bind(ids),
    db
      .prepare(
        `SELECT d.id, d.entryId, d.parentId, d.body, d.author, d.createdAt
       FROM discussions d JOIN entries e ON e.id=d.entryId
       WHERE ${allowed} ORDER BY d.createdAt, d.rowid`,
      )
      .bind(ids),
  ])
  const titles = new Map<string, { title: string; revision: number }>()
  const rows = results.results as unknown as (Entry & { studyTitle: string })[]
  const entries = rows.map(({ studyTitle, ...entry }) => {
    const revision = entry.revision ?? 0
    if (revision > (titles.get(entry.studyId)?.revision ?? -1))
      titles.set(entry.studyId, { title: studyTitle, revision })
    return entry
  })
  // Only id and title are real study metadata. The remaining fields are
  // placeholders for the shared State shape and not for display.
  const studies = Array.from(titles, ([id, { title }]): Study => ({
    id,
    title,
    question: '',
    topic: '',
    author: '',
    createdAt: '',
    updatedAt: '',
    status: 'review',
    studyOutcome: null,
    revision: 0,
    joint: 0,
  }))
  return json({
    user,
    reviewer: true,
    ...(access.packages.length ? { readings: await sharedReadings(db, access.packages) } : {}),
    local: false,
    collaboration: false,
    studies,
    entries,
    discussions: posts.results as unknown as DiscussionPost[],
    files: [],
    history: [],
    approvals: [],
    sources: [],
    sourceLinks: [],
    assessments: [],
    agenda: [],
    development: [],
  })
}

// Match ideaHistory's first idea revision, including legacy entries without a revision.
const pendingIdeas = `
  SELECT origin.id FROM (
    SELECT id, revision, updatedAt, ROW_NUMBER() OVER (PARTITION BY id ORDER BY revision) AS seq
    FROM (
      SELECT id, revision, updatedAt FROM studies WHERE status='idea'
      UNION ALL
      SELECT id, revision, updatedAt FROM history WHERE status='idea'
    )
  ) origin
  LEFT JOIN entries e ON e.studyId = origin.id AND e.kind IN ('experiment','finding')
    AND (e.revision >= origin.revision OR (e.revision IS NULL AND e.createdAt >= origin.updatedAt))
  WHERE origin.seq = 1 AND e.id IS NULL`

async function saveAgenda(request: Request, db: D1Database, user: string) {
  const data = await readBody(request)
  const expected = data.revision === 0 ? 0 : revision(data.revision)
  const items = parseAgenda(data.items)
  if (!items || !Number.isSafeInteger(expected + 1))
    return failure(400, 'Revisá las prioridades y el foco.')

  // Validate the entire list and the previous revision in the write itself. A concurrent
  // experiment or another editor's reorder must cause a conflict, never a partial save.
  const saved = await db
    .prepare(
      `INSERT INTO agenda (id, revision, items, author, createdAt)
       SELECT 1, ?, draft.items, ?, ? FROM (SELECT ? AS items) draft
       WHERE ? = COALESCE((SELECT revision FROM agenda WHERE id=1), 0)
       AND NOT EXISTS (
         SELECT json_extract(value, '$.studyId') FROM json_each(draft.items)
         EXCEPT
         ${pendingIdeas}
       )
       ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, items=excluded.items,
         author=excluded.author, createdAt=excluded.createdAt
       RETURNING *`,
    )
    .bind(expected + 1, user, new Date().toISOString(), JSON.stringify(items), expected)
    .first<AgendaRow>()
  return saved ? json(saved) : failure(409, 'La lista de pendientes cambió. Recargá y revisá el orden.')
}

async function saveDevelopment(request: Request, db: D1Database, user: string) {
  const { studyId, startedOn, revision: version } = await readBody(request)
  const expected = version === 0 ? 0 : revision(version)
  const createdAt = new Date().toISOString()
  if (
    typeof studyId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(studyId) ||
    !Number.isSafeInteger(expected + 1) ||
    (startedOn !== null && (!isCalendarDay(startedOn) || startedOn > maxCalendarDay(createdAt)))
  )
    return failure(400, 'Revisá la idea y la fecha de inicio.')

  // A study may have changed status or recorded work since this editor opened.
  // Its tracking revision is independent of both the study revision and agenda.
  const saved = await db
    .prepare(
      `INSERT INTO development (studyId, startedOn, revision, author, createdAt)
       SELECT s.id, ?, ?, ?, ? FROM studies s
       WHERE s.id=? AND s.status='idea' AND s.id IN (${pendingIdeas})
       AND ? = COALESCE((SELECT revision FROM development WHERE studyId=s.id), 0)
       ON CONFLICT(studyId) DO UPDATE SET startedOn=excluded.startedOn, revision=excluded.revision,
         author=excluded.author, createdAt=excluded.createdAt
       RETURNING *`,
    )
    .bind(startedOn, expected + 1, user, createdAt, studyId, expected)
    .first<DevelopmentRow>()
  return saved
    ? json(saved)
    : failure(409, 'La idea o su seguimiento cambió. Recargá y revisá el estado.')
}

const conflict = () => failure(409, 'El estudio cambió. Recargá y revisá la nueva versión.')

async function saveStudy(
  request: Request,
  db: D1Database,
  user: string,
  studyId?: string,
  collaboration = false,
) {
  const data = await readBody(request)
  const title = text(data.title, 160)
  const question = text(data.question, 12000)
  const topic = text(data.topic, 80, true)
  const status = option(data.status, statuses)
  const studyOutcome = data.studyOutcome == null ? null : option(data.studyOutcome, studyOutcomes)
  if (studyOutcome && status !== 'closed') return failure(400, 'Opción no válida.')
  const now = new Date().toISOString()
  if (!studyId) {
    const id = crypto.randomUUID()
    if (data.joint === true && !collaboration) {
      return failure(400, 'Un estudio conjunto necesita dos cuentas habilitadas.')
    }
    const joint = data.joint === true ? 1 : 0
    await db
      .prepare(
        'INSERT INTO studies (id, title, question, topic, status, createdAt, updatedAt, author, revision, joint, studyOutcome) VALUES (?,?,?,?,?,?,?,?,1,?,?)',
      )
      .bind(id, title, question, topic, status, now, now, user, joint, studyOutcome)
      .run()
    return json(
      {
        id,
        title,
        question,
        topic,
        status,
        studyOutcome,
        createdAt: now,
        updatedAt: now,
        author: user,
        revision: 1,
        joint,
      },
      201,
    )
  }

  // Clients that predate the outcome field can edit a closed study without erasing its assessment.
  // Reopening clears the current outcome, while history retains the closed revision.
  const preserve = status === 'closed' && !Object.hasOwn(data, 'studyOutcome')
  // Both statements are guarded by the same revision, in one atomic D1 batch.
  const expected = revision(data.revision)
  const [, updated] = await db.batch<Study>([
    db
      .prepare('INSERT INTO history SELECT * FROM studies WHERE id=? AND revision=?')
      .bind(studyId, expected),
    db
      .prepare(
        `UPDATE studies SET title=?, question=?, topic=?, status=?, updatedAt=?, author=?,
         studyOutcome=CASE WHEN ? THEN studyOutcome ELSE ? END, revision=revision+1
         WHERE id=? AND revision=? RETURNING *`,
      )
      .bind(
        title,
        question,
        topic,
        status,
        now,
        user,
        Number(preserve),
        studyOutcome,
        studyId,
        expected,
      ),
  ])
  if (!updated.results.length) return conflict()
  return json(updated.results[0])
}

async function approve(request: Request, db: D1Database, user: string, id: string) {
  const current = revision((await readBody(request)).revision)
  const createdAt = new Date().toISOString()
  const result = await db
    .prepare(
      `INSERT INTO approvals (studyId, revision, author, createdAt)
    SELECT id, revision, ?, ? FROM studies WHERE id=? AND revision=?
    ON CONFLICT(studyId, revision, author) DO NOTHING RETURNING *`,
    )
    .bind(user, createdAt, id, current)
    .first<Approval>()
  if (!result) return failure(409, 'La versión cambió o ya la aprobaste. Recargá el estudio.')
  return json(result, 201)
}

async function requireStudy(db: D1Database, id: string) {
  if (!(await db.prepare('SELECT id FROM studies WHERE id=?').bind(id).first())) {
    throw failure(404, 'No se encontró el estudio.')
  }
}

async function addEntry(request: Request, db: D1Database, user: string) {
  const data = await readBody(request)
  const studyId = text(data.studyId, 64)
  const title = text(data.title, 160)
  const body = text(data.body, 50000)
  const kind = option(data.kind, kinds)
  const verdict = kind === 'finding' ? option(data.verdict, verdicts) : null
  if (kind !== 'finding' && data.verdict != null)
    return failure(400, 'El resultado sólo corresponde a hallazgos.')
  const trialOutcome = data.trialOutcome == null ? null : option(data.trialOutcome, trialOutcomes)
  const trialSummary = text(data.trialSummary ?? '', trialLimits.trialSummary, true) || null
  const trialLimit = text(data.trialLimit ?? '', trialLimits.trialLimit, true) || null
  const trialSource = text(data.trialSource ?? '', trialLimits.trialSource, true) || null
  if (!validTrial({ kind, trialOutcome, trialSummary, trialLimit, trialSource }))
    return failure(400, 'Revisá el resultado, el resumen y el alcance de la prueba.')
  const expected = revision(data.revision)
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  // Check revision and both approvals in the insert itself, including concurrent edits.
  const needsAgreement = kind === 'experiment' || kind === 'finding'
  const saved = await db
    .prepare(
      `INSERT INTO entries (id, studyId, title, body, kind, verdict, author, createdAt, revision,
      trialOutcome, trialSummary, trialLimit, trialSource)
    SELECT ?, s.id, ?, ?, ?, ?, ?, ?, s.revision, ?, ?, ?, ? FROM studies s
    WHERE s.id=? AND s.revision=? AND (s.joint=0 OR ?=0 OR
      (SELECT COUNT(*) FROM approvals a WHERE a.studyId=s.id AND a.revision=s.revision) >= 2)
    RETURNING *`,
    )
    .bind(
      id,
      title,
      body,
      kind,
      verdict,
      user,
      createdAt,
      trialOutcome,
      trialSummary,
      trialLimit,
      trialSource,
      studyId,
      expected,
      Number(needsAgreement),
    )
    .first<Entry>()
  if (!saved) {
    const study = await db
      .prepare('SELECT revision FROM studies WHERE id=?')
      .bind(studyId)
      .first<Study>()
    if (!study) return failure(404, 'No se encontró el estudio.')
    if (study.revision !== expected) return conflict()
    return failure(409, 'Faltan dos aprobaciones distintas para habilitar esta versión del estudio.')
  }
  return json(saved, 201)
}

async function addDiscussion(
  request: Request,
  db: D1Database,
  user: string,
  trials?: readonly string[],
) {
  const data = await readBody(request)
  const entryId = text(data.entryId, 64)
  if (trials && !trials.includes(entryId)) return failure(403, 'Acceso no permitido.')
  const parentId = data.parentId == null ? null : text(data.parentId, 64)
  const body = text(data.body, discussionLimit)
  // The immutable entry pins the original revision. A later study edit must not
  // move this conversation or require re-approving a study just to reply.
  const post = await db
    .prepare(
      `INSERT INTO discussions (id, entryId, parentId, body, author, createdAt)
       SELECT ?, e.id, ?, ?, ?, ? FROM entries e
       WHERE e.id=? AND e.kind='experiment'
         AND (? IS NULL OR EXISTS (SELECT 1 FROM discussions d WHERE d.entryId=e.id AND d.id=?))
       RETURNING *`,
    )
    .bind(
      crypto.randomUUID(),
      parentId,
      body,
      user,
      new Date().toISOString(),
      entryId,
      parentId,
      parentId,
    )
    .first<DiscussionPost>()
  return post ? json(post, 201) : failure(404, 'No se encontró la prueba o el comentario en esa prueba.')
}

function fields<T extends Record<string, number>>(data: Record<string, unknown>, limits: T) {
  return Object.fromEntries(
    Object.entries(limits).map(([key, limit]) => [key, text(data[key] ?? '', limit, true)]),
  ) as Record<keyof T, string>
}

async function saveEvidence(request: Request, db: D1Database, user: string, path: string) {
  const data = await readBody(request)
  const createdAt = new Date().toISOString()
  if (path === '/api/source-links') {
    const saved = await db
      .prepare(
        `INSERT INTO sourceLinks (sourceId,studyId,revision,author,createdAt)
       SELECT f.id,s.id,s.revision,?,? FROM sources f,studies s
       WHERE f.id=? AND s.id=? AND s.revision=?
       ON CONFLICT(sourceId,studyId,revision) DO NOTHING RETURNING *`,
      )
      .bind(user, createdAt, text(data.sourceId, 64), text(data.studyId, 64), revision(data.revision))
      .first<SourceLink>()
    return saved ? json(saved, 201) : failure(409, 'Verificá la versión y si ya se vinculó esa fuente.')
  }
  const id = crypto.randomUUID()
  if (path === '/api/sources') {
    const v = fields(data, sourceFields)
    if (!validSource(v)) return failure(400, 'Revisá los datos de la fuente, el reloj y la huella.')
    const row: Source = { id, ...v, author: user, createdAt }
    await db
      .prepare(
        `INSERT INTO sources (id,name,sourceVersion,locator,sha256,method,nominal,tick,step,stride,tolerance,unit,author,createdAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id,
        v.name,
        v.sourceVersion,
        v.locator,
        v.sha256,
        v.method,
        v.nominal,
        v.tick,
        v.step,
        v.stride,
        v.tolerance,
        v.unit,
        user,
        createdAt,
      )
      .run()
    return json(row, 201)
  }
  const v = { ...fields(data, assessmentFields), result: option(data.result, outcomes) }
  if (!validAssessment(v))
    return failure(400, 'Revisá el criterio y los datos de la prueba de pronóstico.')
  const edition = revision(data.edition)
  const saved = await db
    .prepare(
      `INSERT INTO assessments (id,entryId,edition,umfVersion,claim,origin,horizon,metric,baseline,holdout,reason,result,author,createdAt)
    SELECT ?,e.id,?,?,?,?,?,?,?,?,?,?,?,? FROM entries e WHERE e.id=? AND e.kind='finding'
    AND ?=(SELECT COALESCE(MAX(a.edition),0)+1 FROM assessments a WHERE a.entryId=e.id AND a.umfVersion=?)
    RETURNING *`,
    )
    .bind(
      id,
      edition,
      v.umfVersion,
      v.claim,
      v.origin,
      v.horizon,
      v.metric,
      v.baseline,
      v.holdout,
      v.reason,
      v.result,
      user,
      createdAt,
      text(data.entryId, 64),
      edition,
      v.umfVersion,
    )
    .first<Assessment>()
  return saved
    ? json(saved, 201)
    : failure(409, 'Verificá el hallazgo y la última edición de su evaluación.')
}

const imageTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}
const extension = (name: string) => name.split('.').pop()!.toLowerCase()
const storageKey = (id: string) => 'attachments/' + id

async function upload(request: Request, env: LabEnv, user: string) {
  const data = await readBody(request, true)
  const studyId = text(data.get('studyId'), 64)
  const file = data.get('file')
  if (!file || typeof file === 'string' || file.size < 1)
    return failure(400, 'Falta el archivo o está vacío.')
  if (file.size > maxFile) return failure(413, 'El archivo supera 20 MiB.')
  const name = text(file.name, 240).normalize('NFC')
  if (
    /[\/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name) ||
    !/^.+\.(png|jpe?g|webp|pdf|csv|txt|md|json|zip|npz)$/i.test(name)
  ) {
    return failure(400, 'Nombre o tipo de archivo no permitido.')
  }

  // Never trust a caller-provided Content-Type for a same-origin preview.
  const ext = extension(name)
  if (imageTypes[ext]) {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    if (!validImageHeader(ext, bytes))
      return failure(400, 'El contenido de la imagen no coincide con su extensión.')
  }

  await requireStudy(env.DB, studyId)
  const id = crypto.randomUUID()
  const key = storageKey(id)
  const createdAt = new Date().toISOString()
  // One immutable key per file. A deployment uses either KV or R2, never both.
  if (Boolean(env.ATTACHMENTS) === Boolean(env.BUCKET)) {
    return failure(503, 'Revisá la configuración del almacenamiento de adjuntos.')
  }
  if (env.ATTACHMENTS) await env.ATTACHMENTS.put(key, file.stream())
  else await env.BUCKET!.put(key, file)
  try {
    await env.DB.prepare(
      'INSERT INTO files (id, studyId, name, size, author, createdAt) VALUES (?,?,?,?,?,?)',
    )
      .bind(id, studyId, name, file.size, user, createdAt)
      .run()
  } catch (error) {
    await (env.ATTACHMENTS ?? env.BUCKET!).delete(key)
    throw error
  }
  return json({ id, studyId, name, size: file.size, author: user, createdAt }, 201)
}

async function download(env: LabEnv, id: string) {
  const meta = await env.DB.prepare('SELECT name FROM files WHERE id=?')
    .bind(id)
    .first<{ name: string }>()
  if (!meta) return failure(404, 'Archivo no disponible.')
  const body = env.ATTACHMENTS
    ? await env.ATTACHMENTS.get(storageKey(id), 'stream')
    : (await env.BUCKET?.get(storageKey(id)))?.body
  if (!body) return failure(404, 'Archivo no disponible.')
  const type = imageTypes[extension(meta.name)]
  const encoded = encodeURIComponent(meta.name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16),
  )
  return new Response(body, {
    headers: {
      ...headers,
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; sandbox",
      'Content-Type': type || 'application/octet-stream',
      'Content-Disposition': (type ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encoded,
    },
  })
}

export async function serve(
  request: Request,
  env: LabEnv,
  user: string,
  local: boolean,
  collaboration = false,
  review?: ReviewAccess,
): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const method = request.method
  try {
    if (method !== 'GET' && method !== 'HEAD' && request.headers.get('Origin') !== url.origin) {
      return failure(403, 'Origen no permitido.')
    }
    if (path !== '/api' && !path.startsWith('/api/')) {
      if (review && method !== 'GET') return failure(403, 'Acceso no permitido.')
      const asset = await env.ASSETS.fetch(request)
      const response = new Response(asset.body, asset)
      for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
      return response
    }
    if (method === 'GET' && path === '/api/glossary')
      return await presentation(env, 'glossary', !!review)
    // Explicit allowlist so new editor routes remain private by default.
    if (review) {
      if (method === 'GET' && path === '/api/labels') return Response.json([], { headers })
      if (method === 'GET' && path === '/api/state') return await reviewerState(env.DB, user, review)
      if (method === 'POST' && path === '/api/discussions' && review.trials.length)
        return await addDiscussion(request, env.DB, user, review.trials)
      const file = path.match(/^\/api\/files\/([\w-]+)$/)
      if (method === 'GET' && file) {
        const id = file[1]
        const candidates = review.packages.filter((p) => p.files.includes(id))
        const readings = await sharedReadings(env.DB, candidates)
        if (readings.some((r) => r.files.some((f) => f.id === id))) return await download(env, id)
      }
      return failure(403, 'Acceso no permitido.')
    }
    if (method === 'GET' && path === '/api/labels') return await presentation(env, 'labels')
    if (method === 'GET' && path === '/api/state') return await state(env, user, local, collaboration)
    if (method === 'PUT' && path === '/api/agenda') return await saveAgenda(request, env.DB, user)
    if (method === 'PUT' && path === '/api/development')
      return await saveDevelopment(request, env.DB, user)
    if (method === 'POST' && path === '/api/studies')
      return await saveStudy(request, env.DB, user, undefined, collaboration)
    if (method === 'POST' && path === '/api/entries') return await addEntry(request, env.DB, user)
    if (method === 'POST' && path === '/api/discussions')
      return await addDiscussion(request, env.DB, user)
    if (method === 'POST' && ['/api/sources', '/api/source-links', '/api/assessments'].includes(path))
      return await saveEvidence(request, env.DB, user, path)
    if (method === 'POST' && path === '/api/files') return await upload(request, env, user)
    const study = path.match(/^\/api\/studies\/([\w-]+)(\/approvals)?$/)
    if (study && method === 'PUT' && !study[2]) return await saveStudy(request, env.DB, user, study[1])
    if (study && method === 'POST' && study[2]) return await approve(request, env.DB, user, study[1])
    const file = path.match(/^\/api\/files\/([\w-]+)$/)
    if (method === 'GET' && file) return await download(env, file[1])
    return failure(404, 'Ruta no disponible.')
  } catch (error) {
    if (error instanceof Response) return error
    // Avoid logging input data, Access tokens or raw database errors.
    return failure(500, 'No se pudo completar la operación.')
  }
}
