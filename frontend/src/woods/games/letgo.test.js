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

const { LET_GO, GROUND, POD, SEEDS, HARD, markerFor, meadowFor } = await import('./letgo.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAY = '2026-12-16'

function game() {
  const ended = []
  const g = LET_GO.create({ sound: quiet, finish: (r) => ended.push(r), day: DAY, rng: () => 0.99 })
  const s = () => g.debug
  return { g, s, ended }
}
/** A quiet sky: nothing in the way, no warm or cool air. */
function calm(s) {
  Object.assign(s().field, { thermals: [], downdrafts: [], rain: [], webs: [], crows: [], swallows: [], thistles: [] })
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
const letGo = (g) => g.update(DT, { ...blank(), pressed: true, taps: new Set(['button']) })

test("the meadow is the same for everyone tonight, and each seed's stone is further out", () => {
  assert.deepEqual(JSON.stringify(meadowFor(DAY, 3)), JSON.stringify(meadowFor(DAY, 3)))
  for (let n = 2; n <= 8; n += 1) assert.ok(markerFor(n) > markerFor(n - 1))
})

test('there is always bare ground just past the stone', () => {
  for (const day of [DAY, '2026-12-17', '2026-12-18']) {
    for (let n = 1; n <= 8; n += 1) {
      const m = meadowFor(day, n)
      assert.ok(m.bare.some((b) => b.from >= m.stone && b.from <= m.stone + 12 && b.to - b.from >= 24), `${day} seed ${n}`)
    }
  }
})

test('further out, the warm air thins and the sky gets busier', () => {
  const near = (list, a, b) => list.filter((t) => t.x >= a && t.x < b)
  const lift = (list) => list.reduce((sum, t) => sum + t.lift, 0)
  let warmNear = 0
  let warmFar = 0
  let busyNear = 0
  let busyFar = 0
  for (const day of [DAY, '2026-12-17', '2026-12-18', '2026-12-19']) {
    for (let n = 3; n <= 6; n += 1) {
      const m = meadowFor(day, n)
      warmNear += lift(near(m.thermals, 0, 250))
      warmFar += lift(near(m.thermals, m.long - 250, m.long))
      const things = (a, b) => ['webs', 'crows', 'swallows', 'downdrafts', 'thistles', 'rain'].reduce((sum, k) => sum + near(m[k], a, b).length, 0)
      busyNear += things(0, 250)
      busyFar += things(m.long - 250, m.long)
    }
  }
  assert.ok(warmNear > warmFar * 1.2, `warm air near ${warmNear.toFixed(0)}, far ${warmFar.toFixed(0)}`)
  assert.ok(busyFar > busyNear * 1.5, `things in the sky near ${busyNear}, far ${busyFar}`)
  const first = meadowFor(DAY, 1)
  assert.equal(near(first.swallows, 0, 250).length, 0, 'no swallows close to the pod on the first seed')
  assert.equal(first.rain.length, 0)
})

test('the seed comes down by itself now, and soon', () => {
  const { g, s } = game()
  calm(s)
  letGo(g)
  let t = 0
  while (s().phase === 'fly' && t < 30) {
    g.update(DT, blank())
    t += DT
  }
  assert.ok(t < 12, `${t.toFixed(1)} s in the air`)
})

test('↓ draws your silk in to drop; ↑ spreads it to float; ← → lean', () => {
  const runs = ['down', 'up', 'left', 'right'].map((key) => {
    const r = game()
    calm(r.s)
    letGo(r.g)
    run(r.g, 1.5, () => ({ ...blank(), [key]: true }))
    return r.s()
  })
  const [down, up, left, right] = runs
  assert.ok(down.vy > 25 && up.vy < 12)
  assert.ok(right.vx > left.vx + 12)
})

test('the mouse resting over the game no longer steers you', () => {
  const { g, s } = game()
  calm(s)
  letGo(g)
  run(g, 2, () => ({ ...blank(), left: true, pointer: { x: 150, y: 60, active: true } }))
  assert.ok(s().vx < 12, `leaning left: ${s().vx.toFixed(1)}`)
})

test('spread silk brakes a dive quickly, and a seed only falls so fast', () => {
  const { g, s } = game()
  calm(s)
  s().phase = 'fly'
  Object.assign(s(), { x: 100, y: 10, vx: 14, vy: 8 })
  s().field.downdrafts = [{ x: 150, w: 500, sink: 18 }] // and a downdraft to push it
  run(g, 1.4, () => ({ ...blank(), down: true }))
  assert.equal(s().phase, 'fly')
  assert.ok(s().vy <= 42 && s().vy > 35)
  s().field.downdrafts = []
  run(g, 0.4, () => ({ ...blank(), up: true }))
  assert.ok(s().vy < HARD)
})

/** Put the seed in the air at (x, y), drifting, and fly it with `plan`. */
function flyFrom({ g, s }, x, y, plan) {
  s().phase = 'fly'
  Object.assign(s(), { x, y, vx: 14, vy: 8 })
  for (let i = 0; i < 60 * 20 && s().phase === 'fly'; i += 1) g.update(DT, { ...blank(), ...plan(s()) })
}

test('a planned descent onto the bare ground past the stone: the next seed’s stone is further out', () => {
  const run_ = game()
  const { s } = run_
  calm(run_.s)
  const f = s().field
  const patch = f.bare.find((b) => b.from >= f.stone)
  // glide in, lean back, and drop when the drop would land on the patch; ease off before the ground
  flyFrom(run_, f.stone - 30, 50, (st) => {
    const fall = (GROUND - st.y) / 30
    const dropNow = st.x + Math.max(4, st.vx * 0.5) * fall >= patch.from + 4
    if (st.y > GROUND - 26) return { up: true, left: true }
    return dropNow ? { down: true, left: true } : { up: true }
  })
  assert.match(s().said, /past the stone/)
  assert.equal(s().seeds, SEEDS)
  run_.g.update(DT, blank())
  run(run_.g, 3)
  assert.equal(s().n, 2)
  assert.ok(s().field.marker > markerFor(1))
  assert.equal(s().phase, 'pod')
})

test('short of the stone, in the grass, or too hard: that seed is gone; three and the pod is empty', () => {
  const run_ = game()
  const { s, ended } = run_
  calm(run_.s)
  const f = s().field
  const patch = f.bare.find((b) => b.to < f.stone - 10)
  // short of the stone, softly on bare ground
  flyFrom(run_, (patch.from + patch.to) / 2, GROUND - 4, () => ({ up: true, left: true }))
  assert.match(s().said, /short of the stone/)
  assert.equal(s().seeds, SEEDS - 1)
  run(run_.g, 3)
  calm(run_.s)
  // too hard: a dive all the way down
  flyFrom(run_, f.stone + 12, 30, () => ({ down: true }))
  assert.match(s().said, /too hard/)
  run(run_.g, 3)
  calm(run_.s)
  // in the grass
  const grass = (() => {
    for (let x = f.stone + 60; ; x += 1) if (!f.bare.some((b) => x >= b.from - 6 && x <= b.to + 6)) return x
  })()
  flyFrom(run_, grass, GROUND - 3, () => ({ up: true, left: true }))
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /tall grass\. The pod is empty/)
})

test('webs, crows, swallows and thistles knock you down; downdrafts and rain pull you down', () => {
  for (const [what, field, match] of [
    ['web', { webs: [{ x: 120, y: 54, r: 6 }] }, /web/],
    ['thistle', { thistles: [{ x: 120, h: 30 }] }, /thistle/],
  ]) {
    const run_ = game()
    calm(run_.s)
    Object.assign(run_.s().field, field)
    flyFrom(run_, what === 'web' ? 112 : 100, what === 'web' ? 50 : GROUND - 26, () => ({ up: true }))
    assert.match(run_.s().said, match, what)
  }
  const crow = game()
  calm(crow.s)
  crow.s().field.crows = [{ x: 100, y: 30, phase: 0 }]
  crow.s().t = 0
  flyFrom(crow, 100, 30, () => ({ up: true }))
  assert.match(crow.s().said, /crow/)
  const dry = game()
  const wet = game()
  for (const r of [dry, wet]) calm(r.s)
  wet.s().field.rain = [{ x: 0, w: 1000, sink: 10 }]
  wet.s().field.downdrafts = [{ x: 150, w: 500, sink: 14 }]
  for (const r of [dry, wet]) {
    r.s().phase = 'fly'
    Object.assign(r.s(), { x: 100, y: 30, vx: 14, vy: 8 })
    run(r.g, 1)
  }
  assert.ok(wet.s().y > dry.s().y + 10, `${wet.s().y.toFixed(0)} against ${dry.s().y.toFixed(0)}`)
})

test('Space lets go from the pod', () => {
  const { g, s } = game()
  assert.equal(s().phase, 'pod')
  letGo(g)
  assert.equal(s().phase, 'fly')
  assert.ok(s().vy < 0, 'a gust carries you up and away')
})
