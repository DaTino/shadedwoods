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

const { STATUES, LEVELS, SIGHTINGS, levelOf, bushesFor, turnFrom } = await import('./statues.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

function game(seed = 'statues-test') {
  const ended = []
  const g = STATUES.create({ sound: quiet, finish: (r) => ended.push(r), day: '2026-12-16', storage: memory(), rng: seeded(seed) })
  g.update(DT, { ...blank(), up: true }) // begin
  return { g, s: () => g.debug, ended }
}

const stoneFor = (level) => [{ x: 34, y: 44 }, { x: 126, y: 40 }, { x: 80, y: 22 }][(level - 1) % 3]

/** Walk straight onto the stone for this level (by moving the walker there). */
function layFlower({ g, s }) {
  const st = stoneFor(s().level)
  s().you = { x: st.x, y: st.y + 6 }
  g.update(DT, blank())
}

test('levels start with plenty of cover and honest turns, and end with little cover and tricks', () => {
  const first = levelOf(1)
  const last = levelOf(LEVELS)
  assert.equal(first.bushes, 10)
  assert.equal(last.bushes, 2)
  for (let n = 2; n <= LEVELS; n += 1) {
    assert.ok(levelOf(n).bushes <= levelOf(n - 1).bushes, `fewer bushes by level ${n}`)
    assert.ok(levelOf(n).turn > levelOf(n - 1).turn, `a quicker turn by level ${n}`)
  }
  for (const n of [1, 2, 3]) assert.deepEqual([levelOf(n).feint, levelOf(n).glance, levelOf(n).snap], [0, 0, 0], `no tricks at level ${n}`)
  assert.ok(levelOf(4).feint > 0)
  assert.ok(levelOf(6).glance > 0)
  assert.ok(levelOf(8).snap > 0)
})

test("each level's bushes are the same for everyone today, and as many as the level says", () => {
  for (let n = 1; n <= LEVELS; n += 1) {
    assert.deepEqual(bushesFor('2026-12-16', n), bushesFor('2026-12-16', n))
    assert.equal(bushesFor('2026-12-16', n).length, levelOf(n).bushes)
  }
  assert.notDeepEqual(bushesFor('2026-12-16', 1), bushesFor('2026-12-17', 1))
})

test('while turned away, its gaze points away from you; then you can watch it come round', () => {
  const { g, s } = game()
  const away = s().wisp
  const me = { x: 80 + Math.cos(away.a) * 50, y: 36 + Math.sin(away.a) * 27.5 }
  const toYou = Math.atan2(s().you.y - me.y, s().you.x - me.x)
  assert.ok(Math.abs(turnFrom(away.face, toYou)) > Math.PI / 2, 'facing away at the start')
  // stand still and time each turn, from the moment it starts round to the moment it looks
  let started = null
  const turns = []
  for (let i = 0; i < 60 * 40; i += 1) {
    const before = s().wisp.state
    g.update(DT, blank())
    const now = s().wisp.state
    if (now === 'turning' && before === 'away') started = s().t
    if (now === 'looking' && before !== 'looking' && started != null) turns.push(s().t - started)
  }
  assert.ok(turns.length >= 3, `it looked ${turns.length} times`)
  assert.ok(Math.min(...turns) > 1.2, `at level 1 every turn is slow enough to see coming (${Math.min(...turns).toFixed(2)} s)`)
})

test('laying a flower moves on to the next level: fewer bushes, and back to the start', () => {
  const run = game()
  const { s } = run
  assert.equal(s().level, 1)
  layFlower(run)
  assert.equal(s().level, 2)
  assert.equal(s().flowers.length, 1)
  assert.equal(s().bushes.length, levelOf(2).bushes)
  assert.deepEqual(s().you, { x: 80, y: 112 })
  assert.equal(s().score, 150, 'a flower, laid unseen')
})

test('laying all ten flowers ends the night', () => {
  const run = game()
  for (let n = 1; n <= LEVELS; n += 1) layFlower(run)
  assert.equal(run.ended.length, 1)
  assert.equal(run.ended[0].score, LEVELS * 150)
  assert.equal(run.ended[0].keepsake.flowers, LEVELS)
  assert.match(run.ended[0].message, /never saw you/)
})

test('moving in its light sends you back; seen three times, the night is over', () => {
  const run = game()
  const { g, s } = run
  layFlower(run)
  for (let k = 1; k <= SIGHTINGS; k += 1) {
    s().you = { x: 80, y: 90 }
    s().bushes = []
    const me = { x: 80 + Math.cos(s().wisp.a) * 50, y: 36 + Math.sin(s().wisp.a) * 27.5 }
    Object.assign(s().wisp, { state: 'looking', timer: 5, grace: 0, beam: Math.atan2(s().you.y - me.y, s().you.x - me.x) })
    g.update(DT, { ...blank(), left: true })
    assert.equal(s().sightings, k)
    if (k < SIGHTINGS) assert.deepEqual(s().you, { x: 80, y: 112 }, 'back to the start')
  }
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /seen you three times/)
  assert.equal(run.ended[0].keepsake.flowers, 1)
})

test('later on it fakes: it stops partway round, and sometimes turns back without looking', () => {
  let pauses = 0
  let turnedBack = 0
  for (const seed of ['fakes-1', 'fakes-2', 'fakes-3', 'fakes-4']) {
    const run = game(seed)
    for (let n = 1; n < LEVELS; n += 1) layFlower(run)
    assert.equal(run.s().level, LEVELS)
    for (let i = 0; i < 60 * 120; i += 1) {
      const before = run.s().wisp.state
      run.g.update(DT, blank())
      const now = run.s().wisp.state
      if (now === 'pause' && before !== 'pause') pauses += 1
      if (before === 'pause' && now === 'away') turnedBack += 1
    }
  }
  assert.ok(pauses >= 8, `it stopped partway round (${pauses} times)`)
  assert.ok(turnedBack > 0 && turnedBack < pauses, `and sometimes turned away again (${turnedBack} of ${pauses})`)
})

test('Space, with the mouse resting off to one side, does not move you', () => {
  const { g, s } = game()
  const at = { ...s().you }
  g.update(DT, { ...blank(), held: true, pressed: true, space: true, taps: new Set(['button']), pointer: { x: 150, y: 20, active: true } })
  assert.deepEqual(s().you, at)
})
