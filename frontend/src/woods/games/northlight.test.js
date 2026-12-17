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

const { BY_NORTHLIGHT, NIGHT, coupling, curtainX, colours, nightOf } = await import('./northlight.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAY = '2026-12-16'

function game({ aurora = false } = {}) {
  const ended = []
  const g = BY_NORTHLIGHT.create({ sound: quiet, finish: (r) => ended.push(r), day: DAY, aurora, rng: seeded('lights') })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
/** A careful hand on the dials: the night's colour, a thick wind, and the field leaned to keep the lights overhead. */
function careful(st) {
  const want = { red: 0.34, violet: 0.9, green: 0.55 }[st.night.colour] ?? 0.55
  st.dials.speed = Math.max(0, Math.min(1, st.dials.speed + (want - (st.w ? st.w.speed : st.dials.speed)) * 0.05))
  st.dials.thickness += (1 - st.dials.thickness) * 0.05
  const err = curtainX(st.activity + st.letgo, st.night.heath) - 80
  st.dials.field = Math.max(0, Math.min(1, st.dials.field + err * 0.001))
}

test('the wind takes hold of the earth only when its field leans south, and more when it is fast', () => {
  assert.equal(coupling({ speed: 1, thickness: 1, field: 0 }), 0)
  assert.ok(coupling({ speed: 0.5, thickness: 0.5, field: 1 }) > coupling({ speed: 0.5, thickness: 0.5, field: 0.6 }))
  assert.ok(coupling({ speed: 0.9, thickness: 0.5, field: 1 }) > coupling({ speed: 0.3, thickness: 0.5, field: 1 }))
  assert.ok(coupling({ speed: 0.5, thickness: 1, field: 1 }) > coupling({ speed: 0.5, thickness: 0, field: 1 }))
})

test('too little and the lights sit in the north; too much and they slide past to the south', () => {
  const heath = nightOf(1).heath
  assert.ok(curtainX(heath - 1.5, heath) > 100)
  assert.equal(curtainX(heath, heath), 80)
  assert.ok(curtainX(heath + 1.5, heath) < 60)
})

test('a slow wind lights the air red, high up; a fast one reaches down to violet', () => {
  assert.ok(colours(0.2).red > 0.6 && colours(0.2).violet === 0)
  assert.ok(colours(0.55).green > 0.9)
  assert.ok(colours(0.95).violet > 0.6 && colours(0.95).red < 0.3)
})

test('each night asks more: longer overhead, a narrower patch of sky, a restless sun', () => {
  for (let n = 2; n <= 12; n += 1) {
    assert.ok(nightOf(n).goal >= nightOf(n - 1).goal)
    assert.ok(nightOf(n).band <= nightOf(n - 1).band)
    assert.ok(nightOf(n).wander >= nightOf(n - 1).wander)
  }
  assert.deepEqual([1, 2, 3, 4, 6].map((n) => [nightOf(n).burst, nightOf(n).flips, nightOf(n).clouds, nightOf(n).letgo]), [
    [false, false, false, false],
    [true, false, false, false],
    [true, true, false, false],
    [true, true, true, false],
    [true, true, true, true],
  ])
  assert.equal(nightOf(4).colour, null)
  assert.ok(['red', 'violet', 'green'].includes(nightOf(5).colour))
})

test('↑ ↓ choose a dial and ← → turn it; or drag one', () => {
  const { g, s } = game()
  g.update(DT, { ...blank(), taps: new Set(['down']) })
  const key = ['speed', 'thickness', 'field'][s().pick]
  const before = s().dials[key]
  run(g, 0.5, () => ({ ...blank(), right: true }))
  assert.ok(s().dials[key] > before + 0.2)
  g.update(DT, { ...blank(), pressed: true, touching: true, pointer: { x: 48 + 78 * 0.9, y: 95, active: true } })
  assert.equal(s().pick, 0)
  assert.ok(Math.abs(s().dials.speed - 0.9) < 0.02)
})

test('do nothing, and dawn comes before the lights do', () => {
  const { g, s, ended } = game()
  run(g, NIGHT + 1)
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /Dawn came before the lights/)
  assert.ok(s().held < 1)
})

test('hold the lights overhead long enough and the night is yours; the next is harder', () => {
  const { g, s } = game()
  for (let i = 0; i < (NIGHT + 2) * 60; i += 1) {
    careful(s())
    g.update(DT, blank())
  }
  assert.equal(s().nights, 1)
  assert.equal(s().n, 2)
  assert.equal(s().score, 100)
})

test('a burst from the sun pushes the lights south, unless you ease off', () => {
  const { g, s } = game()
  Object.assign(s().dials, { speed: 0.55, thickness: 0.8, field: 0.95 })
  run(g, 8)
  const before = curtainX(s().activity, s().night.heath)
  s().burst = { at: 0, warned: true, t: 0 }
  run(g, 3)
  assert.ok(curtainX(s().activity, s().night.heath) < before - 10)
})

test('when the sun’s field turns north, the lights fade back north', () => {
  const { g, s } = game()
  Object.assign(s().dials, { speed: 0.6, thickness: 0.8, field: 0.9 })
  run(g, 8)
  const before = s().activity
  s().flip = { next: 99, t: 5 }
  run(g, 4)
  assert.ok(s().activity < before * 0.7)
})

test('behind the clouds, the lights don’t count', () => {
  const clear = game()
  const cloudy = game()
  for (const c of [clear, cloudy]) {
    for (let i = 0; i < 12 * 60; i += 1) {
      careful(c.s())
      c.g.update(DT, blank())
    }
  }
  const a = clear.s().held
  cloudy.s().clouds = [{ x: 80, w: 200, v: 0 }]
  const b = cloudy.s().held
  for (const c of [clear, cloudy]) {
    for (let i = 0; i < 6 * 60; i += 1) {
      careful(c.s())
      c.g.update(DT, blank())
    }
  }
  assert.ok(clear.s().held - a > 3)
  assert.ok(cloudy.s().held - b < 0.1)
})

test('on a colour night, overhead in the wrong colour doesn’t count', () => {
  const { g, s } = game()
  s().night = { ...nightOf(5), colour: 'violet', burst: false, flips: false, clouds: false, letgo: false, wander: 0 }
  s().burst = null
  s().flip = null
  s().clouds = []
  // a slow wind: red, not violet, however well it's placed
  for (let i = 0; i < 15 * 60; i += 1) {
    s().dials.speed = 0.3
    s().dials.thickness = 1
    const err = curtainX(s().activity + s().letgo, s().night.heath) - 80
    s().dials.field = Math.max(0, Math.min(1, s().dials.field + err * 0.001))
    g.update(DT, blank())
  }
  assert.ok(s().held < 0.5, `held ${s().held.toFixed(1)}`)
})

test('the lights come a little more easily on nights the aurora is out over the woods', () => {
  const plain = game()
  const out = game({ aurora: true })
  for (const c of [plain, out]) {
    Object.assign(c.s().dials, { speed: 0.6, thickness: 1, field: 0.83 })
    c.s().night = { ...c.s().night, wander: 0 }
    run(c.g, 20)
  }
  assert.ok(out.s().held >= plain.s().held)
})

test('once, held just right, the curtains stoop low over the heath', () => {
  const { g, s } = game()
  s().haunt = true
  let stooped = false
  for (let i = 0; i < 30 * 60 && !stooped; i += 1) {
    careful(s())
    g.update(DT, blank())
    if (s().stoop > 0) stooped = true
  }
  assert.ok(stooped)
})

test('a careful hand keeps the lights coming, night after night', () => {
  const { g, s, ended } = game()
  for (let i = 0; i < 60 * 60 * 8 && !ended.length; i += 1) {
    careful(s())
    g.update(DT, blank())
  }
  assert.ok(s().nights >= 6, `${s().nights} nights`)
})
