import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { journalFor, markFound, recordRound } from './journal.js'

function memoryStorage() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) }
}

describe('the journal', () => {
  it("keeps today's best and the best ever, apart", () => {
    const store = memoryStorage()
    recordRound('moth', { day: '2026-12-08', score: 120 }, store)
    let r = recordRound('moth', { day: '2026-12-08', score: 90 }, store)
    assert.equal(r.newToday, false)
    assert.equal(r.newBest, false)
    r = recordRound('moth', { day: '2026-12-09', score: 40 }, store) // a new day: a new "today"
    assert.equal(r.newToday, true)
    assert.equal(r.best.score, 120)
    assert.equal(journalFor('moth', '2026-12-09', store).today.score, 40)
    assert.equal(journalFor('moth', '2026-12-10', store).today, null)
    r = recordRound('moth', { day: '2026-12-09', score: 150, keepsake: { seed: 3 } }, store)
    assert.ok(r.newBest && r.newToday)
    assert.deepEqual(journalFor('moth', '2026-12-09', store).best.keepsake, { seed: 3 })
    assert.equal(journalFor('moth', '2026-12-09', store).plays, 4)
  })

  it('starts empty, and shrugs off a broken page', () => {
    const store = memoryStorage()
    assert.deepEqual(journalFor('skipping', 'x', store), { found: false, plays: 0, today: null, best: null })
    store.setItem('shadedwoods.journal', '{not json')
    assert.equal(recordRound('skipping', { day: 'x', score: 3 }, store).plays, 1)
  })

  it('has a page for a game once you find it, and keeps it when you find it again', () => {
    const store = memoryStorage()
    markFound('moth', store)
    assert.deepEqual(journalFor('moth', 'x', store), { found: true, plays: 0, today: null, best: null })
    recordRound('moth', { day: 'x', score: 7 }, store)
    markFound('moth', store)
    assert.equal(journalFor('moth', 'x', store).best.score, 7)
    assert.equal(journalFor('wisps', 'x', store).found, false)
  })
})
