import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLEARING_POOL, clearingsFor } from './rooms.js'

// The server picks the same nine (backend tests/test_clearing_pool.py): both sides must agree exactly.
const SAME_AS_THE_SERVER = {
  '2026-12-10-a1b2c3': ['clearing_19', 'clearing_1', 'clearing_3', 'clearing_6', 'clearing_13', 'clearing_12', 'clearing_9', 'clearing_11', 'clearing_17'],
  demo: ['clearing_22', 'clearing_15', 'clearing_9', 'clearing_16', 'clearing_8', 'clearing_6', 'clearing_2', 'clearing_18', 'clearing_20'],
  '2027-01-01-ffffff': ['clearing_4', 'clearing_10', 'clearing_19', 'clearing_22', 'clearing_12', 'clearing_13', 'clearing_9', 'clearing_11', 'clearing_5'],
}

test('the client picks the same nine as the server', () => {
  for (const [seed, ids] of Object.entries(SAME_AS_THE_SERVER)) assert.deepEqual(clearingsFor(seed).map((r) => r.id), ids)
})

test('each day is nine different clearings from the pool of twenty-two', () => {
  assert.equal(CLEARING_POOL.length, 22)
  assert.equal(new Set(CLEARING_POOL.map((r) => r.id)).size, 22)
  for (let day = 1; day <= 28; day += 1) {
    const ids = clearingsFor(`2027-02-${String(day).padStart(2, '0')}`).map((r) => r.id)
    assert.equal(new Set(ids).size, 9)
  }
})
