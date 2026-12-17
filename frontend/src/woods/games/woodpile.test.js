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

const { WOODPILE } = await import('./woodpile.js')

const quiet = { loop() {}, stopLoop() {}, play() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })

function game() {
  const g = WOODPILE.create({ sound: quiet, finish() {}, day: '2026-12-15' })
  g.update(1 / 60, { ...blank(), taps: new Set(['left']) }) // begin
  return { g, s: () => g.debug }
}

test('Space, with the mouse resting off to one side, does not move the log', () => {
  const { g, s } = game()
  const x = s().piece.x
  // the mouse resting over the pile, well to the right; Space pressed
  g.update(1 / 60, { ...blank(), pressed: true, space: true, taps: new Set(['button']), pointer: { x: 150, y: 40, active: true } })
  assert.equal(s().piece.x, x)
})

test('Space does not drop the log all at once, but held, it drops faster', () => {
  const slow = game()
  const fast = game()
  const y0 = slow.s().piece.y
  fast.g.update(1 / 60, { ...blank(), pressed: true, space: true, taps: new Set(['button']) })
  assert.ok(fast.s().piece.y <= y0 + 1, 'no instant drop')
  for (let i = 0; i < 30; i += 1) {
    slow.g.update(1 / 60, blank())
    fast.g.update(1 / 60, { ...blank(), space: true, held: true })
  }
  assert.ok(fast.s().piece.y - y0 >= 6, `held, it falls fast (${fast.s().piece.y - y0} rows in half a second)`)
  assert.ok(slow.s().piece.y - y0 <= 1, 'left alone, it falls slowly')
})

test('up turns one way and down the other', () => {
  const up = game()
  const down = game()
  const before = JSON.stringify(up.s().piece.cells)
  up.g.update(1 / 60, { ...blank(), taps: new Set(['up']) })
  down.g.update(1 / 60, { ...blank(), taps: new Set(['down']) })
  const a = up.s().piece.cells
  const b = down.s().piece.cells
  assert.notEqual(JSON.stringify(a), before, 'up turns it')
  assert.notEqual(JSON.stringify(b), before, 'down turns it')
  // a quarter turn each way: up then down puts it back
  up.g.update(1 / 60, { ...blank(), taps: new Set(['down']) })
  assert.equal(JSON.stringify(up.s().piece.cells), before)
})

test('left and right move it, as before', () => {
  const { g, s } = game()
  const x = s().piece.x
  g.update(1 / 60, { ...blank(), taps: new Set(['right']) })
  assert.equal(s().piece.x, x + 1)
  g.update(1 / 60, { ...blank(), taps: new Set(['left']) })
  assert.equal(s().piece.x, x)
})

test('a finger held below the pile drops it faster', () => {
  const { g, s } = game()
  const y0 = s().piece.y
  for (let i = 0; i < 30; i += 1) g.update(1 / 60, { ...blank(), touching: true, held: true, pointer: { x: 80, y: 115, active: true } })
  assert.ok(s().piece.y - y0 >= 6)
})
