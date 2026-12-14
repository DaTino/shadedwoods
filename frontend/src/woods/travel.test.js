import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateWoods } from './map/generator.js'
import { RUN_SPEED } from './controller.js'
import { chooseHill } from './terrain.js'
import { createShore, landingAt, SHORE_REACH } from './shore.js'
import { createTravelSync, DEPART_MARGIN, minTravelFromShore, minTravelSeconds, minWalk, TRAVEL_SLACK } from './travel.js'

describe('the walking-time floor', () => {
  it('is never longer than the real walk, whatever the woods', () => {
    for (let i = 0; i < 30; i += 1) {
      const { clearings } = generateWoods(`floor-${i}`)
      for (const a of clearings) {
        for (const b of clearings) {
          if (a === b) continue
          const edgeToEdge = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r - DEPART_MARGIN
          assert.ok(edgeToEdge >= minWalk(a, b) - 1e-9, `${a.id}→${b.id} in floor-${i}`)
        }
      }
    }
  })

  it('matches the server (backend/app/services/woods_service.py)', () => {
    // tests/api/test_woods.py asserts the same numbers
    assert.equal(minTravelSeconds({ col: 0, row: 0 }, { col: 0, row: 0 }), 0)
    assert.ok(Math.abs(minTravelSeconds({ col: 0, row: 0 }, { col: 1, row: 0 }) - 7.8625) < 1e-9)
    assert.ok(Math.abs(minTravelSeconds({ col: 0, row: 0 }, { col: 2, row: 2 }) - 30.1891) < 1e-3)
  })
})

describe('the walking-time floor from a boat', () => {
  it('matches the server (woods_service.min_travel_from_shore)', () => {
    const close = (a, b) => Math.abs(a - b) < 1e-6
    assert.ok(close(minTravelFromShore(0, { col: 0, row: 1 }, undefined, SHORE_REACH), 26.605))
    assert.ok(close(minTravelFromShore(0, { col: 2, row: 1 }), 1.105))
    assert.ok(close(minTravelFromShore(Math.PI / 4, { col: 2, row: 2 }), 3.252697320904495))
    assert.ok(close(minTravelFromShore(2, { col: 1, row: 0 }), 27.57895255220306))
  })

  it('is never longer than really walking up from the boat', () => {
    for (let i = 0; i < 12; i += 1) {
      const woods = generateWoods(`landing-${i}`)
      const shore = createShore(woods, { hill: chooseHill(woods) })
      for (let k = 0; k < 24; k += 1) {
        const bearing = (k / 24) * Math.PI * 2
        const boat = landingAt(shore, woods.stream, bearing)
        for (const c of woods.clearings) {
          const walk = Math.max(0, Math.hypot(c.x - boat.stand.x, c.z - boat.stand.z) - c.r)
          const fastest = (walk / RUN_SPEED) * TRAVEL_SLACK
          assert.ok(minTravelFromShore(bearing, c) <= fastest + 0.25, `landing-${i}: ${c.id} from bearing ${k}`)
        }
      }
    }
  })
})

describe('keeping the server in step', () => {
  function harness() {
    const sent = []
    let t = 0
    let online = true
    const sync = createTravelSync(
      {
        depart: () => online && sent.push('depart') > 0,
        arrive: (room) => online && sent.push(`arrive ${room}`) > 0,
      },
      { now: () => t, retryMs: 4000 },
    )
    return {
      sync,
      sent,
      advance: (ms) => (t += ms),
      offline: (v) => (online = !v),
    }
  }

  it('waits until the server has said where you are', () => {
    const { sync, sent } = harness()
    assert.equal(sync.step('clearing_2', { known: false, room: null }), null)
    assert.deepEqual(sent, [])
  })

  it('departs when you walk out, then arrives where you walk in', () => {
    const { sync, sent } = harness()
    assert.equal(sync.step(null, { known: true, room: 'clearing_1' }), 'depart')
    assert.equal(sync.step(null, { known: true, room: 'clearing_1' }), null) // one at a time
    assert.equal(sync.step(null, { known: true, room: null }), null) // settled; nothing to do
    assert.equal(sync.step('clearing_2', { known: true, room: null }), 'arrive')
    assert.equal(sync.step('clearing_2', { known: true, room: 'clearing_2' }), null)
    assert.deepEqual(sent, ['depart', 'arrive clearing_2'])
  })

  it('backs off when an arrival is refused, then tries again', () => {
    const { sync, sent, advance } = harness()
    sync.step('clearing_9', { known: true, room: null })
    sync.refused({ code: 'too_soon', room_id: 'clearing_9', retry_after: 2 })
    advance(1000)
    assert.equal(sync.step('clearing_9', { known: true, room: null }), null)
    advance(1200)
    assert.equal(sync.step('clearing_9', { known: true, room: null }), 'arrive')
    assert.deepEqual(sent, ['arrive clearing_9', 'arrive clearing_9'])
  })

  it('asks again if an answer never comes, and not while offline', () => {
    const { sync, sent, advance, offline } = harness()
    sync.step(null, { known: true, room: 'clearing_4' })
    advance(4100)
    offline(true)
    assert.equal(sync.step(null, { known: true, room: 'clearing_4' }), null)
    offline(false)
    assert.equal(sync.step(null, { known: true, room: 'clearing_4' }), 'depart')
    assert.deepEqual(sent, ['depart', 'depart'])
  })

  it('leaves straight away if the server put you somewhere you are not (e.g. after a reconnect)', () => {
    const { sync, sent } = harness()
    assert.equal(sync.step('clearing_5', { known: true, room: 'clearing_1' }), 'depart')
    assert.deepEqual(sent, ['depart'])
  })
})
