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

const { THE_MOVING_PATHS, boardFor, startDelay, paceOf, COLS, ROWS, DIRS, OPP, GROUND, WALKERS } = await import('./paths.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const space = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
const DT = 1 / 60
const DAYS = ['2026-12-17', '2026-12-18', '2027-01-04']

/** The shortest way through a board, as cells with the sides walked in and out: [{c, r, from, out}]. */
function route(b) {
  const blocked = (c, r) => (c === b.sign[0] && r === b.sign[1]) || b.rocks.some(([rc, rr]) => rc === c && rr === r)
  const key = (c, r) => `${c},${r}`
  const prev = new Map([[key(b.entry.c, b.entry.r), null]])
  const queue = [[b.entry.c, b.entry.r]]
  while (queue.length) {
    const [c, r] = queue.shift()
    if (c === b.exit.c && r === b.exit.r) break
    for (const [d, [dc, dr]] of Object.entries(DIRS)) {
      const nc = c + dc
      const nr = r + dr
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || blocked(nc, nr) || prev.has(key(nc, nr))) continue
      prev.set(key(nc, nr), { c, r, d })
      queue.push([nc, nr])
    }
  }
  if (!prev.has(key(b.exit.c, b.exit.r))) return null
  const cells = []
  let at = { c: b.exit.c, r: b.exit.r }
  let out = b.exit.side
  for (;;) {
    const p = prev.get(key(at.c, at.r))
    const from = p ? OPP[p.d] : b.entry.side
    cells.unshift({ c: at.c, r: at.r, from, out })
    if (!p) break
    out = p.d
    at = { c: p.c, r: p.r }
  }
  return cells
}

function play({ day = '2026-12-17', seed = 'r' } = {}) {
  const ended = []
  const g = THE_MOVING_PATHS.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded(seed) })
  return { g, s: () => g.debug, ended }
}
/** Lay the right pieces straight onto the board, all along its way through. */
function layRoute(run) {
  const s = run.s()
  for (const { c, r, from, out } of route(s.board)) if (!(c === s.board.entry.c && r === s.board.entry.r)) s.grid[r][c] = { sides: [from, out], walked: false }
}
const step = (run, n, input = blank) => {
  for (let i = 0; i < n && !run.ended.length; i += 1) run.g.update(DT, typeof input === 'function' ? input(i) : input)
}

test('every board has a way through, from where the walker comes in to the way out', () => {
  for (const day of DAYS) {
    for (let n = 1; n <= 16; n += 1) {
      const b = boardFor(day, n)
      assert.ok(route(b), `${day} board ${n}`)
      for (const o of [b.entry, b.exit]) {
        const [dc, dr] = DIRS[o.side]
        const c = o.c + dc
        const r = o.r + dr
        assert.ok(c < 0 || r < 0 || c >= COLS || r >= ROWS, 'openings are on the edge, facing out')
      }
      if (n <= 3) assert.deepEqual([b.entry.side, b.exit.side], ['W', 'E'])
      assert.ok(Math.abs(b.sign[0] - b.entry.c) + Math.abs(b.sign[1] - b.entry.r) > 1)
    }
  }
})

test('later boards: boulders and stumps, and ground that changes the pace', () => {
  const b1 = boardFor('x', 1)
  assert.equal(b1.rocks.length, 0)
  assert.equal(Object.keys(b1.ground).length, 0)
  const kinds = (n) => new Set(DAYS.flatMap((d) => Object.values(boardFor(d, n).ground)))
  assert.deepEqual([...kinds(2)], ['mud'])
  assert.ok(kinds(6).has('mud') && kinds(6).has('downhill') && kinds(6).has('mist') && kinds(6).has('cold'))
  assert.ok(boardFor('x', 8).rocks.length > boardFor('x', 4).rocks.length)
  assert.ok(GROUND.mud.pace < 1 && GROUND.mist.pace < 1 && GROUND.downhill.pace > 1 && GROUND.cold.pace > 1)
})

test('a little longer to start on the early boards; a little quicker later', () => {
  assert.equal(startDelay(1), 10)
  assert.ok(startDelay(2) < startDelay(1) && startDelay(20) === 6)
  assert.ok(paceOf(5) > paceOf(1) && paceOf(40) <= 0.8)
})

test('nothing you lay turns by itself', () => {
  const run = play()
  const s = run.s
  const e = s().board.entry
  s().cursor = [3, e.r === 0 ? 1 : 0]
  step(run, 1, space)
  const laid = s().grid[s().cursor[1]][s().cursor[0]]
  const sides = [...laid.sides]
  step(run, 60 * 9)
  assert.deepEqual(laid.sides, sides)
})

test('laid all the way out: the walker goes out by the way out, and on to the next clearing', () => {
  const run = play()
  const s = run.s
  layRoute(run)
  const length = route(s().board).length
  for (let i = 0; i < 60 * 60 && s().n === 1; i += 1) run.g.update(DT, blank())
  assert.equal(s().n, 2)
  assert.equal(s().cleared, 1)
  assert.equal(s().walkers, WALKERS)
  assert.equal(s().walkedAll, length - 1)
  assert.equal(s().score, (length - 1) * 10 + 60)
})

test('a path that doesn’t get out costs a walker, and you try the clearing again; three, and the signpost speaks', () => {
  const run = play()
  const s = run.s
  for (let k = 0; k < WALKERS; k += 1) {
    assert.equal(s().n, 1)
    for (let i = 0; i < 60 * 20 && s().phase === 'play'; i += 1) run.g.update(DT, blank())
    assert.equal(s().walkers, WALKERS - 1 - k)
    for (let i = 0; i < 60 * 3 && s().phase !== 'play' && !s().over; i += 1) run.g.update(DT, blank())
  }
  assert.ok(s().over && s().word)
  step(run, 60 * 3)
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /pieces of path walked/)
})

test('once the way out is laid, you can hurry the walker (for a little more)', () => {
  const time = { slow: 0, fast: 0 }
  const scores = {}
  for (const hurry of [false, true]) {
    const run = play()
    const s = run.s
    layRoute(run)
    step(run, 60 * (startDelay(1) + 0.5))
    if (hurry) {
      s().cursor = [s().walker.c, s().walker.r]
      step(run, 1, space)
      assert.ok(s().hurry)
    }
    let t = 0
    for (; t < 60 * 60 && s().n === 1; t += 1) run.g.update(DT, blank())
    time[hurry ? 'fast' : 'slow'] = t
    scores[hurry] = s().score
  }
  assert.ok(time.fast < time.slow / 2)
  assert.ok(scores.true > scores.false)
})

test('you can’t hurry it until the way out is laid', () => {
  const run = play()
  const s = run.s
  step(run, 60 * (startDelay(1) + 0.2))
  s().cursor = [s().walker.c, s().walker.r]
  step(run, 1, space)
  assert.ok(!s().hurry)
})

test('mud slows the walker; a slope hurries it', () => {
  const timeThrough = (kind) => {
    const run = play()
    const s = run.s
    layRoute(run)
    const second = route(s().board)[1]
    if (kind) s().board.ground[`${second.c},${second.r}`] = kind
    step(run, 60 * startDelay(1))
    let t = 0
    while (s().walked < 2 && t < 60 * 30) {
      run.g.update(DT, blank())
      if (s().walked === 1) t += 1
    }
    return t
  }
  const plain = timeThrough(null)
  assert.ok(timeThrough('mud') > plain * 1.6)
  assert.ok(timeThrough('downhill') < plain * 0.7)
})

test('a crossing walked both ways: a footbridge over its own path, and a bonus', () => {
  const run = play({ day: '2026-12-17' })
  const s = run.s
  const b = s().board
  const r = b.entry.r
  const up = r >= 2 ? -1 : 1 // loop up (or down) and back through the crossing
  b.sign = [COLS - 1, up < 0 ? ROWS - 1 : 0]
  b.exit = { c: COLS - 1, r, side: 'E' }
  const set = (c, rr, sides, extra = {}) => (s().grid[rr][c] = { sides, walked: false, ...extra })
  const v = up < 0 ? 'N' : 'S' // the way round the loop
  const back = OPP[v]
  // east into the crossing (over the bridge), out, round a little loop, and back down through it (under)
  const cross = set(1, r, ['N', 'E', 'S', 'W'], { over: 'EW' })
  set(2, r, ['W', v])
  set(2, r + up, [back, 'W'])
  set(1, r + up, ['E', back])
  // through the crossing the other way, then along the far row and back up to the way out
  set(1, r - up, [v, 'E'])
  for (let c = 2; c < COLS - 1; c += 1) set(c, r - up, ['W', 'E'])
  s().grid[r - up][COLS - 1] = { sides: ['W', v], walked: false }
  s().grid[r][COLS - 1] = { sides: [back, 'E'], walked: false }
  const before = s().score
  for (let i = 0; i < 60 * 80 && s().n === 1 && s().phase === 'play'; i += 1) run.g.update(DT, blank())
  assert.equal(cross.walkedAxes?.size, 2, `walked: ${[...(cross.walkedAxes ?? [])]}, ${s().said}`)
  assert.equal(s().cleared, 1, s().said)
  assert.ok(s().score - before >= 25 + 60)
})

test('someone comes the other way along your path, passes through your walker, and is gone; nothing changes', () => {
  const outcome = (withTraveller) => {
    const run = play({ seed: 'meet' })
    const s = run.s
    layRoute(run)
    s().traveller = withTraveller ? { at: 0, tries: 0, chain: null, u: 0, fade: 1 } : null
    let seen = false
    for (let i = 0; i < 60 * 60 && s().n === 1; i += 1) {
      run.g.update(DT, blank())
      if (s().traveller?.chain && !s().traveller.done) seen = true
    }
    return { seen, done: s().traveller?.done ?? null, score: s().score, cleared: s().cleared, walkers: s().walkers }
  }
  const met = outcome(true)
  const alone = outcome(false)
  assert.ok(met.seen && met.done !== false)
  assert.deepEqual({ score: met.score, cleared: met.cleared, walkers: met.walkers }, { score: alone.score, cleared: alone.cleared, walkers: alone.walkers })
})

test('Space lays at the square you’ve picked, not where the mouse happens to rest', () => {
  const run = play()
  const s = run.s
  s().cursor = [3, 1]
  const at = { x: 8 + 6 * 16 + 8, y: 16 + 4 * 16 + 8, active: true }
  run.g.update(DT, { ...blank(), pointer: at })
  run.g.update(DT, { ...space(), pointer: at })
  assert.ok(s().grid[1][3])
  assert.equal(s().grid[4][6], null)
})

test('the keepsake: your path (old keepsakes too)', () => {
  const g = fakeContext()
  THE_MOVING_PATHS.drawKeepsake(g, { trail: [[0, 2], [1, 2]], boards: 3 }, 72, 48)
  THE_MOVING_PATHS.drawKeepsake(g, { trail: [[0, 2]] }, 72, 48)
  THE_MOVING_PATHS.drawKeepsake(g, {}, 72, 48)
})
