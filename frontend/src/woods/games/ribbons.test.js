import assert from 'node:assert/strict'
import { test } from 'node:test'

const fakeContext = () =>
  new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : key === 'createImageData' ? (w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }) : () => {}),
      set: (target, key, value) => ((target[key] = value), true),
    },
  )
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: fakeContext }) }

const { RIBBON_TOSS, treeFor, project, along, fromFlick, fromKeys, THROWS, TOP } = await import('./ribbons.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const DT = 1 / 60
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const tapKey = (k) => ({ ...blank(), taps: new Set([k]) })
const space = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })

function stand({ day = '2026-12-17', seed = 'r', traces = null } = {}) {
  const ended = []
  const g = RIBBON_TOSS.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded(seed), traces })
  g.debug.tied = g.debug.tied.filter(() => false) // (no old ribbons in the way, unless a test wants them)
  return { g, s: () => g.debug, ended }
}
const settle = (st) => {
  for (let i = 0; i < 60 * 5 && st.s().pebble; i += 1) st.g.update(DT, blank())
}

test('looking up into the tree: the trunk rises from below into the crown, the branches spread across the view', () => {
  const tree = treeFor('2026-12-17')
  assert.equal(tree.branches.length, 8)
  const base = project([0, 0.5, 4.2])
  const crown = project([0, TOP, 4.2])
  assert.ok(base === null || base.y > 120, 'the trunk’s foot is below you')
  assert.ok(crown && crown.y > 0 && crown.y < 60, 'its crown up in the view')
  for (const b of tree.branches) {
    const tip = project(along(b, 1))
    assert.ok(tip && tip.x > 0 && tip.x < 160 && tip.y > 0 && tip.y < 120, 'every branch tip in view')
  }
  assert.deepEqual(treeFor('2026-12-17'), treeFor('2026-12-17'), 'the same tree for everyone today')
})

test('a flick: fast and upward is a throw, a twitch isn’t; sideways sends it sideways', () => {
  assert.equal(fromFlick(0, -30), null)
  const straight = fromFlick(0, -400)
  const left = fromFlick(-200, -400)
  assert.ok(straight[1] > 5 && Math.abs(straight[0]) < 1e-9)
  assert.ok(left[0] < 0)
  assert.ok(fromFlick(0, -650)[1] > fromFlick(0, -300)[1], 'harder, higher')
})

test('every branch can be reached, by the keys’ aim and strength', () => {
  for (const day of ['2026-12-17', 'x']) {
    const reached = new Set()
    for (let a = -8; a <= 8; a += 1) {
      for (let k = 0; k <= 10; k += 1) {
        const st = stand({ day })
        st.s().aim = a / 8
        st.s().strength = k / 10
        st.g.update(DT, space())
        settle(st)
        for (const m of st.s().mine) reached.add(m.b)
      }
    }
    assert.equal(reached.size, 8, `${day}: reached ${[...reached]}`)
  }
})

test('a flick with the mouse (or a finger): press low, draw back, flick up, let go', () => {
  const st = stand()
  const at = (x, y, extra = {}) => ({ ...blank(), touching: true, pointer: { x, y, active: true }, ...extra })
  st.g.update(DT, at(80, 100, { pressed: true }))
  st.g.update(DT, at(80, 110)) // drawing it back
  st.g.update(DT, at(80, 112))
  for (let y = 108; y >= 60; y -= 8) st.g.update(DT, at(80, y)) // the flick
  st.g.update(DT, { ...blank(), pointer: { x: 80, y: 56, active: true } }) // and let go
  assert.equal(st.s().throws, 1)
  assert.ok(st.s().pebble, 'up it goes')
})

test('the keys: ← → aim, ↑ ↓ how hard, Space throws (nothing runs away on its own)', () => {
  const st = stand()
  st.g.update(DT, tapKey('right'))
  st.g.update(DT, tapKey('up'))
  const { aim, strength } = st.s()
  for (let i = 0; i < 60 * 5; i += 1) st.g.update(DT, blank())
  assert.deepEqual([st.s().aim, st.s().strength], [aim, strength], 'waiting changes nothing')
  st.g.update(DT, space())
  assert.equal(st.s().throws, 1)
})

test('caught high: a better wish; five throws, and your best is tied on the tree for tonight', () => {
  const left = []
  const traces = { list: async () => [], leave: async (g, p, data) => left.push(data) }
  const st = stand({ traces })
  const tries = [[0.5, 0.2], [-0.5, 0.5], [0.25, 0.8], [-0.25, 1], [0, 0.6]]
  for (const [aim, strength] of tries) {
    Object.assign(st.s(), { aim, strength })
    st.g.update(DT, space())
    settle(st)
  }
  st.g.update(DT, blank())
  assert.equal(st.ended.length, 1)
  assert.equal(st.s().throws, THROWS)
  const { score, keepsake } = st.ended[0]
  assert.equal(score, st.s().mine.reduce((a, m) => a + m.h, 0))
  if (st.s().mine.length) {
    assert.equal(left.length, 1)
    const best = st.s().mine.reduce((a, m) => (m.h > a.h ? m : a))
    assert.equal(left[0].b, best.b)
    assert.equal(keepsake.height, best.h)
  }
})

test('an old ribbon in the way knocks it back down', () => {
  // find a throw that catches, then hang an old ribbon right across its path
  let caught = null
  let aim = 0
  let strength = 0
  for (let n = 0; n < 17 * 11 && !caught; n += 1) {
    const st = stand()
    aim = (n % 17) / 8 - 1
    strength = Math.floor(n / 17) / 10
    Object.assign(st.s(), { aim, strength })
    st.g.update(DT, space())
    settle(st)
    caught = st.s().mine[0]
  }
  assert.ok(caught, 'some straight throw catches, with nothing in the way')
  const again = stand()
  again.s().tied.push({ b: caught.b, u: caught.u, c: 0, old: true })
  Object.assign(again.s(), { aim, strength })
  again.g.update(DT, space())
  let knocked = false
  for (let i = 0; i < 60 * 5 && again.s().pebble; i += 1) {
    again.g.update(DT, blank())
    knocked ||= again.s().pebble?.knocked
  }
  assert.ok(knocked, 'knocked back down by the old ribbon hanging there')
})

test('thrown at the trunk, it strikes it, and falls', () => {
  const st = stand()
  Object.assign(st.s(), { aim: 0, strength: 0.6 })
  st.g.update(DT, space())
  settle(st)
  assert.equal(st.s().mine.length, 0)
  assert.match(st.g.status().message, /trunk/)
})

test('rising fast, it flies on past the low boughs; it wraps round only where it tops out', () => {
  const st = stand()
  let caughtRising = false
  for (const [aim, strength] of [[-0.75, 1], [0.75, 1], [-0.5, 0.9], [0.5, 0.9]]) {
    Object.assign(st.s(), { aim, strength })
    st.g.update(DT, space())
    for (let i = 0; i < 60 * 5 && st.s().pebble; i += 1) {
      const vy = st.s().pebble.v[1]
      const before = st.s().mine.length
      st.g.update(DT, blank())
      if (st.s().mine.length > before && vy > 4) caughtRising = true
    }
  }
  assert.equal(caughtRising, false)
})

test('one old ribbon hangs against the wind', () => {
  const g = RIBBON_TOSS.create({ sound: quiet, finish() {}, day: 'x', rng: seeded('h') })
  assert.equal(g.debug.tied.filter((r) => r.against).length, 1)
})

test('the keepsake still draws', () => {
  RIBBON_TOSS.drawKeepsake(fakeContext(), { color: 2, height: 64 }, 72, 48)
})
