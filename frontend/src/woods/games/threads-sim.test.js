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

const { BURST, COLS, COUNTDOWN, DIRS, ROWS, STEP, STARTS, WIN, createLocalLog, createThreads } = await import('./threads-sim.js')
const { FOXFIRE } = await import('./foxfire.js')
const { seeded } = await import('./kit.js')

/** The rules mirror the server's: these are the same checks as backend/tests/test_foxthreads.py. */
const grow = (t, steps = 1) => {
  const events = []
  if (t.phase === 'countdown') events.push(...t.step(COUNTDOWN + 0.001))
  for (let k = 0; k < steps; k += 1) events.push(...t.step(STEP))
  return events
}
const plain = (t) => (t.grid = t.grid.map((c) => (/\d/.test(c) ? c : '.')))
const set = (t, x, y, c) => (t.grid[y * COLS + x] = c)

test('wisps fill in when there are too few players', () => {
  const t = createThreads(seeded('t', 1))
  t.startGame(['me'])
  assert.deepEqual([...t.threads.keys()], ['me', 'wisp-1', 'wisp-2'])
})

test('the log has knots and damp patches, clear of where threads start', () => {
  const t = createThreads(seeded('t', 2))
  t.startGame(['me'])
  assert.ok(t.grid.filter((c) => c === 'k').length >= 8)
  for (const [x, y] of STARTS) for (let dx = -3; dx <= 3; dx += 1) for (let dy = -2; dy <= 2; dy += 1) assert.ok(!['k', 'd'].includes(t.at(x + dx, y + dy)))
})

test('a thread grows a cell a step, its wood glowing as its own; turns never go straight back', () => {
  const t = createThreads(seeded('t', 3))
  t.startGame(['me', 'you'])
  plain(t)
  const me = t.threads.get('me')
  const { x, y } = me
  assert.equal(t.turn('me', 'left'), false)
  assert.equal(t.turn('me', 'up'), true)
  grow(t, 2)
  assert.deepEqual([me.x, me.y], [x, y - 2])
  assert.equal(t.at(x, y - 1), '0')
})

test('the edge, a knot, or anyone’s glow stops a thread; two into one cell both stop', () => {
  const t = createThreads(seeded('t', 4))
  t.startGame(['a', 'b', 'c'])
  plain(t)
  const a = t.threads.get('a')
  set(t, a.x + 1, a.y, 'k')
  const events = grow(t)
  assert.equal(a.alive, false)
  assert.ok(events.some((e) => e.e === 'stop' && e.who === 'a'))
  const u = createThreads(seeded('t', 5))
  u.startGame(['a', 'b', 'c'])
  plain(u)
  Object.assign(u.threads.get('a'), { x: 10, y: 8, dir: 'right' })
  Object.assign(u.threads.get('b'), { x: 12, y: 8, dir: 'left' })
  grow(u)
  assert.equal(u.threads.get('a').alive, false)
  assert.equal(u.threads.get('b').alive, false)
})

test('a damp patch: twice as fast for a while', () => {
  const t = createThreads(seeded('t', 6))
  t.startGame(['me', 'you'])
  plain(t)
  const me = t.threads.get('me')
  set(t, me.x + 1, me.y, 'd')
  const x = me.x
  grow(t)
  grow(t, BURST)
  assert.equal(me.x, x + 1 + 2 * BURST)
})

test('the last thread growing takes the round, and scores more; wisps don’t score', () => {
  const t = createThreads(seeded('t', 7))
  t.startGame(['me', 'you', 'them'])
  plain(t)
  for (const id of ['you', 'them']) {
    const th = t.threads.get(id)
    set(t, th.x + DIRS[th.dir][0], th.y + DIRS[th.dir][1], 'k')
  }
  const over = grow(t).find((e) => e.e === 'over')
  assert.equal(over.winner, 'me')
  assert.deepEqual(over.scores, { me: t.threads.get('me').len + WIN, you: 1, them: 1 })
})

test('the state carries the whole log', () => {
  const t = createThreads(seeded('t', 8))
  t.startGame(['me'])
  assert.equal(t.state().grid.length, COLS * ROWS)
})

test('a log on this device runs rounds one after another, with company growing as wisps do', () => {
  const log = createLocalLog('me', { bots: 2, day: '2026-12-16' })
  const states = []
  log.onState((s) => states.push(s))
  log.open()
  for (let i = 0; i < 60 * 40; i += 1) log.tick(1 / 60)
  const last = states.at(-1)
  assert.equal(last.role, 'player')
  assert.equal(last.threads.length, 3)
  assert.ok(states.some((s) => s.events.some((e) => e.e === 'over')), 'a round ended')
  assert.ok(states.some((s, k) => k > 0 && s.round > states[0].round), 'and another began')
})

test('the game turns your thread, and finishes each round with your glow as the score', () => {
  const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
  const ended = []
  const g = FOXFIRE.create({ sound: quiet, finish: (r) => ended.push(r), day: '2026-12-16' })
  const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
  for (let i = 0; i < 60 * (COUNTDOWN + 0.2); i += 1) g.update(1 / 60, blank())
  const me = () => g.debug.state.threads.find((t) => t.id === 'me')
  const y = me().y
  g.update(1 / 60, { ...blank(), taps: new Set(['up']) })
  for (let i = 0; i < 30; i += 1) g.update(1 / 60, blank())
  assert.ok(me().y < y, 'it turned up')
  for (let i = 0; i < 60 * 60 && !ended.length; i += 1) g.update(1 / 60, blank())
  assert.ok(ended.length >= 1)
  assert.ok(ended[0].score >= 1 && ended[0].score <= 900)
  assert.match(ended[0].message, /cells/)
})
