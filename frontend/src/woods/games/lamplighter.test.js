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

const { LAMPLIGHTER, LOSE, lampAt, lampX, paceOf } = await import('./lamplighter.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60

function game(seed = 'avenue') {
  const ended = []
  const g = LAMPLIGHTER.create({ sound: quiet, finish: (r) => ended.push(r), rng: seeded(seed) })
  const s = () => g.debug
  // a quiet avenue: no mist, no walkers, no haunting, unless a test brings them
  Object.assign(s(), { nextMist: Infinity, nextWalker: Infinity, ghost: null })
  return { g, s, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
const walker = (x, dir = 1, v = 8) => ({ x, dir, v, fade: 0, state: 'walk', stopped: false, step: 0 })

test('the night: lamps burn down sooner, more walkers, less time in the dark, and gusts later on', () => {
  assert.ok(paceOf(150).burn > paceOf(0).burn)
  assert.ok(paceOf(100).walkers > paceOf(0).walkers)
  assert.ok(paceOf(150).fade < paceOf(0).fade)
  assert.equal(paceOf(10).gusts, false)
  assert.equal(paceOf(60).gusts, true)
})

test('each lamp lights its own stretch of the avenue; the ends are out in the mist', () => {
  assert.equal(lampAt(lampX(0)), 0)
  assert.equal(lampAt(lampX(3) + 10), 3)
  assert.equal(lampAt(lampX(6)), 6)
  assert.equal(lampAt(1), null)
  assert.equal(lampAt(159), null)
})

test('gliding through a lamp lights it, with no stopping or button', () => {
  const { g, s } = game()
  s().lamps[5].level = 0
  run(g, 1.2, () => ({ ...blank(), right: true }))
  assert.equal(s().lamps[5].level > 0.9, true)
  assert.ok(s().x > lampX(5))
})

test('a shade glides quickly, faster than the old walk, and drifts a little when you let go', () => {
  const { g, s } = game()
  s().x = 20
  run(g, 0.8, () => ({ ...blank(), right: true }))
  const at = s().x
  assert.ok(at - 20 > 55, `${(at - 20).toFixed(0)} px in 0.8 s`)
  run(g, 0.3)
  assert.ok(s().x > at + 3, 'it drifts on')
})

test('the mist drags at you', () => {
  const clear = game()
  const misty = game()
  clear.s().x = misty.s().x = 20
  misty.s().mists = [{ x: 60, vx: 0, w: 60, strength: 0.25 }]
  run(clear.g, 0.8, () => ({ ...blank(), right: true }))
  run(misty.g, 0.8, () => ({ ...blank(), right: true }))
  assert.ok(misty.s().x - 20 < (clear.s().x - 20) * 0.75)
})

test('a flit: a jump along that lights the lamps on the way and scatters the mist; then you are thin', () => {
  const { g, s } = game()
  s().x = lampX(1) + 2
  s().lamps[2].level = 0
  s().lamps[3].level = 0
  s().mists = [{ x: lampX(2) + 10, vx: 0, w: 20, strength: 0.2 }]
  g.update(DT, { ...blank(), pressed: true, taps: new Set(['button']) }) // facing right, to start with
  assert.ok(Math.abs(s().x - (lampX(1) + 2 + 46)) < 3)
  assert.ok(s().lamps[2].level > 0.9 && s().lamps[3].level > 0.9)
  assert.ok(s().mists[0].strength < 0.1)
  const after = s().x
  g.update(DT, { ...blank(), pressed: true, taps: new Set(['button']) })
  assert.ok(s().x - after < 5, 'no second flit straight away')
  run(g, 1.3)
  const later = s().x
  g.update(DT, { ...blank(), pressed: true, taps: new Set(['button']) })
  assert.ok(s().x - later > 30, 'but there is once it passes')
})

test('Space, with the mouse resting off to one side, flits the way you face, not toward the mouse', () => {
  const { g, s } = game()
  s().x = 100
  run(g, 0.1, () => ({ ...blank(), left: true }))
  const at = s().x
  g.update(DT, { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']), pointer: { x: 150, y: 60, active: true } })
  assert.ok(s().x < at - 30, 'it went left, the way the shade was facing')
  run(g, 1)
  assert.ok(s().x < at, 'and did not set off toward the mouse')
})

test('a walker waits at a dark lamp and fades; light it in time and it walks on', () => {
  const { g, s } = game()
  s().x = 150
  s().lamps.forEach((l) => (l.level = 1))
  s().lamps[2].level = 0
  s().walkers = [walker(lampX(1), 1, 10)]
  run(g, 2.5)
  const w = s().walkers[0]
  assert.equal(w.state, 'wait')
  assert.ok(w.x < lampX(2) - 8, 'it stopped short of the dark')
  assert.ok(w.fade > 0.2)
  s().lamps[2].level = 1
  run(g, 0.5)
  assert.equal(w.state, 'walk')
  assert.ok(w.x > lampX(2) - 8)
})

test('left in the dark, it is lost; three lost and the night is over', () => {
  const { g, s, ended } = game()
  s().x = 150
  for (let k = 0; k < LOSE; k += 1) {
    s().lamps.forEach((l) => (l.level = 1))
    s().lamps[1].level = 0
    s().walkers = [walker(lampX(0), 1, 10)]
    run(g, 5)
    s().lamps[1].level = 1
  }
  assert.equal(s().lost, LOSE)
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /lost in the mist/)
})

test('a walker that makes it to the far end goes on into the trees, and counts', () => {
  const { g, s } = game()
  s().walkers = [walker(150, 1, 20)]
  s().lamps.forEach((l) => (l.level = 1))
  run(g, 1.5)
  assert.equal(s().through, 1)
  assert.equal(s().score, 30, 'it never had to stop')
})

test('a gust snuffs two or three lamps together, after a moment’s warning', () => {
  const { g, s } = game()
  s().t = 60
  s().x = 112 // well away from the lamps it'll snuff (a shade resting at a lamp keeps it lit)
  s().lamps.forEach((l) => (l.level = 1))
  s().gust = { from: 2, to: 4, t: 0.7, blown: false }
  g.update(DT, blank())
  assert.ok(s().lamps[3].level > 0.9, 'not yet')
  run(g, 0.6)
  assert.deepEqual([2, 3, 4].map((k) => s().lamps[k].level), [0, 0, 0])
  assert.ok(s().lamps[1].level > 0.9 && s().lamps[5].level > 0.9)
})
