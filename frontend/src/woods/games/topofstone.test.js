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

const { TOP_OF_THE_STONE, SLIPS, MOSS, LEAP, stoneFor, surface } = await import('./topofstone.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAYS = ['2026-12-10', '2026-12-12', '2026-12-14', '2026-12-16']
const NOON = () => new Date('2026-12-16T12:00:00').getTime()

function game(day = '2026-12-16', { now = NOON } = {}) {
  const ended = []
  const g = TOP_OF_THE_STONE.create({ sound: quiet, finish: (r) => ended.push(r), day, now, rng: seeded('climb', day) })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
const hold = (keys) => () => ({ ...blank(), ...Object.fromEntries(keys.map((k) => [k, true])) })

/**
 * A careful climber: up the stone's way, ledge to ledge, taking the moss along it, resting at each
 * ledge until it has its breath back. Pebbles and gusts are switched off: this is about whether the
 * rock itself can be climbed.
 */
function climbStone({ g, s }, seconds = 200) {
  const start = s().n
  const way = s().stone.way
  const targets = []
  for (let i = 0; i < way.length - 1; i += 1) {
    const a = way[i]
    const b = way[i + 1]
    const moss = s().stone.moss.filter((m) => m.y < a.y && m.y > b.y && Math.abs(m.x - (a.x + ((b.x - a.x) * (a.y - m.y)) / (a.y - b.y))) < 6)
    moss.sort((p, q) => q.y - p.y)
    targets.push(...moss.map((m) => ({ ...m, moss: true })), { x: b.x, y: b.y, ledge: i + 1 < way.length - 1 })
  }
  let k = 0
  for (let i = 0; i < seconds * 60; i += 1) {
    const st = s()
    st.stone.pebbles = false
    st.stone.gusts = false
    if (st.n !== start || st.over) return
    if (st.mode === 'stand' && st.stamina < 0.98) {
      g.update(DT, blank())
      continue
    }
    const body = { x: st.x, y: st.y - 5 }
    while (k < targets.length && Math.abs(targets[k].y - body.y) < 2 && Math.abs(targets[k].x - body.x) < 3) k += 1
    // (and a ledge counts once you're standing on it)
    if (k < targets.length && targets[k].ledge && st.mode === 'stand' && Math.abs(st.y - 5 - targets[k].y) < 1) k += 1
    const t = targets[Math.min(k, targets.length - 1)]
    const input = blank()
    if (t.x - body.x > 1.5) input.right = true
    if (t.x - body.x < -1.5) input.left = true
    if (t.y < body.y - 0.5 || st.mode === 'stand') input.up = true
    g.update(DT, input)
  }
}

test("today's stones are the same for everyone, and taller each time", () => {
  assert.deepEqual(JSON.stringify(stoneFor('2026-12-16', 3)), JSON.stringify(stoneFor('2026-12-16', 3)))
  for (let n = 2; n <= 8; n += 1) assert.ok(stoneFor('2026-12-16', n).tall >= stoneFor('2026-12-16', n - 1).tall)
})

test('the hazards come in as the stones get taller', () => {
  const day = '2026-12-16'
  assert.equal(stoneFor(day, 1).wet.length, 0)
  assert.ok([2, 3, 4, 5].some((n) => stoneFor(day, n).wet.length > 0))
  assert.equal(stoneFor(day, 2).pebbles, false)
  assert.equal(stoneFor(day, 3).pebbles, true)
  assert.equal(stoneFor(day, 3).gusts, false)
  assert.equal(stoneFor(day, 4).gusts, true)
  assert.ok(stoneFor(day, 6).smooth.length > stoneFor(day, 1).smooth.length)
})

test('the way up is never across smooth rock, and each stretch has moss enough', () => {
  for (const day of DAYS) {
    for (let n = 1; n <= 10; n += 1) {
      const stone = stoneFor(day, n)
      for (let i = 0; i < stone.way.length - 1; i += 1) {
        const a = stone.way[i]
        const b = stone.way[i + 1]
        for (let t = 0; t <= 1; t += 0.02) {
          const kind = surface(stone, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
          assert.ok(kind === 'rock' || kind === 'wet' || (kind === 'air' && t > 0.9), `${day} stone ${n}, stretch ${i}: ${kind}`)
        }
        const moss = stone.moss.filter((m) => m.y < a.y && m.y > b.y).length
        assert.ok(0.9 + moss * MOSS >= ((a.y - b.y) * 0.16 * 1.3) / 16, `${day} stone ${n}, stretch ${i}`)
      }
    }
  }
})

test('a careful climber can top every stone, ledge to ledge, without slipping', () => {
  for (const day of DAYS) {
    const climb = game(day)
    for (let n = 1; n <= 8; n += 1) {
      climbStone(climb)
      assert.equal(climb.s().slips, 0, `${day}: slipped on stone ${n}`)
      assert.equal(climb.s().tops, n, `${day}: stuck on stone ${n}`)
      run(climb.g, 3) // the view from the top, and on to the next
      assert.equal(climb.s().n, n + 1)
    }
  }
})

test('climbing drains your breath, quickest going up, and a ledge gives it back', () => {
  const { g, s } = game()
  run(g, 0.3, hold(['up']))
  assert.equal(s().mode, 'climb')
  const a = s().stamina
  run(g, 1, hold(['up']))
  const up = a - s().stamina
  run(g, 1)
  const still = a - up - s().stamina
  assert.ok(up > 0.12 && still > 0.02 && still < up)
  run(g, 3, hold(['down']))
  assert.equal(s().mode, 'stand')
  run(g, 2)
  assert.ok(s().stamina > 0.99)
})

test('out of breath, you slip back to the ledge; three slips and the climb is over', () => {
  const { g, s, ended } = game()
  for (let k = 1; k <= SLIPS; k += 1) {
    run(g, 0.5, hold(['up']))
    s().stamina = 0.002
    run(g, 0.2)
    assert.equal(s().slips, k)
    run(g, 1.2)
    if (k < SLIPS) assert.equal(s().mode, 'stand')
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /third time/)
})

test('moss gives a mouthful, once', () => {
  const { g, s } = game()
  run(g, 0.4, hold(['up']))
  const m = { x: Math.round(s().x), y: Math.round(s().y - 5 - 3) }
  s().stone.moss.push(m)
  s().stamina = 0.4
  run(g, 0.4, hold(['up']))
  assert.equal(m.eaten, true)
  assert.ok(s().stamina > 0.4 + MOSS - 0.1)
})

test('a leap costs a lot of breath, and carries you past smooth rock', () => {
  const { g, s } = game()
  run(g, 0.4, hold(['up']))
  // smooth rock just above you, and good rock beyond it
  const body = { x: s().x, y: s().y - 5 }
  s().stone.smooth.push({ x: body.x, y: body.y - 9, rx: 8, ry: 6 })
  s().stone.lichen = []
  s().stone.wet = []
  s().stone.moss = []
  run(g, 0.5, hold(['up']))
  assert.ok(Math.abs(s().y - 5 - body.y) < 4, 'the smooth rock stops you climbing')
  const before = s().stamina
  g.update(DT, { ...blank(), up: true, pressed: true, taps: new Set(['button']) })
  run(g, 0.3)
  assert.equal(s().mode, 'climb')
  assert.ok(s().y - 5 < body.y - 15, 'over it')
  assert.ok(before - s().stamina > LEAP.cost - 0.02)
})

test('lichen comes away if you hold it too long', () => {
  const { g, s } = game()
  run(g, 0.4, hold(['up']))
  s().stone.lichen.push({ x: s().x, y: s().y - 5, r: 7, held: 0, gone: false })
  run(g, 1.3)
  assert.equal(s().slips, 1)
  assert.equal(s().stone.lichen.at(-1).gone, true)
})

test('wet rock saps you twice as fast', () => {
  const dry = game()
  const wet = game()
  for (const c of [dry, wet]) run(c.g, 0.4, hold(['up']))
  wet.s().stone.wet.push({ x: wet.s().x - 10, w: 20, y0: 0, y1: 1000 })
  const a = [dry.s().stamina, wet.s().stamina]
  run(dry.g, 1)
  run(wet.g, 1)
  assert.ok(Math.abs((a[1] - wet.s().stamina) / (a[0] - dry.s().stamina) - 2) < 0.1)
})

test('a pebble that hits you knocks the breath out of you', () => {
  const { g, s } = game()
  run(g, 0.4, hold(['up']))
  s().stone.pebbles = true
  s().nextPebble = 99
  s().pebbles = [{ x: s().x, y: s().y - 12, warn: 0 }]
  const before = s().stamina
  run(g, 0.1)
  assert.ok(before - s().stamina > 0.25)
})

test('a gust leans on you, pushing you sideways', () => {
  const { g, s } = game()
  run(g, 0.4, hold(['up']))
  s().stone.gusts = true
  s().gust = { dir: 1, t: 1.5, blowing: true }
  const x = s().x
  run(g, 1)
  assert.ok(s().x > x + 3)
})

test('the stone is slicker after dark', () => {
  const day = game('2026-12-16')
  const night = game('2026-12-16', { now: () => new Date('2026-12-16T23:00:00').getTime() })
  for (const c of [day, night]) run(c.g, 0.4, hold(['up']))
  const a = [day.s().stamina, night.s().stamina]
  run(day.g, 1)
  run(night.g, 1)
  assert.ok(a[1] - night.s().stamina > (a[0] - day.s().stamina) * 1.1)
})

test('Space, with the mouse resting off to one side, leaps straight up, not toward the mouse', () => {
  const { g, s } = game()
  const x = s().x
  g.update(DT, { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']), pointer: { x: 150, y: 60, active: true } })
  run(g, 0.3)
  assert.ok(Math.abs(s().x - x) < 1)
  assert.ok(s().y < s().stone.tall - 20)
})
