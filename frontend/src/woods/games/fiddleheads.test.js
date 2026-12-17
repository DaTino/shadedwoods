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

const { FIDDLEHEADS, DAYS, dayOf, phasesOf, spotForArrows, spotsFor, spotXY } = await import('./fiddleheads.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60

function game(seed = 'ferns') {
  const ended = []
  const g = FIDDLEHEADS.create({ sound: quiet, finish: (r) => ended.push(r), rng: seeded(seed) })
  const s = () => g.debug
  // a still hollow: nothing comes up unless a test puts it there, and the haunting stays away
  s().next = Infinity
  s().hand = Infinity
  return { g, s, ended }
}
const still = (s) => {
  s().next = Infinity
  s().gustAt = Infinity
}
const open = (kind = 'ostrich', chain = 0, phases = [['open', 5]]) => ({ state: 'grow', kind, phases, k: 0, t: 0, chain })
const press = (g, ...keys) => g.update(DT, { ...blank(), pressed: true, taps: new Set(keys), ...Object.fromEntries(keys.map((k) => [k, true])) })
const wait = (g, seconds) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, blank())
}

test('the arrows point at the fronds like a compass', () => {
  assert.equal(spotForArrows({ up: true }), 0)
  assert.equal(spotForArrows({ up: true, right: true }), 1)
  assert.equal(spotForArrows({ right: true }), 2)
  assert.equal(spotForArrows({ down: true, right: true }), 3)
  assert.equal(spotForArrows({ down: true }), 4)
  assert.equal(spotForArrows({ down: true, left: true }), 5)
  assert.equal(spotForArrows({ left: true }), 6)
  assert.equal(spotForArrows({ up: true, left: true }), 7)
  assert.equal(spotForArrows({}), null)
  // and the spots really sit that way round
  assert.ok(spotXY(0).y < spotXY(4).y && spotXY(2).x > spotXY(6).x && spotXY(1).x > spotXY(0).x && spotXY(1).y < spotXY(2).y)
})

test('the hollow fills in over ten days: more spots, more kinds, quicker', () => {
  assert.deepEqual(spotsFor(1), [0, 2, 4, 6])
  assert.equal(spotsFor(3).length, 8)
  assert.equal(spotsFor(5).length, 9)
  assert.deepEqual(dayOf(1).kinds.map(([k]) => k), ['ostrich'])
  assert.deepEqual(dayOf(4).kinds.map(([k]) => k), ['ostrich', 'bracken', 'cinnamon', 'pale'])
  for (let n = 2; n <= DAYS; n += 1) {
    assert.ok(dayOf(n).need > dayOf(n - 1).need)
    assert.ok(dayOf(n).unfurl < dayOf(n - 1).unfurl && dayOf(n).open < dayOf(n - 1).open)
  }
})

test('each kind unfurls its own way, and only "open" can be caught', () => {
  const d = dayOf(4)
  const names = (kind) => phasesOf(kind, d, () => 0.5).map(([p]) => p)
  assert.deepEqual(names('ostrich'), ['curl', 'unfurl', 'open'])
  assert.deepEqual(names('cinnamon'), ['curl', 'unfurl', 'frond', 'stalk', 'open'])
  assert.deepEqual(names('pale'), ['curl', 'unfurl', 'fake', 'fold', 'reopen', 'open'])
  const time = (kind, p) => phasesOf(kind, d, () => 0.5).find(([n]) => n === p)[1]
  assert.ok(time('bracken', 'open') < time('ostrich', 'open'), 'bracken is open only briefly')
  assert.ok(time('bracken', 'unfurl') < time('ostrich', 'unfurl'), 'and unfurls quickly')
})

test('the pale one: touching its first opening is too early; the second counts', () => {
  const { g, s } = game()
  const phases = phasesOf('pale', dayOf(4), () => 0.5)
  s().spots[0] = { state: 'grow', kind: 'pale', phases, k: 2, t: 0.1, chain: 0 } // its first opening
  press(g, 'up')
  assert.equal(s().spots[0].state, 'back', 'it curls back up')
  assert.equal(s().caught, 0)
  s().spots[0] = { state: 'grow', kind: 'pale', phases, k: 5, t: 0.1, chain: 0 } // open again
  press(g, 'up')
  assert.equal(s().caught, 1)
})

test("the cinnamon fern: touch its spore stalk once it's up, not the frond", () => {
  const { g, s } = game()
  const phases = phasesOf('cinnamon', dayOf(3), () => 0.5)
  s().spots[2] = { state: 'grow', kind: 'cinnamon', phases, k: 2, t: 0.1, chain: 0 } // the frond open, no stalk yet
  press(g, 'right')
  assert.equal(s().spots[2].state, 'back')
  s().spots[2] = { state: 'grow', kind: 'cinnamon', phases, k: 4, t: 0.1, chain: 0 } // the stalk open
  press(g, 'right')
  assert.equal(s().caught, 1)
})

test('spores drift round the hollow to the next spot: an empty one sprouts, part of a chain', () => {
  const { g, s } = game()
  still(s)
  s().swirl = 1 // turning clockwise
  s().spots[0] = open()
  press(g, 'up')
  assert.equal(s().clouds.length, 1)
  assert.equal(s().clouds[0].target, 2, 'clockwise from the top spot, on day 1, is the right-hand one')
  wait(g, 1.3)
  assert.equal(s().spots[2].state, 'grow')
  assert.equal(s().spots[2].chain, 1)
})

test("and a frond still coming up where they settle opens sooner", () => {
  const { g, s } = game()
  still(s)
  s().swirl = 1
  s().spots[0] = open()
  s().spots[2] = { state: 'grow', kind: 'ostrich', phases: [['unfurl', 10], ['open', 1]], k: 0, t: 0, chain: 0 }
  press(g, 'up')
  wait(g, 1.25)
  assert.ok(s().spots[2].t > 5, `half its unfurling skipped (${s().spots[2].t.toFixed(1)} s in)`)
  assert.equal(s().spots[2].chain, 1)
})

test("the pale one's spores go the wrong way round", () => {
  const { g, s } = game()
  still(s)
  s().swirl = 1 // clockwise
  s().spots[0] = open('pale')
  press(g, 'up')
  assert.equal(s().clouds[0].target, 6, 'anticlockwise, to the left-hand one')
})

test('a frond in a chain scores more', () => {
  const a = game()
  const b = game()
  for (const run of [a, b]) still(run.s)
  a.s().spots[0] = open('ostrich', 0)
  b.s().spots[0] = open('ostrich', 2)
  press(a.g, 'up')
  press(b.g, 'up')
  assert.equal(b.s().score - a.s().score, 10)
})

test('opening the day’s fronds brings the next day, after a rest', () => {
  const { g, s } = game()
  still(s)
  s().opened = dayOf(1).need - 1
  s().spots[4] = open()
  press(g, 'down')
  assert.ok(s().rest > 0)
  assert.equal(s().day, 1)
  wait(g, 2.5)
  assert.equal(s().day, 2)
  assert.equal(s().opened, 0)
})

test('on days with corners, two arrows together point at the corner between them', () => {
  const { g, s } = game()
  for (let n = 1; n < 3; n += 1) {
    still(s)
    s().opened = s().d.need - 1
    s().spots[0] = open()
    press(g, 'up')
    wait(g, 2.5)
  }
  assert.equal(s().day, 3)
  still(s)
  s().spots[1] = open()
  g.update(DT, { ...blank(), pressed: true, up: true, taps: new Set(['up']) })
  g.update(DT, { ...blank(), up: true, right: true, taps: new Set(['right']) })
  wait(g, 0.1)
  assert.equal(s().spots[1].state, 'idle', 'the top-right frond was touched')
  assert.equal(s().caught, 3)
})

test('Space, with the mouse resting over a frond, touches only the middle one', () => {
  const { g, s } = game()
  still(s)
  s().spots[2] = open()
  const p = spotXY(2)
  g.update(DT, { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']), pointer: { x: p.x, y: p.y - 6, active: true } })
  assert.equal(s().caught, 0)
  assert.equal(s().spots[2].state, 'grow')
})

test('five withered fronds end the round', () => {
  const { g, s, ended } = game()
  still(s)
  for (let k = 0; k < 5; k += 1) {
    s().spots[0] = open('ostrich', 0, [['open', 0.01]])
    wait(g, 0.05)
    wait(g, 0.9)
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /by day 1/)
})

test('ten days, and the hollow is full', () => {
  const { g, s, ended } = game()
  for (let n = 1; n <= DAYS; n += 1) {
    still(s)
    s().opened = s().d.need - 1
    s().spots[0] = open()
    press(g, 'up')
    wait(g, 0.1) // a moment for a corner's second arrow
    if (n < DAYS) wait(g, 2.5)
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /full of ferns/)
  assert.ok(ended[0].score <= 30000)
})
