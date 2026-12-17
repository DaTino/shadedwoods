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

const { blockedHeights, gateAt, gateChance, gateGap, reedsAt, TWO_LIGHTS } = await import('./twolights.js')

const blockedBy = (dangers, y) => dangers.filter((o) => blockedHeights(o).some(([a, b]) => y >= a && y <= b)).length

test('a gate leaves one way through, for the light and its reflection both', () => {
  for (const flip of [false, true]) {
    const gate = gateAt(100, 24, 40, flip)
    assert.deepEqual(gate.map((o) => o.world), ['above', 'below'])
    for (const y of [25, 30, 39]) assert.equal(blockedBy(gate, y), 0, `height ${y} is the way through`)
    for (const y of [4, 15, 22, 42, 50, 57]) assert.equal(blockedBy(gate, y), 1, `height ${y} is blocked, in one world`)
  }
})

test('the reeds have a gap above and a gap below, and only their overlap lets both through', () => {
  for (const up of [false, true]) {
    const reeds = reedsAt(100, 30, 40, up)
    const worlds = (y) => reeds.filter((o) => blockedHeights(o).some(([a, b]) => y >= a && y <= b)).map((o) => o.world)
    for (const y of [31, 35, 39]) assert.deepEqual(worlds(y), [], `height ${y}: both through`)
    const half = up ? [24, 44] : [44, 24] // just past the band one way, only the light gets through; the other way, only the reflection
    assert.deepEqual(worlds(half[0]), ['below'])
    assert.deepEqual(worlds(half[1]), ['above'])
    for (const y of [8, 55]) assert.equal(worlds(y).length, 2, `height ${y}: blocked in both`)
  }
})

test('gates come once you are under way, and tighten', () => {
  assert.equal(gateChance(10), 0)
  assert.ok(gateChance(20) > 0 && gateChance(200) <= 0.45)
  assert.ok(gateGap(15) > gateGap(60) && gateGap(600) === 10)
})

function play(seconds, setup = () => {}) {
  const game = TWO_LIGHTS.create({ sound: { loop() {}, stopLoop() {}, chime() {} }, finish() {}, rng: makeRand(3) })
  game.update(1 / 60, { up: true, taps: new Set() })
  const s = game.debug
  setup(s)
  const seen = { dangers: [], lights: [] }
  for (let i = 0; i < seconds * 60; i += 1) {
    const before = new Set(s.dangers)
    const lightsBefore = new Set(s.lights)
    game.update(1 / 60, { taps: new Set() })
    s.lives = 3 // (nothing ends it, for this)
    seen.dangers.push(...s.dangers.filter((o) => !before.has(o)).map((o) => ({ ...o, at: s.t })))
    seen.lights.push(...s.lights.filter((l) => !lightsBefore.has(l)))
  }
  return { game, s, seen }
}

function makeRand(seed) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

test('lights come one at a time, some above the water and some below', () => {
  const { seen } = play(30)
  assert.ok(seen.lights.length > 10)
  const worlds = new Set(seen.lights.map((l) => l.world))
  assert.deepEqual([...worlds].sort(), ['above', 'below'])
  for (const l of seen.lights) assert.ok(l.world === 'above' ? l.y < 60 : l.y > 60, 'each in its own world')
})

test('dangers come one world at a time at first, then as gates, and now and then as reeds', () => {
  const { seen } = play(90)
  const early = seen.dangers.filter((o) => o.at < 15)
  assert.ok(early.length > 5 && early.every((o) => !o.bonus && o.kind !== 'reeds'), 'only single dangers early on')
  assert.ok(seen.dangers.some((o) => o.bonus === 'gate'), 'gates later')
  assert.ok(seen.dangers.some((o) => o.kind === 'reeds' && o.at >= 35), 'and reeds')
})

test('a light below the water is gathered by the reflection', () => {
  const game = TWO_LIGHTS.create({ sound: { loop() {}, stopLoop() {}, chime() {} }, finish() {}, rng: makeRand(5) })
  game.update(1 / 60, { up: true, taps: new Set() })
  const s = game.debug
  s.dangers = []
  s.nextDanger = 99
  s.nextLight = 99
  s.lights.push({ x: s.x + 2, y: 120 - s.y, world: 'below' })
  game.update(1 / 60, { taps: new Set() })
  assert.equal(s.caught, 1)
  assert.equal(s.lights.length, 0)
})
