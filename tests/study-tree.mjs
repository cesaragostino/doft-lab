import assert from 'node:assert/strict'
import test from 'node:test'
import { elapsedDays, localDay, studyProgress, treeGroups } from '../src/studyTree.ts'
import { ideaHistory } from '../src/priorityOrder.ts'
import { indexLabels } from '../record-labels.ts'

test('civil day counts do not depend on hours, leaps or DST', () => {
  assert.equal(localDay(new Date(2024, 1, 29, 23, 58)), '2024-02-29')
  assert.equal(elapsedDays('2024-02-28', '2024-03-01'), 2)
  assert.equal(elapsedDays('2025-03-08', '2025-03-10'), 2)
  assert.equal(elapsedDays('2025-10-02', '2025-10-02'), 0)
  assert.equal(elapsedDays('2025-10-03', '2025-10-02'), 0)
})

test('each study has one branch, work can run concurrently and rank is distinct from start', () => {
  const studies = ['alpha', 'beta', 'gamma', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'].map((id) => ({
    id,
    status: 'idea',
    revision: 1,
    updatedAt: '2024-02-01',
  }))
  studies[5].status = 'review'
  studies[6].status = 'closed'
  const items = ['gamma', 'beta', 'delta', 'alpha'].map((studyId, i) => ({
    studyId,
    focus: !i,
    reason: '',
  }))
  const state = {
    studies,
    history: [],
    entries: [{ kind: 'finding', studyId: 'echo', revision: 1 }],
    agenda: [{ items: JSON.stringify(items) }],
    development: [
      { studyId: 'alpha', startedOn: '2024-01-01' },
      { studyId: 'beta', startedOn: '2024-01-02' },
      { studyId: 'delta', startedOn: null },
      { studyId: 'echo', startedOn: '2024-01-02' },
    ],
  }
  const progress = studyProgress(state, ideaHistory(state))
  assert.equal(progress.get('gamma').priority.focus, true)
  assert.equal(progress.get('gamma').started, undefined)
  assert.equal(progress.get('beta').priority.rank, 2)
  assert.equal(progress.get('alpha').started, '2024-01-01')
  assert.deepEqual(
    treeGroups(studies, progress).map((g) => [g.phase, g.studies.map((s) => s.id)]),
    [
      ['developing', ['beta', 'alpha']],
      ['waiting', ['gamma', 'delta', 'hotel']],
      ['review', ['foxtrot']],
      ['recorded', ['echo']],
      ['closed', ['golf']],
    ],
  )
})

test('edits preserve the start of the latest continuous active period', () => {
  const history = ['active', 'idea', 'active'].map((status, i) => ({
    status,
    id: 'one',
    revision: i + 1,
    updatedAt: '2024-01-0' + (i + 1) + 'T12:00:00',
  }))
  const state = {
    studies: [{ id: 'one', status: 'active', revision: 4, updatedAt: '2024-02-07' }],
    entries: [],
    history,
    agenda: [],
    development: [],
  }
  assert.equal(studyProgress(state, ideaHistory(state)).get('one').started, '2024-01-03')
})
test('short titles and notes match exact private originals, independently of full labels', () => {
  const labels = indexLabels([
    { field: 'mapTitle', original: 'Full', es: 'Breve', de: 'Kurz' },
    { field: 'mapHint', original: 'Cause', es: 'Pista' },
    { field: 'title', original: 'Full', es: 'Wrong', de: 'Lang' },
  ])
  assert.equal(labels('es').label('title', 'Full'), 'Full')
  assert.equal(labels('de').label('title', 'Full'), 'Lang')
  assert.equal(labels('de').mapText('mapTitle', 'Full'), 'Kurz')
  assert.equal(labels('en').mapText('mapTitle', 'Full'), undefined)
  assert.equal(labels('es').mapText('mapHint', 'Cause'), 'Pista')
  assert.equal(labels('es').mapText('mapTitle', 'Full 2'), undefined)
  assert.match(labels('es').terms('title', 'Full'), /Breve/)
})
