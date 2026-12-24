import type { State, Study, AgendaItem } from '../shared.ts'
import type { ideaHistory } from './priorityOrder.ts'

export const branches = ['developing', 'waiting', 'review', 'recorded', 'closed'] as const
export type Branch = (typeof branches)[number]
export type StudyProgress = {
  phase: Branch
  started?: string
  priority?: AgendaItem & { rank: number }
}

// Use civil dates in the viewer's calendar. Whole days survive DST and midnight.
export function localDay(d = new Date()) {
  return [
    d.getFullYear().toString().padStart(4, '0'),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function elapsedDays(start: string, today: string) {
  return Math.max(0, (Date.parse(today) - Date.parse(start)) / 86400000)
}

export function studyProgress(
  data: Pick<State, 'studies' | 'history' | 'development'>,
  ideas: ReturnType<typeof ideaHistory>,
) {
  const result = new Map<string, StudyProgress>()
  const starts = new Map(data.development?.map((row) => [row.studyId, row.startedOn]))
  for (const s of data.studies) {
    const priority = ideas.priorities.get(s.id)
    const explicit = starts.get(s.id)
    if (s.status === 'closed' || s.status === 'review') {
      result.set(s.id, { phase: s.status, priority })
    } else if (s.status === 'active') {
      // An active study may predate explicit idea tracking. Only its current
      // uninterrupted active period counts. Ordinary edits do not reset it.
      const lastOther = data.history
        .filter((h) => h.id === s.id && h.status !== 'active')
        .reduce((a, h) => Math.max(a, h.revision), 0)
      const first = data.history.find((h) => h.id === s.id && h.revision === lastOther + 1) ?? s
      result.set(s.id, {
        phase: 'developing',
        priority,
        started: explicit || localDay(new Date(first.updatedAt)),
      })
    } else if (ideas.work.has(s.id)) {
      result.set(s.id, { phase: 'recorded' })
    } else if (explicit) {
      result.set(s.id, { phase: 'developing', started: explicit, priority })
    } else result.set(s.id, { phase: 'waiting', priority })
  }
  return result
}

export function treeGroups(studies: Study[], progress: Map<string, StudyProgress>) {
  const byRank = (s: Study) => progress.get(s.id)?.priority?.rank ?? Number.MAX_SAFE_INTEGER
  return branches
    .map((phase) => ({
      phase,
      studies: studies
        .filter((st) => progress.get(st.id)?.phase === phase)
        .sort((a, b) => byRank(a) - byRank(b)),
    }))
    .filter((g) => g.studies.length)
}
