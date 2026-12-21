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
export interface State {
  user: string
  local: boolean
  collaboration: boolean
  studies: Study[]
  entries: Entry[]
  files: Attachment[]
  history: Study[]
  approvals: Approval[]
}
