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

const { CAIRN, precarious, stoneFor, topples } = await import('./cairn.js')

const base = { x: 60, w: 44, h: 12, y: 0 }

test('a stack of stones set square on each other stands', () => {
  const stack = [base, { x: 60, w: 20, h: 6 }, { x: 61, w: 16, h: 7 }, { x: 59, w: 18, h: 5 }]
  assert.equal(topples(stack), null)
})

test('a stone set too far over the edge goes over, toward the overhang', () => {
  const stack = [base, { x: 60, w: 20, h: 6 }, { x: 70, w: 16, h: 7 }]
  assert.deepEqual(topples(stack), { from: 2, side: 1 })
  assert.deepEqual(topples([base, { x: 60, w: 20, h: 6 }, { x: 50, w: 16, h: 7 }]), { from: 2, side: -1 })
})

test('a lean that builds up stone by stone brings down the whole top of the cairn', () => {
  // each stone a little further right: fine one at a time, too much together
  const stack = [base, { x: 63, w: 20, h: 6 }, { x: 68, w: 20, h: 6 }, { x: 73, w: 20, h: 6 }, { x: 78, w: 20, h: 6 }]
  const fall = topples(stack)
  assert.ok(fall, 'it goes over')
  assert.equal(fall.side, 1)
  assert.ok(fall.from <= 2, 'from low down, where the weight above has drifted furthest')
})

test('a standing stack knows which edge it is nearest to going over, and how near', () => {
  const square = precarious([base, { x: 60, w: 20, h: 6, y: 12 }])
  assert.ok(square.ratio > 0.9, 'set square: nowhere near')
  const leaning = precarious([base, { x: 60, w: 20, h: 6, y: 12 }, { x: 66, w: 16, h: 6, y: 18 }])
  assert.equal(leaning.side, 1)
  assert.equal(leaning.from, 2)
  assert.ok(leaning.ratio < 0.3, `near the right edge (${leaning.ratio})`)
  assert.equal(precarious([base, { x: 60, w: 20, h: 6, y: 12 }, { x: 55, w: 16, h: 6, y: 18 }]).side, -1)
})

test("today's stones are the same for everyone", () => {
  assert.deepEqual(stoneFor('2026-12-09', 3), stoneFor('2026-12-09', 3))
  assert.notDeepEqual(stoneFor('2026-12-09', 3), stoneFor('2026-12-10', 3))
})

// ---- in play

function game() {
  const results = []
  const quiet = { play() {}, chime() {}, loop() {}, stopLoop() {} }
  const g = CAIRN.create({ sound: quiet, finish: (r) => results.push(r), day: '2026-12-09' })
  g.update(1 / 60, { pressed: true })
  const s = () => g.debug
  /** Drop the hanging stone so it lands centred at x (world), and let it land. */
  const dropAt = (x) => {
    const st = s()
    const top = st.stack[st.stack.length - 1]
    st.falling = { ...st.hanging, x, y: top.y + top.h + 0.5, vy: -20 }
    st.hanging = null
    for (let i = 0; i < 60 && s().falling; i += 1) g.update(1 / 60, {})
  }
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i += 1) g.update(1 / 60, {})
  }
  return { g, s, dropAt, run, results }
}

test('a stone set near an edge rocks toward it, then settles and stays', () => {
  const { s, dropAt, run } = game()
  dropAt(60)
  const first = s().stack[1]
  dropAt(first.x + first.w * 0.27) // well in, but near the right edge of what holds it
  assert.equal(s().stack.length, 3, 'it stood')
  assert.ok(s().rock, 'it rocks')
  assert.equal(s().rock.side, 1)
  run(2)
  assert.equal(s().rock, null, 'and settles')
  assert.equal(s().stack.length, 3)
})

test('a stone past the edge tips off over that edge and rolls away: a slip, not the end', () => {
  const { s, dropAt, run, results } = game()
  dropAt(60)
  const first = s().stack[1]
  dropAt(first.x - first.w * 0.5) // most of it hanging off the left
  assert.ok(s().tip, 'it tips')
  assert.equal(s().tip.side, -1)
  assert.equal(s().tip.slip, true)
  const edge = s().tip.px
  run(3)
  assert.equal(s().tip, null)
  assert.equal(s().stack.length, 2, 'the cairn is as it was')
  assert.equal(s().slips, 2)
  assert.ok(s().loose.some((b) => b.x < edge), 'the stone came down on the left')
  assert.ok(s().loose.every((b) => b.cy < 40), 'and lies low, on the shore')
  assert.equal(results.length, 0, 'the round goes on')
  assert.ok(s().hanging, 'with the next stone')
})

test('when the weight above goes past a lower edge, the top of the cairn goes over together, and the round ends once it has fallen', () => {
  const { s, dropAt, run, results } = game()
  dropAt(60)
  for (let i = 0; i < 4; i += 1) {
    const top = s().stack[s().stack.length - 1]
    if (s().tip) break
    dropAt(top.x + top.w * 0.22) // each a little further right
  }
  assert.ok(s().tip, 'it goes over')
  assert.equal(s().tip.side, 1)
  assert.ok(s().tip.stones.length >= 2, `more than one stone goes (${s().tip.stones.length})`)
  assert.equal(results.length, 0, 'not over yet: it is still falling')
  run(1)
  assert.equal(results.length, 0)
  run(3)
  assert.equal(results.length, 1, 'now it has fallen')
  assert.match(results[0].message, /^It went over at \d+\./)
})
