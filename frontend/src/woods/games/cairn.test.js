import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stoneFor, topples } from './cairn.js'

const base = { x: 60, w: 44, h: 12 }

test('a stack of stones set square on each other stands', () => {
  const stack = [base, { x: 60, w: 20, h: 6 }, { x: 61, w: 16, h: 7 }, { x: 59, w: 18, h: 5 }]
  assert.equal(topples(stack), null)
})

test('a stone set too far over the edge goes over, toward the overhang', () => {
  const stack = [base, { x: 60, w: 20, h: 6 }, { x: 70, w: 16, h: 7 }]
  assert.deepEqual(topples(stack), { from: 2, side: 1 })
  assert.deepEqual(topples([base, { x: 60, w: 20, h: 6 }, { x: 50, w: 16, h: 7 }]), { from: 2, side: -1 })
})

test('a lean that builds up stone by stone brings down the whole top of the cairn', () => {
  // each stone a little further right: fine one at a time, too much together
  const stack = [base, { x: 63, w: 20, h: 6 }, { x: 68, w: 20, h: 6 }, { x: 73, w: 20, h: 6 }, { x: 78, w: 20, h: 6 }]
  const fall = topples(stack)
  assert.ok(fall, 'it goes over')
  assert.equal(fall.side, 1)
  assert.ok(fall.from <= 2, 'from low down, where the weight above has drifted furthest')
})

test("today's stones are the same for everyone", () => {
  assert.deepEqual(stoneFor('2026-12-09', 3), stoneFor('2026-12-09', 3))
  assert.notDeepEqual(stoneFor('2026-12-09', 3), stoneFor('2026-12-10', 3))
})
