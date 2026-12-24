import test from 'node:test'
import assert from 'node:assert/strict'
import { openOrder, moveIdea } from '../src/priorityOrder.ts'

test('new proposals are unranked and completing a focus does not promote another idea to focus', () => {
  const items = [
    { studyId: 'a', focus: true, reason: 'In progress' },
    { studyId: 'b', focus: false, reason: 'Dependency' },
  ]
  const plan = [{ items: JSON.stringify(items) }]
  assert.deepEqual(openOrder(plan, new Set(['b', 'c'])), items.slice(1))
  assert.deepEqual(openOrder([], new Set(['x'])), [])
  assert.equal(openOrder([{ items: 'bad' }], new Set()), null)
})
test('explicit focus, swap, remove and cancel preserve other reasons and the original list', () => {
  const prev = [
    { studyId: 'a', reason: 'One', focus: true },
    { studyId: 'b', reason: 'Two', focus: false },
  ]
  let next = moveIdea(prev, 'c', 'add')
  assert.equal(moveIdea(next, 'b', 'up'), next)
  next = moveIdea(next, 'c', 'up')
  assert.deepEqual(
    next.map((i) => i.studyId),
    ['a', 'c', 'b'],
  )
  next = moveIdea(next, 'b', 'focus')
  assert.deepEqual(
    next.map((i) => i.studyId),
    ['b', 'a', 'c'],
  )
  assert.deepEqual(
    next.map((i) => i.focus),
    [true, false, false],
  )
  assert.equal(next[0].reason, 'Two')
  next = moveIdea(next, 'b', 'focus')
  assert.equal(
    next.some((i) => i.focus),
    false,
  )
  assert.equal(moveIdea(next, 'b', 'down')[1].studyId, 'b')
  assert.equal(moveIdea(next, 'b', 'remove')[0].studyId, 'a')
  assert.equal(prev[0].focus, true)
  assert.equal(prev.length, 2)
})
