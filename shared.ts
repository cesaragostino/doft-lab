import type { Evidence } from './evidence.ts'
export const statuses = ['idea', 'active', 'review', 'closed'] as const
export const kinds = ['note', 'hypothesis', 'experiment', 'finding', 'comment'] as const
export const verdicts = ['observation', 'supported', 'inconclusive', 'unsupported', 'withdrawn'] as const
export type Status = (typeof statuses)[number]
export type Kind = (typeof kinds)[number]
export type Verdict = (typeof verdicts)[number]

export interface Study {
  id: string
  title: string
  question: string
  topic: string
  status: Status
  createdAt: string
  updatedAt: string
  author: string
  revision: number
  joint: 0 | 1
}
export interface Entry {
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
export interface Attachment {
  id: string
  studyId: string
  name: string
  size: number
  author: string
  createdAt: string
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
  studies: Study[]
  entries: Entry[]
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
