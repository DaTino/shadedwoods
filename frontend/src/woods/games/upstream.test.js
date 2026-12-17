import assert from 'node:assert/strict'
import { test } from 'node:test'

// a stand-in canvas, as in games.test.js
const fakeContext = () =>
  new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : key === 'createImageData' ? (w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }) : () => {}),
      set: (target, key, value) => ((target[key] = value), true),
    },
  )
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: fakeContext }) }

const { UPSTREAM, AIM, STRENGTH, STILL, makeFalls, reachable, leapLands } = await import('./upstream.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAY = '2026-12-16'

function game() {
  const ended = []
  const g = UPSTREAM.create({ sound: quiet, finish: (r) => ended.push(r), day: DAY, rng: () => 0.99 })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
/** A leap that lands from one pool in the next (rocks and branches allowed for), found by search. */
function aimFor(from, to) {
  let best = null
  for (let a = -AIM; a <= AIM; a += 0.05) {
    for (let p = 0.3; p <= 1; p += 0.025) {
      if (leapLands({ x: from.x, h: from.h }, a, p, to, to.branch) !== 'land') continue
      // the steadiest one: well inside the pool
      const score = Math.abs(a) + p * 0.2
      if (!best || score < best.score) best = { a, p, score }
    }
  }
  return best
}
/** Leap from where you are, with exactly this aim and strength. */
function leap({ g, s }, a, p) {
  Object.assign(s(), { angle: a, power: p, holding: true })
  g.update(DT, blank())
  for (let i = 0; i < 180 && (s().leap || s().fall); i += 1) g.update(DT, blank())
}

test("today's falls are the same for everyone, and go on as far as you can leap", () => {
  const a = makeFalls(DAY)
  const b = makeFalls(DAY)
  assert.deepEqual(JSON.stringify(a.at(80)), JSON.stringify(b.at(80)))
  assert.equal(a.pools.length, 81)
  assert.notDeepEqual(JSON.stringify(makeFalls('2026-12-17').at(20)), JSON.stringify(a.at(20)))
})

test('every pool can be reached from the one below it, the rocks and branches allowing', () => {
  for (const day of [DAY, '2026-12-10', '2026-12-13']) {
    const falls = makeFalls(day)
    for (let k = 1; k <= 150; k += 1) assert.ok(reachable(falls.at(k - 1), falls.at(k)), `${day}: pool ${k}`)
  }
})

test('the higher you go, the more waits for you: branches, then eagles, then bears; still pools every tenth', () => {
  const falls = makeFalls(DAY)
  falls.at(150)
  const first = (what) => falls.pools.find((p) => p[what])?.k
  assert.ok(first('branch') >= 4)
  assert.ok(first('eagle') >= 12)
  assert.ok(first('bear') >= 22)
  for (let k = 0; k <= 150; k += STILL) assert.equal(falls.at(k).still, true)
  const later = falls.pools.slice(100).filter((p) => p.branch || p.eagle || p.bear).length
  const early = falls.pools.slice(1, 51).filter((p) => p.branch || p.eagle || p.bear).length
  assert.ok(later > early)
})

test('the arrows lean your aim; holding Space gathers strength', () => {
  const { g, s } = game()
  run(g, 0.5, () => ({ ...blank(), right: true }))
  assert.ok(s().angle > 0.6)
  run(g, 0.5, () => ({ ...blank(), held: true, space: true }))
  assert.ok(s().power > 0.4 && s().power < 0.5)
  assert.equal(s().leap, null, 'no leap until you let go')
  g.update(DT, blank())
  assert.ok(s().leap)
})

test('a good leap lands in the next pool up', () => {
  const run_ = game()
  const { s } = run_
  for (let k = 1; k <= 3; k += 1) {
    const aim = aimFor(s().falls.at(k - 1), s().falls.at(k))
    leap(run_, aim.a, aim.p)
    assert.equal(s().k, k)
  }
  assert.equal(s().best, 3)
})

test('too short, and the falls sweep you back down a ledge', () => {
  const run_ = game()
  const { s } = run_
  const aim = aimFor(s().falls.at(0), s().falls.at(1))
  leap(run_, aim.a, aim.p)
  assert.equal(s().k, 1)
  // a leap that comes down beside the pool, not in it (and not in the rocks)
  const here = s().falls.at(1)
  let miss = null
  for (let p = 0.3; p <= 0.8 && !miss; p += 0.05) {
    for (const a of [0.7, -0.7, 0.85, -0.85]) {
      const start = { x: here.x, h: here.h }
      if (leapLands(start, a, p, here, null) === 'short' && leapLands(start, a, p, s().falls.at(2), s().falls.at(2).branch) === 'short' && leapLands(start, a, p, s().falls.at(0), null) !== 'land') {
        miss = { a, p }
        break
      }
    }
  }
  assert.ok(miss, 'found a leap that misses')
  leap(run_, miss.a, miss.p)
  assert.equal(s().k, 0)
  assert.equal(s().strength, STRENGTH, 'no knock for falling short')
})

test('a branch, an eagle, a bear or the rocks knock you back; three knocks and the falls carry you away', () => {
  const run_ = game()
  const { g, s, ended } = run_
  // the rocks: straight into the bank
  leap(run_, -AIM, 1)
  assert.equal(s().strength, STRENGTH - 1)
  assert.equal(s().k, 0)
  // a branch right overhead
  const next = s().falls.at(1)
  next.branch = { side: -1, h: 12, reach: 100, from: 30 }
  leap(run_, 0, 0.8)
  assert.equal(s().strength, STRENGTH - 2)
  next.branch = null
  // an eagle, gliding just where you'll be
  next.eagle = { h: 15, speed: 0, phase: 0 }
  s().t = 0
  const eagle = { x: 80 + 35, h: 15 } // where it sits with no speed: at the far end of its glide
  s().falls.at(0).x = eagle.x
  leap(run_, 0, 0.7)
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /carried you away/)
})

test('a bear on the bank swipes at a fish leaping past', () => {
  const run_ = game()
  const { s } = run_
  const here = s().falls.at(0)
  const next = s().falls.at(1)
  next.bear = { side: -1, every: 1, phase: 0.8 } // swiping right away
  next.branch = null
  next.eagle = null
  here.x = 46 // close by the bank
  s().t = 0
  leap(run_, 0, 0.75)
  assert.equal(s().strength, STRENGTH - 1)
})

test('a still pool gives you a little strength back', () => {
  const run_ = game()
  const { s } = run_
  s().strength = 1
  s().k = STILL - 1
  s().best = STILL - 1
  const aim = aimFor(s().falls.at(STILL - 1), s().falls.at(STILL))
  leap(run_, aim.a, aim.p)
  assert.equal(s().k, STILL)
  assert.equal(s().strength, 2)
})

test('a careful climber gets a long way up', () => {
  const run_ = game()
  const { s } = run_
  for (let k = 1; k <= 40; k += 1) {
    const q = s().falls.at(k)
    // (a careful climber waits out eagles and bears; here they're simply away)
    q.eagle = null
    q.bear = null
    const aim = aimFor(s().falls.at(k - 1), q)
    leap(run_, aim.a, aim.p)
    assert.equal(s().k, k, `pool ${k}`)
  }
})

test('Space, with the mouse resting off to one side, does not move your aim', () => {
  const { g, s } = game()
  const a = s().angle
  run(g, 0.3, () => ({ ...blank(), held: true, space: true, pointer: { x: 150, y: 20, active: true } }))
  assert.equal(s().angle, a)
})
