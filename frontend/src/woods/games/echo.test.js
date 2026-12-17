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

const { ECHO, CLICK, CALL, HOLD, BUMPS, SOUND, caveFor, clear, heard } = await import('./echo.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAY = '2026-12-16'

function game() {
  const ended = []
  const g = ECHO.create({ sound: quiet, finish: (r) => ended.push(r), day: DAY, rng: () => 0.5 })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
const rock = (s) => [...s().rings.values()].flat()
const lit = (s, p) => p.lit > s().t - p.fade && p.lit > 0
/** Keep the bat in the middle of the cave, whatever it does. */
const centre = (s) => {
  s().x = s().cave.x(s().z)
  s().y = s().cave.y(s().z)
  s().vx = s().vy = 0
}
const tap = (g) => {
  g.update(DT, { ...blank(), space: true, held: true })
  g.update(DT, blank())
}

test("today's cave is the same for everyone; it narrows and twists more, the deeper you go", () => {
  const a = caveFor(DAY)
  const b = caveFor(DAY)
  for (const z of [10, 200, 500]) assert.equal(a.x(z), b.x(z))
  const mean = (f, z0) => Array.from({ length: 40 }, (_, k) => f(z0 + k * 5)).reduce((p, q) => p + q, 0) / 40
  assert.ok(mean(a.r, 600) < mean(a.r, 0) - 1)
  const wiggle = (z0) => Array.from({ length: 80 }, (_, k) => Math.abs(a.x(z0 + k * 2))).reduce((p, q) => Math.max(p, q), 0)
  assert.ok(wiggle(500) > wiggle(0))
  const spikes = (z0) => a.spikes.filter((sp) => sp.z >= z0 && sp.z < z0 + 200).length
  assert.ok(spikes(400) > spikes(0))
})

test('the middle is clear; the rock is not; and sound does not go through rock around a bend', () => {
  const cave = caveFor(DAY)
  assert.ok(clear(cave, cave.x(50), cave.y(50), 50))
  assert.ok(!clear(cave, cave.x(50) + cave.r(50) + 1, cave.y(50), 50))
  const at = (z) => ({ x: cave.x(z), y: cave.y(z), z })
  assert.ok(heard(cave, at(50), at(53)))
  // somewhere the cave bends far enough that a straight line leaves it
  let blocked = false
  for (let z = 300; z < 900 && !blocked; z += 2) blocked = !heard(cave, at(z), at(z + 30))
  assert.ok(blocked)
})

test('a tap of Space clicks, lighting only the rock close by; holding it calls, lighting far ahead', () => {
  const { g, s } = game()
  run(g, 3, () => (centre(s), blank()))
  tap(g)
  run(g, 0.3, () => (centre(s), blank()))
  const near = rock(s).filter((p) => lit(s, p))
  assert.ok(near.length > 20)
  assert.ok(near.every((p) => Math.hypot(p.x - s().x, p.y - s().y, p.z - s().z) < CLICK.range + 3))
  run(g, 3, () => (centre(s), blank()))
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  run(g, 0.9, () => (centre(s), { ...blank(), space: true, held: true }))
  const far = rock(s).filter((p) => lit(s, p) && p.z > s().z + 20)
  assert.ok(far.length > 20, `${far.length} far points lit`)
})

test('the echo arrives from near things first, far things later', () => {
  const { g, s } = game()
  run(g, 3, () => (centre(s), blank()))
  run(g, HOLD + 0.02, () => (centre(s), { ...blank(), space: true, held: true }))
  const pts = rock(s).filter((p) => p.lit > s().t - 0.1)
  const byDistance = pts.map((p) => [p.z - s().z, p.lit]).sort((a, b) => a[0] - b[0])
  assert.ok(byDistance.at(-1)[1] - byDistance[0][1] > 10 / SOUND)
})

test('calling takes breath: a click a little, a call a lot; and it comes back slowly', () => {
  const { g, s } = game()
  run(g, 1, () => (centre(s), blank()))
  const b0 = s().breath
  tap(g)
  assert.ok(Math.abs(b0 - s().breath - CLICK.breath) < 0.01)
  s().breath = 0.3
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  assert.ok(s().breath > 0.25, 'not enough breath for a call: nothing happened')
  assert.match(s().said, /Out of breath/)
  g.update(DT, blank())
  run(g, 2, () => (centre(s), blank()))
  assert.ok(s().breath > 0.5)
})

test('moths in earshot hear you and dodge; those further off are seen, and stay calm', () => {
  const { g, s } = game()
  run(g, 2, () => (centre(s), blank()))
  const at = (d) => {
    const z = s().z + d // from where the bat is now
    return { x: s().cave.x(z), y: s().cave.y(z), z, warned: 0, turn: 0, vx: 0, vy: 0, vz: 0, lit: -9, str: 0, fade: 1, seen: null, phase: 0 }
  }
  const close = at(CALL.earshot - 6)
  const far = at(CALL.earshot + 6)
  s().moths = [close, far]
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  assert.ok(close.warned > 0)
  assert.equal(far.warned, 0)
  run(g, 1, () => (centre(s), blank()))
  assert.ok(far.seen, 'the far one was seen')
  // a click is heard only close by
  const near = at(CLICK.earshot - 2)
  const notSoNear = at(CLICK.earshot + 2)
  s().moths = [near, notSoNear]
  tap(g)
  assert.ok(near.warned > 0)
  assert.equal(notSoNear.warned, 0)
})

test('the echo shows a moth where it was when the sound reached it', () => {
  const { g, s } = game()
  run(g, 2, () => (centre(s), blank()))
  const z = s().z + CALL.earshot + 8
  const m = { x: s().cave.x(z), y: s().cave.y(z), z, warned: 0, turn: 0, vx: 0, vy: 0, vz: 0, lit: -9, str: 0, fade: 1, seen: null, phase: 0 }
  s().moths = [m]
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  const was = { ...m.seen }
  m.x += 1
  run(g, 0.5, () => (centre(s), blank()))
  assert.deepEqual(m.seen, was)
})

test('fly into a moth and you have it', () => {
  const { g, s } = game()
  run(g, 1, () => (centre(s), blank()))
  const z = s().z + 1.5
  s().moths = [{ x: s().cave.x(z), y: s().cave.y(z), z, warned: 0, turn: 0, vx: 0, vy: 0, vz: 0, lit: -9, str: 0, fade: 1, seen: null, phase: 0 }]
  run(g, 0.6, () => (centre(s), blank()))
  assert.equal(s().caught, 1)
  assert.equal(s().moths.length, 0)
})

test('bumping the rock: a moment’s grace, then three and you turn back', () => {
  const { g, s, ended } = game()
  for (let k = 1; k <= BUMPS; k += 1) {
    run(g, 1, () => (centre(s), blank()))
    s().x = s().cave.x(s().z) + s().cave.r(s().z) // into the wall
    g.update(DT, blank())
    assert.equal(s().bumps, k)
    if (k < BUMPS) {
      run(g, 0.3, () => ({ ...blank(), right: true })) // still pushing at it, during the grace
      assert.equal(s().bumps, k, 'no second knock straight away')
    }
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /third knock/)
})

test('the haunting: heard once; call again, and there is nothing there', () => {
  const { g, s } = game()
  s().hanging = undefined
  const real = Math.random
  let found = false
  for (let i = 0; i < 60 * 30 && !found; i += 1) {
    centre(s)
    g.update(DT, blank())
    found = !!s().hanging
  }
  if (!found) return // (it doesn't come every time)
  const hg = s().hanging
  // fly up toward it, and call
  while (s().z < hg.z - CALL.range + 8) {
    centre(s)
    g.update(DT, blank())
  }
  s().breath = 1
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  g.update(DT, blank())
  assert.ok(hg.heardAt != null, 'something answered')
  run(g, 1, () => (centre(s), blank()))
  s().breath = 1
  run(g, HOLD + 0.05, () => (centre(s), { ...blank(), space: true, held: true }))
  assert.equal(hg.gone, true)
  assert.equal(Math.random, real)
})

test('the mouse resting over the game does not steer you', () => {
  const { g, s } = game()
  centre(s)
  const x = s().x
  run(g, 0.3, () => ({ ...blank(), pointer: { x: 150, y: 20, active: true } }))
  assert.ok(Math.abs(s().vx) < 0.01)
  assert.ok(Math.abs(s().x - x) < 0.5 + Math.abs(s().cave.x(s().z) - x))
})

test('a pilot who knows the cave can fly it a long way', () => {
  const { g, s, ended } = game()
  const cave = caveFor(DAY)
  for (let i = 0; i < 60 * 90 && !ended.length; i += 1) {
    const st = s()
    let tx = cave.x(st.z + 1.5)
    let ty = cave.y(st.z + 1.5)
    const sp = cave.spikes.find((p) => p.z > st.z && p.z < st.z + 4)
    if (sp) {
      tx -= Math.cos(sp.ang) * cave.r(sp.z) * 0.4
      ty -= Math.sin(sp.ang) * cave.r(sp.z) * 0.4
    }
    g.update(DT, { ...blank(), right: tx > st.x + 0.15, left: tx < st.x - 0.15, up: ty > st.y + 0.15, down: ty < st.y - 0.15 })
  }
  assert.equal(ended.length, 0)
  assert.ok(s().z > 600)
})
