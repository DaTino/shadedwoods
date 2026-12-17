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

const { LAST_PLANKS, ROWS, COLS, FALLS, colX, floatsFor, makeFen, reachable } = await import('./lastplanks.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const DAY = '2026-12-16'
const DAYS = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']

function game() {
  const ended = []
  const g = LAST_PLANKS.create({ sound: quiet, finish: (r) => ended.push(r), day: DAY, rng: () => 0.99 })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}
const tap = (g, dir) => g.update(DT, { ...blank(), taps: new Set([dir]), [dir]: true })
const floating = (fen) => fen.rows.map((row, r) => [r, row]).filter(([, row]) => row.mode === 'sway' || row.mode === 'lane')

test('the moss starts to float from the second crossing: to and fro first, then lanes', () => {
  assert.deepEqual([floatsFor(0).sways, floatsFor(0).lanes], [0, 0])
  assert.ok(floatsFor(1).sways > 0 && floatsFor(1).lanes === 0)
  assert.ok(floatsFor(3).lanes > 0)
  assert.ok(floatsFor(8).speed > floatsFor(3).speed && floatsFor(8).period < floatsFor(1).period)
  for (const day of DAYS) {
    assert.equal(floating(makeFen(day, 0)).length, 0)
    assert.ok(floating(makeFen(day, 1)).some(([, row]) => row.mode === 'sway'))
    assert.ok(floating(makeFen(day, 4)).some(([, row]) => row.mode === 'lane'))
  }
})

test('every crossing has a way across, and floating rows are never side by side', () => {
  for (const day of DAYS) {
    for (let n = 0; n < 12; n += 1) {
      const fen = makeFen(day, n)
      assert.ok([...reachable(fen)].some((k) => k.startsWith('0,')), `${day} crossing ${n + 1}`)
      const rows = floating(fen).map(([r]) => r)
      for (const r of rows) assert.ok(!rows.includes(r + 1), `${day} crossing ${n + 1}: rows ${rows}`)
    }
  }
})

test('every cranberry can be reached, and you can go on across from it', () => {
  let count = 0
  for (const day of DAYS) {
    for (let n = 0; n < 12; n += 1) {
      const fen = makeFen(day, n)
      const reach = reachable(fen)
      const onwards = (r, c) => [...reachable(fen, [r, c])].some((k) => k.startsWith('0,'))
      fen.rows.forEach((row, r) => {
        row.cells.forEach((h, c) => {
          if (!h?.berry) return
          count += 1
          assert.ok(reach.has(`${r},${c}`) && onwards(r, c), `${day} crossing ${n + 1}: the berry at row ${r}, column ${c}`)
        })
        for (const h of row.clumps) {
          if (!h.berry) continue
          count += 1
          const cols = Array.from({ length: COLS }, (_, c) => c).filter((c) => row.mode === 'lane' || Math.abs(h.base - c) <= h.amp + 1e-9)
          assert.ok(cols.some((c) => reach.has(`${r},${c}`) && onwards(r, c)), `${day} crossing ${n + 1}: a floating berry in row ${r}`)
        }
      })
    }
  }
  assert.ok(count > 100, `${count} cranberries checked`)
})

test('the fen is the same for everyone that day', () => {
  assert.deepEqual(JSON.stringify(makeFen(DAY, 3)), JSON.stringify(makeFen(DAY, 3)))
})

test('a swaying clump carries you along and back, and never off the edge', () => {
  const { g, s } = game()
  const fen = makeFen(DAY, 1)
  const [r, row] = floating(fen)[0]
  for (const line of fen.rows) for (const h of [...line.cells, ...line.clumps]) if (h) h.sink = 0
  fen.berries = 0
  Object.assign(s(), { fen, ft: 0, row: r, on: row.clumps[0] })
  const xs = []
  for (let i = 0; i < 60 * 4; i += 1) {
    g.update(DT, blank())
    xs.push(s().x)
    row.clumps[0].sink = 0 // keep it afloat for the test
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 15, 'it moved you')
  assert.ok(Math.min(...xs) >= colX(0) - 1 && Math.max(...xs) <= colX(COLS - 1) + 1)
  assert.equal(s().falls, 0)
})

test('loose moss in a lane carries you off into the dark if you stay on', () => {
  const { g, s } = game()
  const fen = makeFen(DAY, 4)
  const [r, row] = floating(fen).find(([, line]) => line.mode === 'lane')
  for (const line of fen.rows) for (const h of [...line.cells, ...line.clumps]) if (h) h.sink = 0
  fen.berries = 0
  Object.assign(s(), { fen, ft: 0, row: r, on: row.clumps.find((h) => h.x0 > 40 && h.x0 < 120) ?? row.clumps[3] })
  for (let i = 0; i < 60 * 20 && !s().falls; i += 1) {
    g.update(DT, blank())
    if (s().on) s().on.sink = 0
  }
  assert.equal(s().falls, 1)
  assert.match(s().message, /carried you off/)
})

test('go in, and you climb back onto the boardwalk; the third time, the round is over', () => {
  const { g, s, ended } = game()
  for (let k = 1; k <= FALLS; k += 1) {
    s().row = ROWS - 1
    s().x = colX(0)
    // hop up into a row, where there's nothing at that column
    const line = s().fen.rows[ROWS - 2]
    line.cells[0] = null
    tap(g, 'up')
    assert.equal(s().falls, k)
    if (k < FALLS) {
      run(g, 1.5)
      assert.equal(s().row, ROWS - 1, 'back on the boardwalk')
    }
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /black water/)
})

test('pick every cranberry on a crossing, and reaching the bank scores a bonus', () => {
  const plain = game()
  const all = game()
  for (const run_ of [plain, all]) {
    Object.assign(run_.s(), { row: 1, x: colX(3), on: null, crossT: 40 })
    run_.s().fen.berries = 2
  }
  all.s().picked = 2
  tap(plain.g, 'up')
  tap(all.g, 'up')
  assert.equal(plain.s().crossings, 1)
  assert.equal(all.s().score - plain.s().score, 50)
})

test('Space, with the mouse resting off to one side, does not hop you', () => {
  const { g, s } = game()
  const at = [s().row, s().x]
  g.update(DT, { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']), pointer: { x: 150, y: 20, active: true } })
  assert.deepEqual([s().row, s().x], at)
})

test('where the way across meets floating moss, a grassy tussock holds you while you wait', () => {
  let checked = 0
  for (const day of DAYS) {
    for (let n = 1; n < 10; n += 1) {
      const fen = makeFen(day, n)
      for (const [r, row] of floating(fen)) {
        const c = fen.path.find(([, pr]) => pr === r)[0]
        for (const side of [r - 1, r + 1]) {
          if (side <= 0 || side >= ROWS - 1) continue
          assert.equal(fen.rows[side].cells[c]?.kind, 'tussock', `${day} crossing ${n + 1}, row ${side}, column ${c}`)
          checked += 1
        }
      }
    }
  }
  assert.ok(checked > 30)
})
