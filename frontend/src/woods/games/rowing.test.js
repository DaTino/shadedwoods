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

const { fogSight, fogThickness, inFog, NIGHT_ROWING } = await import('./rowing.js')

test('every lantern you gather lets you see further through fog, and fog banks look thinner', () => {
  for (let n = 0; n < 6; n += 1) {
    assert.ok(fogSight(n + 1) >= fogSight(n))
    assert.ok(fogThickness(n + 1) <= fogThickness(n))
  }
  assert.ok(fogSight(0) < 10, 'with none, only a little way')
  assert.ok(fogSight(5) > 25, 'with five, a good way')
  assert.ok(fogThickness(10) >= 0.3, 'but fog is always fog')
})

test('you know when you are in a fog bank', () => {
  const bank = { kind: 'fog', x: 0, z: 20, depth: 10, w: 5 }
  assert.equal(inFog([bank], 0, 25), bank)
  assert.equal(inFog([bank], 4.9, 21), bank)
  assert.equal(inFog([bank], 6, 25), null, 'beside it')
  assert.equal(inFog([bank], 0, 19), null, 'not yet')
  assert.equal(inFog([bank], 0, 31), null, 'through it')
})

function makeRand(seed) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

/** Row steadily for a while (never hitting anything: knocks don't count here). */
function row(seconds, seed = 4) {
  const game = NIGHT_ROWING.create({ sound: { loop() {}, stopLoop() {}, play() {}, chime() {} }, finish() {}, rng: makeRand(seed) })
  const s = game.debug
  const banks = new Map()
  let side = 'left'
  for (let i = 0; i < seconds * 60; i += 1) {
    const taps = new Set(i % 30 === 0 ? [(side = side === 'left' ? 'right' : 'left')] : [])
    game.update(1 / 60, { taps, pressed: false, pointer: null })
    s.knocks = 0
    s.oil = 100
    for (const t of s.things) if (t.kind === 'fog' && !banks.has(t)) banks.set(t, s.things.filter((o) => o.kind === 'lantern' && o.z >= t.z && o.z <= t.z + t.depth && Math.abs(o.x - t.x) <= t.w).length)
  }
  return { s, banks }
}

test('fog banks come with lanterns gathered in them', () => {
  const { banks } = row(120)
  assert.ok(banks.size >= 2, `fog banks out on the lake (${banks.size})`)
  for (const [bank, lanterns] of banks) assert.ok(lanterns >= 2, `a bank ${bank.w.toFixed(1)} wide holds ${lanterns} lanterns`)
})
