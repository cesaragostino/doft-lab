import { parseAgenda } from '../agenda.ts'
import type { AgendaItem, AgendaRow, Entry, Study, State } from '../shared.ts'

// Keep an explicit focus. Finishing a study must never choose the next focus for us.
export function openOrder(rows: AgendaRow[] = [], open: Set<string>) {
  if (!rows.length) return []
  try {
    const items = parseAgenda(JSON.parse(rows[0].items))
    return items?.filter((item) => open.has(item.studyId)) ?? null
  } catch {
    return null
  }
}

export type Move = 'add' | 'remove' | 'up' | 'down' | 'focus'
export function moveIdea(items: AgendaItem[], studyId: string, action: Move): AgendaItem[] {
  const pos = items.findIndex((item) => item.studyId === studyId)
  const item = items[pos] ?? { studyId, reason: '', focus: false }
  if (action === 'focus') {
    if (item.focus) return [{ ...item, focus: false }, ...items.slice(1)]
    return [
      { ...item, focus: true },
      ...items.filter((i) => i.studyId !== studyId).map((i) => ({ ...i, focus: false })),
    ]
  }
  if (action === 'add') return pos === -1 ? [...items, item] : items
  if (pos < 0) return items
  if (action === 'remove') return items.filter((i) => i.studyId !== studyId)
  const dest = action === 'up' ? pos - 1 : pos + 1
  if (!items[dest] || items[dest].focus || item.focus) return items
  const next = [...items]
  next[pos] = next[dest]
  next[dest] = item
  return next
}

// A new revision can move an idea to another status. Its origin and first recorded work stay visible.
export function ideaHistory(data: Pick<State, 'studies' | 'history' | 'entries' | 'agenda'>) {
  const origins = new Map<string, Study>()
  for (const study of [...data.history, ...data.studies]) {
    if (study.status !== 'idea') continue
    const first = origins.get(study.id)
    if (!first || study.revision < first.revision) origins.set(study.id, study)
  }
  const work = new Map<string, Entry>()
  for (const entry of data.entries) {
    if (entry.kind !== 'experiment' && entry.kind !== 'finding') continue
    const origin = origins.get(entry.studyId)
    if (!origin) continue
    // An older experiment cannot complete an idea that was only recorded later.
    if (entry.revision === null ? entry.createdAt < origin.updatedAt : entry.revision < origin.revision)
      continue
    const first = work.get(entry.studyId)
    if (!first || entry.createdAt < first.createdAt) work.set(entry.studyId, entry)
  }
  const open = new Set(data.studies.filter((s) => origins.has(s.id) && !work.has(s.id)).map((s) => s.id))
  const plan = openOrder(data.agenda, open)
  const priorities = new Map((plan ?? []).map((item, i) => [item.studyId, { ...item, rank: i + 1 }]))
  return { origins, work, pendingCount: open.size, plan, priorities }
}
