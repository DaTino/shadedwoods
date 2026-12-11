import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMBER_VINE, ROUND_EVERY, roundEvents, vineSpeed } from './embervine.js'
import { bottomAt, drownedTrees, FISH, STILL_WATER } from './fishing.js'

globalThis.document ??= {
  createElement: () => ({ width: 1, height: 1, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4) })), set: (t, k, v) => ((t[k] = v), true) }) }),
}
const quiet = { play() {}, loop() {}, stopLoop() {}, chime() {} }
const input = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, taps: new Set(), pointer: null })

test('everyone in a round of the Ember Vine jumps the same vine', () => {
  assert.deepEqual(roundEvents('2026-12-11', 'clearing_20', 9000), roundEvents('2026-12-11', 'clearing_20', 9000))
  assert.notDeepEqual(roundEvents('2026-12-11', 'clearing_20', 9000), roundEvents('2026-12-11', 'clearing_20', 9001))
  // two players starting at different moments within the round see the vine in the same place
  const start = 9000 * ROUND_EVERY * 1000
  const angleAt = (joinedAt, at) => {
    let clock = joinedAt
    const g = EMBER_VINE.create({ sound: quiet, finish() {}, day: '2026-12-11', place: 'clearing_20', now: () => clock })
    while (clock < at) {
      clock = Math.min(at, clock + 1000 / 30)
      g.update(1 / 30, { ...input(), pressed: true, held: true }) // keep jumping, so you're still in
    }
    return g.debug.phi
  }
  const a = angleAt(start - ROUND_EVERY * 1000 + 500, start + 7000)
  const b = angleAt(start - 2000, start + 7000)
  assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)
})

test('the vine speeds up, and reverses smoothly through a stop', () => {
  assert.ok(Math.abs(vineSpeed(40, [])) > Math.abs(vineSpeed(1, [])))
  const ev = [{ at: 10, kind: 'reverse' }]
  assert.ok(vineSpeed(9.9, ev) > 0)
  assert.ok(Math.abs(vineSpeed(10.8, ev)) < 0.05, 'stopped at the turn')
  assert.ok(vineSpeed(12, ev) < 0, 'and round the other way')
})

test("Still Water: today's drowned trees are the same for everyone, and stand in the water", () => {
  assert.deepEqual(drownedTrees('2026-12-11'), drownedTrees('2026-12-11'))
  for (const t of drownedTrees('2026-12-11')) {
    for (const b of t.branches) assert.ok(b.y > 50 && b.y < bottomAt(t.x), 'branches under the water, above the bottom')
  }
})

test('the bullheads only bite at night', () => {
  const caughtBy = (dayLight) => {
    const seen = new Set()
    let r = 1
    const rng = () => ((r = (r * 16807) % 2147483647) / 2147483647)
    const g = STILL_WATER.create({ sound: quiet, finish() {}, day: '2026-12-11', dayLight, rng, storage: null })
    // cast deep, and watch what comes
    const s = g.debug
    for (let i = 0; i < 4000; i += 1) {
      const inp = input()
      if (s.phase === 'ready') inp.held = i % 60 < 40
      if (s.phase === 'waiting') {
        inp.down = true
        for (const f of s.fish) seen.add(f.kind.name)
        if (s.fish.some((f) => f.state === 'bite')) inp.pressed = true
      }
      if (s.phase === 'fight') inp.held = s.tension < 0.6
      g.update(1 / 30, inp)
      if (s.phase === 'over') g.restart()
    }
    return seen
  }
  assert.ok(!caughtBy(0.9).has('brown bullhead'), 'none by day')
  assert.ok(caughtBy(0.02).has('brown bullhead'), 'some by night')
  assert.ok(FISH.every((k) => k.len[0] < k.len[1]))
})
