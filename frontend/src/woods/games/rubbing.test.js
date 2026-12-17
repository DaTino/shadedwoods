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

const { THE_RUBBING, stoneFor, levelOf, pour, runsOut, openings, RUNES, TILE, CAP } = await import('./rubbing.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const space = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
const arrow = (d) => ({ ...blank(), [d]: true, taps: new Set([d]) })
const tap = (x, y) => ({ ...blank(), pressed: true, pointer: { x, y, active: true } })
const DT = 1 / 60
const DAYS = ['2026-12-16', '2026-12-17', '2027-01-03', 'a', 'b']
const sameWay = (tile, rot) => openings(tile).sort().join() === openings({ kind: tile.kind, rot }).sort().join()
const solve = (stone) => {
  for (const r of stone.route) stone.tiles[r.y][r.x].rot = r.rot
  return stone
}

test('every stone can be done: turned along its route, the water runs through every rune', () => {
  for (const day of DAYS) {
    for (let n = 0; n < 14; n += 1) {
      const st = stoneFor(day, n)
      assert.equal(st.runes, levelOf(n).runes, `${day} #${n}: room for all its runes`)
      const out = pour(solve(st))
      assert.ok(out.all, `${day} #${n}: ${out.full} of ${st.runes}`)
      assert.equal(out.squares, st.route.length)
    }
  }
})

test('…but not as the stone is found: the squares need turning', () => {
  let done = 0
  let all = 0
  for (const day of DAYS) {
    for (let n = 0; n < 14; n += 1) {
      all += 1
      if (pour(stoneFor(day, n)).all) done += 1
    }
  }
  assert.ok(done / all < 0.05, `${done} of ${all} came already done`)
})

test('the runes lie on the route, all different, one to a square, spread along it', () => {
  for (const day of DAYS) {
    for (let n = 0; n < 14; n += 1) {
      const st = stoneFor(day, n)
      const on = st.route.map((r, i) => ({ ...r, i, rune: st.tiles[r.y][r.x].rune })).filter((r) => r.rune >= 0)
      assert.equal(on.length, st.runes)
      assert.equal(new Set(on.map((r) => r.rune)).size, on.length)
      let elsewhere = 0
      for (const row of st.tiles) for (const t of row) if (t.rune >= 0) elsewhere += 1
      assert.equal(elsewhere, st.runes, 'none off the route')
      // the gaps between them are never all bunched at one end
      assert.ok(on[on.length - 1].i >= st.route.length / 2 || st.route.length < 4)
    }
  }
})

test('water never runs uphill, can’t get into moss, and won’t go back through a wet square', () => {
  assert.equal(runsOut({ kind: 'bend', rot: 0 }, 0), 1) // in at the top, out to the right
  assert.equal(runsOut({ kind: 'line', rot: 1 }, 3), 1) // along
  assert.equal(runsOut({ kind: 'bend', rot: 3 }, 3), -1) // in from the left, it would have to go up
  assert.equal(runsOut({ kind: 'line', rot: 0 }, 2), -1) // in from below: up
  assert.equal(runsOut({ kind: 'line', rot: 0 }, 1), -1) // no opening that side
  assert.equal(runsOut({ kind: 'moss', rot: 0 }, 0), -1)
  assert.equal(runsOut({ kind: 'line', rot: 0, wet: {} }, 0), -1)
  // and so every route only goes down or along
  for (let n = 0; n < 10; n += 1) {
    const { route } = stoneFor('x', n)
    for (let i = 1; i < route.length; i += 1) assert.ok(route[i].y >= route[i - 1].y)
  }
})

test('each stone is bigger, with more runes, and the rain comes sooner and runs faster', () => {
  for (let n = 1; n < 16; n += 1) {
    const a = levelOf(n - 1)
    const b = levelOf(n)
    assert.ok(b.cols * b.rows >= a.cols * a.rows && b.runes >= a.runes && b.gather <= a.gather && b.flow <= a.flow)
  }
  assert.ok(levelOf(8).cols * TILE <= 100 && levelOf(8).rows * TILE <= 84, 'still fits on the screen')
})

test('today’s stones are the same for everyone; another day’s are different', () => {
  const look = (day, n) => JSON.stringify(stoneFor(day, n).tiles)
  assert.equal(look('2026-12-16', 3), look('2026-12-16', 3))
  assert.notEqual(look('2026-12-16', 3), look('2026-12-17', 3))
})

// ---- playing it ----

function play({ day = 'today', seed = 'r' } = {}) {
  const ended = []
  const g = THE_RUBBING.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded(seed) })
  return { g, s: () => g.debug, ended }
}

/** A player who knows the way: walks the cursor to each wrong square on the route and turns it. */
function keyBot(s) {
  const st = s.stone
  const todo = st.route.find((r) => {
    const t = st.tiles[r.y][r.x]
    return !t.wet && !sameWay(t, r.rot)
  })
  if (!todo) return blank()
  const c = s.cursor
  if (c.y === -1) return arrow('down')
  if (c.x !== todo.x) return arrow(c.x < todo.x ? 'right' : 'left')
  if (c.y !== todo.y) return arrow(c.y < todo.y ? 'down' : 'up')
  return space()
}

test('played with the keys, stone after stone can be filled', () => {
  const run = play({ day: '2026-12-16' })
  for (let f = 0; f < 60 * 400 && !run.ended.length && run.s().stone.n < 5; f += 1) run.g.update(DT, keyBot(run.s()))
  assert.equal(run.s().cleared, 5)
  assert.equal(run.s().stone.n, 5)
  assert.ok(run.g.status().score > 0)
})

test('leave it be, and the rain runs off the first stone: that’s the end', () => {
  const run = play()
  for (let f = 0; f < 60 * 120 && !run.ended.length; f += 1) run.g.update(DT, blank())
  assert.equal(run.ended.length, 1)
  assert.equal(run.s().cleared, 0)
  assert.match(run.ended[0].message, /rune still dry/)
  assert.ok(run.ended[0].score <= CAP)
})

test('tipping the cup brings the water now, for a little extra', () => {
  const run = play()
  run.g.update(DT, blank())
  assert.equal(run.s().water, null)
  run.g.update(DT, arrow('up')) // the cursor starts on the first square, under the cup
  assert.equal(run.s().cursor.y, -1)
  run.g.update(DT, space())
  assert.ok(run.s().water || run.s().result, 'the water came')
  assert.ok(run.g.status().score > 0)
})

test('once the water’s running, the cup makes the rain come harder', () => {
  const run = play()
  const s = run.s
  solve(s().stone)
  run.g.update(DT, arrow('up'))
  run.g.update(DT, space()) // tip it
  for (let i = 0; i < 5; i += 1) run.g.update(DT, blank())
  const slow = s().water.t
  run.g.update(DT, space()) // harder
  assert.ok(s().hurried)
  const before = s().water.t
  for (let i = 0; i < 5; i += 1) run.g.update(DT, blank())
  assert.ok(s().water.t - before > slow * 1.8)
})

test('runes, moss and wet squares won’t turn; the rest turn a quarter at a time', () => {
  const run = play({ day: 'turns' })
  const s = run.s
  const st = s().stone
  const rune = st.route.find((r) => st.tiles[r.y][r.x].rune >= 0)
  s().cursor = { x: rune.x, y: rune.y }
  const was = st.tiles[rune.y][rune.x].rot
  run.g.update(DT, space())
  assert.equal(st.tiles[rune.y][rune.x].rot, was)
  assert.match(run.g.status().message, /too deep/)
  const plain = st.route.find((r) => st.tiles[r.y][r.x].rune < 0)
  s().cursor = { x: plain.x, y: plain.y }
  const before = st.tiles[plain.y][plain.x].rot
  run.g.update(DT, space())
  assert.equal(st.tiles[plain.y][plain.x].rot, (before + 1) % 4)
  st.tiles[plain.y][plain.x].wet = { from: 0, out: 2 }
  run.g.update(DT, space())
  assert.equal(st.tiles[plain.y][plain.x].rot, (before + 1) % 4)
})

test('a tap turns the square tapped; Space, with the mouse resting elsewhere, turns the one picked', () => {
  const run = play({ day: 'taps' })
  const s = run.s
  const st = s().stone
  const far = { x: st.cols - 1, y: st.rows - 1 }
  const ftile = st.tiles[far.y][far.x]
  const ctile = st.tiles[0][st.cup]
  const at = { x: st.gx + far.x * TILE + 7, y: st.gy + far.y * TILE + 7, active: true }
  const [frot, crot] = [ftile.rot, ctile.rot]
  run.g.update(DT, { ...blank(), pointer: at }) // the mouse comes to rest
  run.g.update(DT, { ...space(), pointer: at })
  if (ctile.kind !== 'moss' && ctile.rune < 0) assert.equal(ctile.rot, (crot + 1) % 4)
  assert.equal(ftile.rot, frot, 'the square under the resting mouse wasn’t touched')
  run.g.update(DT, tap(at.x, at.y))
  if (ftile.kind !== 'moss' && ftile.rune < 0) assert.equal(ftile.rot, (frot + 1) % 4)
  assert.deepEqual(s().cursor, far)
})

test('something looks back through the hole once at most, on an early stone, and changes nothing', () => {
  let seen = 0
  for (let k = 0; k < 24; k += 1) {
    const run = play({ day: '2026-12-16', seed: `h${k}` })
    let shows = 0
    let was = 0
    for (let f = 0; f < 60 * 400 && !run.ended.length && run.s().cleared < 4; f += 1) {
      run.g.update(DT, keyBot(run.s()))
      const w = run.s().watching
      if (w > 0 && was === 0) shows += 1
      was = w
    }
    assert.ok(shows <= 1)
    if (shows) assert.ok(run.s().watcher.stone <= 2)
    seen += shows
    assert.ok(run.s().cleared >= 4, 'it never got in the way')
  }
  assert.ok(seen >= 4 && seen <= 20, `seen on ${seen} of 24 visits`)
})

test('the keepsake is a rubbing of the runes you filled, old rubbings too', () => {
  const run = play({ day: '2026-12-16' })
  for (let f = 0; f < 60 * 400 && run.s().cleared < 2; f += 1) run.g.update(DT, keyBot(run.s()))
  for (let f = 0; f < 60 * 120 && !run.ended.length; f += 1) run.g.update(DT, blank())
  const { keepsake } = run.ended[0]
  assert.ok(keepsake.runes.length >= levelOf(0).runes + levelOf(1).runes - 0 || keepsake.runes.length === 8)
  assert.ok(keepsake.runes.every((k) => k >= 0 && k < RUNES.length))
  const g = fakeContext()
  THE_RUBBING.drawKeepsake(g, keepsake, 72, 48)
  THE_RUBBING.drawKeepsake(g, { runes: [-1, 3, 9] }, 72, 48) // from the old tracing game
  THE_RUBBING.drawKeepsake(g, {}, 72, 48)
})
