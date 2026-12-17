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

const { THE_CACHE, treeFor, levelOf, fly, reach, LIVES, CAP, RUN, CARRY, GROUND } = await import('./cache.js')
const { plan, createBot } = await import('./cache-plan.test-helper.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const key = (k, more = {}) => ({ ...blank(), [k]: true, ...more })
const tapKey = (k) => ({ ...blank(), [k]: true, taps: new Set([k]) })
const DT = 1 / 60
const DAYS = ['2026-12-16', '2026-12-17', '2027-01-02']

test('every acorn on every tree can be reached, and carried home, by real jumps', () => {
  for (const day of DAYS) {
    for (let n = 1; n <= 12; n += 1) {
      const tree = treeFor(day, n)
      assert.equal(tree.acorns.length, levelOf(n).acorns, `${day} day ${n}: all its acorns`)
      for (const a of tree.acorns) {
        assert.ok(plan(tree, 'T', a.b, RUN), `${day} day ${n}: out to the acorn on branch ${a.b}`)
        assert.ok(plan(tree, a.b, 'T', CARRY), `${day} day ${n}: home from branch ${a.b}, carrying it`)
      }
    }
  }
})

test('the acorns are further out as the days go: more jumps', () => {
  const jumps = (n) => DAYS.flatMap((day) => treeFor(day, n).acorns.map((a) => plan(treeFor(day, n), 'T', a.b, RUN).length))
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
  assert.ok(mean(jumps(1)) <= 1.5, `day 1: ${mean(jumps(1))}`)
  assert.ok(mean(jumps(9)) >= mean(jumps(1)) + 1, `day 9: ${mean(jumps(9))}`)
})

test('later days: more acorns, tougher stems, more hunting; the light goes', () => {
  for (let n = 2; n < 20; n += 1) {
    const a = levelOf(n - 1)
    const b = levelOf(n)
    assert.ok(b.acorns >= a.acorns && b.gnaw >= a.gnaw && b.snakes >= a.snakes)
  }
  assert.equal(levelOf(1).hawk, 0, 'nothing hunting on the first day')
  assert.ok(levelOf(2).hawk && !levelOf(2).marten)
  assert.ok(levelOf(3).marten && levelOf(4).snakes && levelOf(5).owl)
  assert.deepEqual([1, 5, 9].map((n) => levelOf(n).light), ['day', 'dusk', 'night'])
})

test('snakes lie clear of the trunk and the acorns', () => {
  for (const day of DAYS) {
    for (let n = 4; n <= 12; n += 1) {
      const tree = treeFor(day, n)
      // as many as the day asks, where there's room for them
      assert.ok(tree.snakes.length >= 1 && tree.snakes.length <= levelOf(n).snakes)
      for (const sn of tree.snakes) {
        const b = tree.branches[sn.b]
        assert.ok(sn.x0 >= b.x0 && sn.x1 <= b.x1)
        if (b.attached) assert.ok(sn.x0 >= b.x0 + 12)
        for (const a of tree.acorns.filter((a) => a.b === sn.b)) assert.ok(a.x < sn.x0 - 9 || a.x > sn.x1 + 9)
      }
    }
  }
})

test('jumps: a running jump carries about 40 px, a little less carrying an acorn', () => {
  assert.ok(reach(0, RUN) > 40 && reach(0, CARRY) < reach(0, RUN))
  assert.ok(reach(20) > 0 && reach(30) === 0, 'about 27 px is as high as a jump goes')
  const flat = [{ x0: 20, x1: 60, y: 62 }, { x0: 90, x1: 130, y: 62 }]
  assert.equal(fly(flat, 58, 62, RUN, 1, { speed: RUN }).to, 1, 'across a 30 px gap')
  assert.equal(fly(flat, 40, 62, RUN, 1, { speed: RUN }).to, 'ground', 'too far')
})

test('today’s trees are the same for everyone; another day’s are different', () => {
  assert.deepEqual(treeFor('2026-12-16', 4), treeFor('2026-12-16', 4))
  assert.notDeepEqual(treeFor('2026-12-16', 4).branches, treeFor('2026-12-17', 4).branches)
})

// ---- playing it ----

function play({ day = '2026-12-16', seed = 'r', traces = null } = {}) {
  const ended = []
  const g = THE_CACHE.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded(seed), traces })
  return { g, s: () => g.debug, ended }
}

test('played by the keys: out along the branches, gnaw, home to the hollow, day after day', () => {
  const run = play()
  const bot = createBot({ dodge: true })
  for (let f = 0; f < 60 * 300 && !run.ended.length && run.s().level < 3; f += 1) run.g.update(DT, bot(run.s()))
  assert.equal(run.s().level, 3, `reached day ${run.s().level}, ${run.s().cached} cached`)
  assert.ok(run.s().cached >= levelOf(1).acorns + levelOf(2).acorns)
  assert.ok(run.g.status().score > 0)
})

test('gnawing takes time, and keeps its progress if you let go', () => {
  const run = play()
  const s = run.s
  const a = s().acorns[0]
  Object.assign(s().me, { state: 'branch', b: a.b, x: a.x, y: s().tree.branches[a.b].y })
  for (let i = 0; i < 20; i += 1) run.g.update(DT, { ...blank(), space: true, held: true })
  const part = a.gnawed
  assert.ok(part > 0 && part < 1 && !s().me.carry)
  for (let i = 0; i < 10; i += 1) run.g.update(DT, blank())
  assert.equal(a.gnawed, part)
  for (let i = 0; i < 60 * 2 && !s().me.carry; i += 1) run.g.update(DT, { ...blank(), space: true, held: true })
  assert.equal(s().me.carry, a)
})

test('Space jumps, except at an acorn, where it gnaws', () => {
  const run = play()
  const s = run.s
  const a = s().acorns[0]
  const b = s().tree.branches[a.b]
  Object.assign(s().me, { state: 'branch', b: a.b, x: (b.x0 + b.x1) / 2 + (a.x > (b.x0 + b.x1) / 2 ? -8 : 8), y: b.y })
  run.g.update(DT, { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
  assert.equal(s().me.state, 'air')
})

test('a hawk stoops; duck and it misses, stand up and it has you (and the acorn drops)', () => {
  for (const duck of [true, false]) {
    const run = play({ seed: `hawk-${duck}` })
    const s = run.s
    s().L = { ...levelOf(2), hawk: 6 }
    s().hawkIn = 0.01
    s().grace = 0
    const a = s().acorns[0]
    const b = s().tree.branches[a.b]
    a.state = 'carried'
    Object.assign(s().me, { state: 'branch', b: a.b, x: (b.x0 + b.x1) / 2, y: b.y, carry: a })
    const lives = s().lives
    for (let i = 0; i < 60 * 4 && s().phase === 'play'; i += 1) run.g.update(DT, duck ? key('down') : blank())
    if (duck) {
      assert.equal(s().lives, lives)
      assert.equal(s().me.carry, a)
    } else {
      assert.equal(s().lives, lives - 1)
      assert.notEqual(a.state, 'carried')
      assert.match(run.g.status().message, /hawk/)
    }
  }
})

test('on the trunk, nothing comes for you', () => {
  const run = play()
  const s = run.s
  s().L = { ...levelOf(8), hawk: 5, owl: 5, marten: 5 }
  s().hawkIn = 0.01
  s().grace = 0
  for (let i = 0; i < 60 * 30; i += 1) run.g.update(DT, blank())
  assert.equal(s().lives, LIVES)
  assert.equal(s().bird, null, 'the hawk waits for you to go out')
})

test('a marten along your branch: jump it, or it has you', () => {
  for (const jump of [true, false]) {
    const run = play({ seed: `marten-${jump}` })
    const s = run.s
    const i = s().tree.branches.findIndex((b) => b.x1 - b.x0 >= 40)
    const b = s().tree.branches[i]
    s().L = { ...levelOf(3), marten: 5 }
    s().martenIn = 0.01
    s().grace = 0
    s().acorns.forEach((a) => (a.state = 'cached')) // (nothing to pick up on the way)
    s().acorns.push({ b: -1, x: 0, y: 0, state: 'twig', own: true }) // (and the day isn't over)
    Object.assign(s().me, { state: 'branch', b: i, x: b.x0 + 8, y: b.y })
    const lives = s().lives
    for (let f = 0; f < 60 * 4 && s().phase === 'play'; f += 1) {
      const m = s().marten
      const close = m && m.wait <= 0 && Math.abs(m.x - s().me.x) < 14
      run.g.update(DT, jump && close && s().me.state === 'branch' ? tapKey('up') : blank())
    }
    assert.equal(s().lives, jump ? lives : lives - 1)
  }
})

test('fall to the ground, three times, and the run is over', () => {
  const run = play()
  const s = run.s
  for (let k = 0; k < LIVES; k += 1) {
    Object.assign(s().me, { state: 'air', x: 140, y: GROUND - 20, vx: 0, vy: 50 })
    s().grace = 0
    for (let i = 0; i < 60 * 2 && s().phase === 'play'; i += 1) run.g.update(DT, blank())
    for (let i = 0; i < 60 * 2 && !run.ended.length && s().phase !== 'play'; i += 1) run.g.update(DT, blank())
  }
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /in the cache/)
  assert.ok(run.ended[0].score <= CAP)
})

test('an acorn dropped on a branch is left for the next shade, who can pick it up', async () => {
  const left = []
  const traces = { list: async () => left.map((data) => ({ data })), leave: async (g, p, data) => left.push(data) }
  const run = play({ traces })
  const s = run.s
  // caught by a snake out on a branch, with an acorn in your mouth: it drops there, on the branch
  const tree = s().tree
  const at = tree.branches.findIndex((o, i) => !o.attached && o.x1 - o.x0 >= 20 && !tree.snakes.some((sn) => sn.b === i))
  const u = tree.branches[at]
  const x = Math.round((u.x0 + u.x1) / 2)
  const a = s().acorns[0]
  a.state = 'carried'
  Object.assign(s().me, { state: 'branch', b: at, x, y: u.y, carry: a })
  s().lives = 1
  s().grace = 0
  s().tree.snakes.push({ b: at, x0: x - 4, x1: x + 4 })
  for (let i = 0; i < 60 * 3 && !run.ended.length; i += 1) run.g.update(DT, blank())
  assert.equal(run.ended.length, 1)
  assert.deepEqual(left, [{ spots: [[x, u.y, 1]] }])
  // the next shade, the same day, finds it there
  const next = play({ seed: 'next', traces })
  await new Promise((r) => setTimeout(r, 0))
  const theirs = next.s().acorns.find((k) => !k.own)
  assert.ok(theirs && theirs.b === at && theirs.x === x)
  Object.assign(next.s().me, { state: 'branch', b: at, x: x + 6, y: u.y })
  for (let i = 0; i < 20; i += 1) next.g.update(DT, key('left'))
  assert.equal(next.s().me.carry, theirs)
  assert.match(next.g.status().message, /Someone else dropped/)
})

test('the carved acorn turns up in the cache once at most, on an early day, and is gone the next', () => {
  let seen = 0
  for (let k = 0; k < 20; k += 1) {
    const run = play({ seed: `carved-${k}` })
    const bot = createBot({ dodge: true })
    const days = []
    for (let f = 0; f < 60 * 400 && !run.ended.length && run.s().level < 5; f += 1) {
      run.g.update(DT, bot(run.s()))
      if (run.s().carvedShown === run.s().level) days.push(run.s().level)
    }
    assert.ok(new Set(days).size <= 1)
    if (days.length) {
      assert.ok(days[0] >= 2 && days[0] <= 4)
      seen += 1
    }
  }
  assert.ok(seen >= 3 && seen <= 14, `seen in ${seen} of 20`)
})

test('the keepsake: your cache, old keepsakes too', () => {
  const g = fakeContext()
  THE_CACHE.drawKeepsake(g, { acorns: 9, days: 3, carved: true }, 72, 48)
  THE_CACHE.drawKeepsake(g, { found: 3, of: 8, carved: false }, 72, 48)
  THE_CACHE.drawKeepsake(g, {}, 72, 48)
})
