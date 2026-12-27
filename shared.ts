import type { Evidence } from './evidence.ts'
export const statuses = ['idea', 'active', 'review', 'closed'] as const
export const studyOutcomes = ['achieved', 'partial', 'failed', 'inconclusive'] as const
export type StudyOutcome = (typeof studyOutcomes)[number]
export const kinds = ['note', 'hypothesis', 'experiment', 'finding', 'comment'] as const
export const verdicts = ['observation', 'supported', 'inconclusive', 'unsupported', 'withdrawn'] as const
export const trialOutcomes = ['positive', 'negative', 'undetected', 'inconclusive'] as const
export const trialLimits = { trialSummary: 500, trialLimit: 1000, trialSource: 300 } as const
export const discussionLimit = 5000
export type Status = (typeof statuses)[number]
export type Kind = (typeof kinds)[number]
export type Verdict = (typeof verdicts)[number]
export type TrialOutcome = (typeof trialOutcomes)[number]

export interface TrialFields {
  trialOutcome: TrialOutcome | null
  trialSummary: string | null
  trialLimit: string | null
  trialSource: string | null
}

// Old experiments and other journal entries have no trial result.
export function validTrial({
  kind,
  trialOutcome,
  trialSummary,
  trialLimit,
  trialSource,
}: TrialFields & { kind: Kind }) {
  if (trialOutcome === null) return trialSummary === null && trialLimit === null && trialSource === null
  const valid = (s: unknown, max: number) =>
    typeof s === 'string' &&
    s.length > 0 &&
    s.length <= max &&
    s.trim() === s &&
    !/[\0\ud800-\udfff]/u.test(s)
  return (
    kind === 'experiment' &&
    trialOutcomes.includes(trialOutcome) &&
    valid(trialSummary, trialLimits.trialSummary) &&
    valid(trialLimit, trialLimits.trialLimit) &&
    (trialSource === null || valid(trialSource, trialLimits.trialSource))
  )
}

export interface Study {
  id: string
  title: string
  question: string
  topic: string
  status: Status
  studyOutcome: StudyOutcome | null
  createdAt: string
  updatedAt: string
  author: string
  revision: number
  joint: 0 | 1
}
export interface Entry extends TrialFields {
  revision: number | null
  id: string
  studyId: string
  title: string
  body: string
  kind: Kind
  verdict: Verdict | null
  author: string
  createdAt: string
}
export interface DiscussionPost {
  id: string
  entryId: string
  parentId: string | null
  body: string
  author: string
  createdAt: string
}
export interface Attachment {
  id: string
  studyId: string
  name: string
  size: number
  author: string
  createdAt: string
}
export type SharedReading = {
  studyId: string
  revision: number
  entries: Pick<Entry, 'id' | 'title' | 'kind' | 'body'>[]
  files: Pick<Attachment, 'id' | 'name' | 'size'>[]
}
export interface Approval {
  studyId: string
  revision: number
  author: string
  createdAt: string
}
export interface AgendaItem {
  studyId: string
  reason: string
  focus: boolean
}
export interface AgendaRow {
  id: 1
  revision: number
  items: string
  author: string
  createdAt: string
}
export interface DevelopmentRow {
  studyId: string
  startedOn: string | null
  revision: number
  author: string
  createdAt: string
}
export interface State extends Evidence {
  agenda: AgendaRow[]
  development: DevelopmentRow[]
  user: string
  local: boolean
  collaboration: boolean
  reviewer?: boolean
  readings?: SharedReading[]
  studies: Study[]
  entries: Entry[]
  discussions: DiscussionPost[]
  files: Attachment[]
  history: Study[]
  approvals: Approval[]
}

// Applied to both uploads and restored files before serving inline.
export function validImageHeader(ext: string, bytes: Uint8Array) {
  if (!['png', 'webp', 'jpg', 'jpeg'].includes(ext)) return true
  const starts = (...signature: number[]) => signature.every((x, i) => bytes[i] === x)
  return ext === 'png'
    ? starts(137, 80, 78, 71, 13, 10, 26, 10)
    : ext === 'webp'
      ? starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP'
      : starts(255, 216, 255)
}
