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

const { WISHING_WELL, stretchFor, stretchOf, chargesAfter, L, R, KICK, HEARTS, CAP } = await import('./wishingwell.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const key = (k) => ({ ...blank(), [k]: true })
const space = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
const DT = 1 / 60

function play({ day = '2026-12-16', seed = 'r', traces = null } = {}) {
  const ended = []
  const g = WISHING_WELL.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded(seed), traces })
  return { g, s: () => g.debug, ended }
}
const step = (run, input = blank(), n = 1) => {
  for (let i = 0; i < n && !run.ended.length; i += 1) run.g.update(DT, input)
}

test('every row of ledges leaves a way down', () => {
  for (const day of ['2026-12-16', '2026-12-17', 'x']) {
    let top = 0
    for (let n = 0; n < 10; n += 1) {
      const st = stretchFor(day, n, top)
      const rows = new Map()
      for (const l of st.ledges) rows.set(l.y, (rows.get(l.y) || 0) + (l.x1 - l.x0))
      for (const [y, covered] of rows) assert.ok(R - L - covered >= 18, `${day} stretch ${n} at ${y}: ${covered} of ${R - L} covered`)
      top = st.end + 36
    }
  }
})

test('each stretch is longer, darker, with more living in it', () => {
  for (let n = 1; n < 14; n += 1) {
    const a = stretchOf(n - 1)
    const b = stretchOf(n)
    const living = (k) => k.spiders + k.bats + k.crayfish + k.hands
    assert.ok(b.length >= a.length && b.dark >= a.dark && b.light <= a.light, `stretch ${n}`)
    assert.ok(n > 7 ? living(b) >= living(a) : living(b) > living(a), `stretch ${n}: more living there`)
  }
  assert.equal(stretchOf(0).crayfish, 0)
  assert.ok(stretchOf(1).crayfish > 0 && stretchOf(1).hands === 0)
  assert.ok(stretchOf(2).hands > 0)
  const st = stretchFor('x', 3, 1000)
  for (const kind of ['spider', 'bat', 'crayfish', 'hand']) assert.ok(st.creatures.some((c) => c.kind === kind), kind)
  assert.ok(chargesAfter(0) === 4 && chargesAfter(4) === 6 && chargesAfter(20) === 6)
})

test('today’s well is the same for everyone; another day’s is different', () => {
  assert.deepEqual(stretchFor('2026-12-16', 2, 700), stretchFor('2026-12-16', 2, 700))
  assert.notDeepEqual(stretchFor('2026-12-16', 2, 700).ledges, stretchFor('2026-12-17', 2, 700).ledges)
})

test('you start on the lip; walk off it and you fall, and land on a ledge below', () => {
  const run = play()
  const s = run.s
  assert.equal(s().me.state, 'ground')
  step(run, key('right'), 60)
  assert.equal(s().me.state === 'air' || s().me.ledge !== s().stretches[0].ledges[0], true)
  for (let i = 0; i < 60 * 3 && s().me.state !== 'ground'; i += 1) step(run)
  assert.ok(s().me.y > 28, 'went down')
})

test('Space jumps from a ledge; in the air it fires wishlight: slower, and a charge gone', () => {
  const run = play()
  const s = run.s
  step(run, space())
  assert.equal(s().me.state, 'air')
  assert.equal(s().charges, 4, 'the jump isn’t a burst')
  step(run, blank(), 40)
  const vy = s().me.vy
  step(run, space())
  assert.equal(s().charges, 3)
  assert.ok(s().me.vy < vy && s().me.vy <= KICK + 6)
  assert.equal(s().bolts.length, 1)
})

test('a burst of wishlight below lights up a spider; landing fills the wishlight again', () => {
  const run = play()
  const s = run.s
  const st = s().stretches[0]
  Object.assign(s().me, { state: 'air', x: 80, y: 200, vy: 0 })
  st.ledges.length = 0
  st.creatures.length = 0
  const spider = { kind: 'spider', x: 80, y: 240, ay: 240, len: 0, phase: 0, speed: 0, hp: 1 }
  st.creatures.push(spider)
  step(run, space())
  step(run, blank(), 12)
  assert.ok(spider.dead)
  assert.equal(s().kills, 1)
  st.ledges.push({ x0: 60, x1: 100, y: s().me.y + 30 })
  for (let i = 0; i < 120 && s().me.state !== 'ground'; i += 1) step(run)
  assert.equal(s().me.state, 'ground')
  assert.equal(s().charges, chargesAfter(0))
})

test('stomp a bat (bounce, and your wishlight back); land on a crayfish and it hurts', () => {
  for (const kind of ['bat', 'crayfish']) {
    const run = play({ seed: kind })
    const s = run.s
    const st = s().stretches[0]
    st.ledges.length = 0
    st.creatures.length = 0
    Object.assign(s().me, { state: 'air', x: 80, y: 200, vy: 60 })
    s().charges = 1
    const c = kind === 'bat' ? { kind, x: 80, y: 230, y0: 230, dir: 1, speed: 0, phase: 0, hp: 1 } : { kind, ledge: { x0: 60, x1: 100, y: 232 }, x: 80, y: 230, dir: 1, hp: 2 }
    if (kind === 'crayfish') c.ledge.x0 = c.ledge.x1 = 80 // (keeps it still)
    st.creatures.push(c)
    const hearts = s().hearts
    for (let i = 0; i < 60 && !c.dead && s().hearts === hearts; i += 1) step(run)
    if (kind === 'bat') {
      assert.ok(c.dead)
      assert.ok(s().me.vy < 0, 'bounced')
      assert.equal(s().charges, chargesAfter(0))
      assert.equal(s().hearts, hearts)
    } else {
      assert.ok(!c.dead)
      assert.equal(s().hearts, hearts - 1)
      assert.match(run.g.status().message, /crayfish/)
    }
  }
})

test('a pale hand reaches from the crack as you pass, and a burst of wishlight sends it away', () => {
  const run = play({ seed: 'hand' })
  const s = run.s
  const st = s().stretches[0]
  st.ledges.length = 0
  st.creatures.length = 0
  const hand = { kind: 'hand', side: -1, x: L, y: 300, ext: 0, state: 'hide', t: 0, hp: 1 }
  st.creatures.push(hand)
  Object.assign(s().me, { state: 'air', x: 50, y: 280, vy: 0 })
  step(run, blank(), 4)
  assert.equal(hand.state, 'reach')
  // fire down on it
  for (let i = 0; i < 30 && !hand.dead; i += 1) step(run, i % 10 === 0 ? space() : blank())
  assert.ok(hand.dead)
})

test('a still pool: a heart back, your wishlight full, and the well goes on, darker', () => {
  const run = play()
  const s = run.s
  const first = s().stretches[0]
  s().hearts = 2
  s().charges = 0
  Object.assign(s().me, { state: 'air', x: 80, y: first.end - 4, vy: 60 })
  step(run, blank(), 10)
  assert.equal(s().hearts, 3)
  assert.equal(s().pools, 1)
  assert.equal(s().charges, chargesAfter(1))
  assert.ok(s().me.vy <= 38, 'slow, in the water')
  for (let i = 0; i < 60 * 4 && s().me.y < first.end + 60; i += 1) step(run)
  const next = s().stretches.find((k) => k.n === 1)
  assert.ok(next && next.dark > first.dark)
})

test('four hits and the well keeps you; the wishes you found go on the rim', async () => {
  const added = []
  const traces = { tally: async () => 12, addTally: async (g, p, n) => (added.push(n), 12 + n) }
  const run = play({ traces })
  const s = run.s
  s().coins = 3
  for (let k = 0; k < HEARTS; k += 1) {
    s().hurtT = 0
    run.g.debug // (keep the run going)
    const st = s().stretches[0]
    st.creatures.push({ kind: 'bat', x: s().me.x, y: s().me.y - 4, y0: s().me.y - 4, dir: 1, speed: 0, phase: 0, hp: 1 })
    Object.assign(s().me, { state: 'ground' })
    step(run)
  }
  step(run, blank(), 120)
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /The well kept you/)
  assert.ok(run.ended[0].score <= CAP)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(added, [3])
})

test('the face under the water: at one of the first three pools, at most, and only for a moment', () => {
  let seen = 0
  for (let k = 0; k < 30; k += 1) {
    const run = play({ seed: `face-${k}` })
    const s = run.s
    let shows = 0
    for (let pool = 0; pool < 4; pool += 1) {
      const st = s().stretches.find((x) => x.n === pool) || s().stretches[s().stretches.length - 1]
      Object.assign(s().me, { state: 'air', x: 80, y: st.end - 4, vy: 40 })
      s().stretches.forEach((x) => (x.creatures.length = 0))
      const before = s().face
      step(run, blank(), 6)
      if (s().face && s().face !== before) shows += 1
      for (let i = 0; i < 60 * 3 && s().me.y < st.end + 40; i += 1) step(run)
    }
    assert.ok(shows <= 1)
    seen += shows
  }
  assert.ok(seen >= 6 && seen <= 24, `seen on ${seen} of 30`)
})

test('the keepsake: how deep, and the wishes (old keepsakes too)', () => {
  const g = fakeContext()
  WISHING_WELL.drawKeepsake(g, { depth: 212, coins: 31 }, 72, 48)
  WISHING_WELL.drawKeepsake(g, { hits: 6, of: 10, best: { dx: 3, dy: 4 } }, 72, 48)
  WISHING_WELL.drawKeepsake(g, {}, 72, 48)
})
