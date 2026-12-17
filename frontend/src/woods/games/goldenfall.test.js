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

const { fallFor, GOLDEN_FALL, LEVELS, levelOf } = await import('./goldenfall.js')

test('ten levels, each needing more of more gold, with more crimson, and acorns from the fourth', () => {
  assert.equal(LEVELS, 10)
  let last = null
  for (let n = 1; n <= LEVELS; n += 1) {
    const level = levelOf(n)
    assert.ok(level.need > 0 && level.need < level.gold, `level ${n} needs some, not all`)
    assert.equal(level.acorns > 0, n >= 4, `acorns in level ${n}`)
    if (last) {
      assert.ok(level.gold > last.gold && level.need > last.need, `level ${n} has more gold, and needs more`)
      assert.ok(level.crimson > last.crimson, `level ${n} has more crimson`)
      assert.ok(level.every < last.every, `level ${n} falls thicker`)
    }
    last = level
  }
})

test("a level lets down just its gold leaves, among the rest, the same for everyone today", () => {
  for (let n = 1; n <= LEVELS; n += 1) {
    const fall = fallFor('2026-12-15', n)
    const count = (type) => fall.filter((i) => i.type === type).length
    assert.equal(count('gold'), levelOf(n).gold)
    assert.ok(count('crimson') > 0)
    assert.equal(count('acorn') > 0, n >= 4)
    assert.ok(fall.every((item, i) => i === 0 || item.at >= fall[i - 1].at), 'in order of falling')
    assert.deepEqual(fallFor('2026-12-15', n), fall)
    assert.notDeepEqual(fallFor('2026-12-16', n), fall)
  }
  // and the share of crimson grows
  const crimson = (n) => fallFor('2026-12-15', n).filter((i) => i.type === 'crimson').length / fallFor('2026-12-15', n).length
  assert.ok(crimson(10) > crimson(5) && crimson(5) > crimson(1))
})

/** Play a round with a bot steering the basket; returns the finish ({score, message, keepsake}). */
function play(steer, seconds = 600) {
  let result = null
  const quiet = { play() {}, chime() {} }
  const game = GOLDEN_FALL.create({ sound: quiet, finish: (r) => (result = r), day: '2026-12-15', storage: null, rng: () => 0.9 })
  const s = () => game.debug
  const dt = 1 / 60
  game.update(dt, { pressed: true, pointer: { x: 80, active: true } })
  for (let i = 0; i < seconds * 60 && !result; i += 1) game.update(dt, { pointer: { x: steer(s()), active: true } })
  return { result, level: s().level }
}

test('standing still, you fail the first level, and hear how close you came', () => {
  const { result } = play(() => 140)
  assert.ok(result, 'the round ended')
  assert.match(result.message, /^Level 1: \d+ of the 8 gold leaves you needed\.$/)
})

test('chasing the gold and shying from the rest, you can clear levels', () => {
  // go for the gold leaf nearest the basket's height; keep clear of anything else about to land
  const { level } = play((s) => {
    const landing = s.items.filter((i) => i.y > 60).sort((a, b) => b.y - a.y)
    const gold = landing.find((i) => i.type === 'gold')
    return gold ? gold.x + Math.sin(gold.phase + gold.age * gold.freq) * gold.sway : s.x
  })
  assert.ok(level >= 3, `reached level ${level}`)
})
