import assert from 'node:assert/strict'
import { test } from 'node:test'

const fakeContext = () =>
  new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : key === 'createImageData' ? (w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }) : () => {}),
      set: (target, key, value) => ((target[key] = value), true),
    },
  )
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: fakeContext }) }

const { THE_BELL_ROPE, tuneFor, starsFor, rateOf, BELLS, KEY_CODES } = await import('./bellrope.js')
const { recordRound } = await import('./journal.js')

const DT = 1 / 60
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), keys: new Set(), pointer: null })
const keyed = (code) => ({ ...blank(), keys: new Set([code]) })
const memory = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}
function listen() {
  const heard = []
  return { heard, sound: { loop() {}, stopLoop() {}, chime() {}, play: (name, o = {}) => heard.push({ name, ...o }) } }
}
function sit({ day = '2026-12-17', storage = memory(), rng = () => 0.5 } = {}) {
  const ear = listen()
  const ended = []
  const g = THE_BELL_ROPE.create({ sound: ear.sound, finish: (r) => ended.push(r), day, storage, rng })
  return { g, ear, ended, s: () => g.debug }
}
const playTune = (b, tune) => tune.forEach((k) => b.g.update(DT, keyed(KEY_CODES[k][0])))

test('tonight’s tune: five to seven bells, beginning on the chord and coming home; the same for everyone', () => {
  for (let d = 1; d <= 40; d += 1) {
    const tune = tuneFor(`2027-01-${d}`)
    assert.ok(tune.length >= 5 && tune.length <= 7)
    assert.ok(tune.every((k) => Number.isInteger(k) && k >= 0 && k < BELLS))
    assert.ok([0, 2, 4].includes(tune[0]) && [0, 4, 7].includes(tune[tune.length - 1]))
  }
  assert.deepEqual(tuneFor('2026-12-17'), tuneFor('2026-12-17'))
  const all = new Set(Array.from({ length: 40 }, (_, d) => tuneFor(`2027-02-${d}`).join()))
  assert.ok(all.size > 30, 'a different tune most nights')
})

test('its stars sit on their bells’ lines, left to right', () => {
  const tune = tuneFor('2026-12-17')
  const stars = starsFor('2026-12-17', tune)
  stars.forEach((st, i) => {
    assert.equal(st.k, tune[i])
    if (i) assert.ok(st.x > stars[i - 1].x)
  })
  const heights = new Map(stars.map((st) => [st.k, st.y]))
  stars.forEach((st) => assert.equal(st.y, heights.get(st.k)), 'one height to a bell')
})

test('each bell its own note: a scale, C to C, on the one recording', () => {
  assert.equal(rateOf(0), 1)
  assert.ok(Math.abs(rateOf(7) - 2) < 1e-9)
  for (let k = 1; k < BELLS; k += 1) assert.ok(rateOf(k) > rateOf(k - 1))
})

test('the keys, the levers (tapped), and ← → with Space all ring the bells', () => {
  const b = sit()
  b.g.update(DT, keyed('Digit3'))
  b.g.update(DT, keyed('KeyM'))
  b.g.update(DT, { ...blank(), pressed: true, pointer: { x: 20 + 5 * 17, y: 105 } })
  b.g.update(DT, { ...blank(), taps: new Set(['right']) })
  b.g.update(DT, { ...blank(), pressed: true, taps: new Set(['button']) })
  const rates = b.ear.heard.filter((h) => h.name === 'bell').map((h) => h.rate)
  assert.deepEqual(rates, [rateOf(2), rateOf(6), rateOf(5), rateOf(6)])
})

test('play what you like: it never ends by itself, and nothing’s wrong', () => {
  const b = sit()
  for (let i = 0; i < 60 * 200; i += 1) b.g.update(DT, i % 20 === 0 ? keyed(KEY_CODES[(i / 20) % 3 === 0 ? 1 : 3][0]) : blank())
  assert.equal(b.ended.length, 0)
})

test('the stars light as you play the tune’s beginning; a wrong bell, and they go out', () => {
  const b = sit()
  const tune = b.s().tune
  playTune(b, tune.slice(0, 3))
  assert.equal(b.s().lit, 3)
  const wrong = (tune[3] + 3) % BELLS === tune[0] ? (tune[3] + 4) % BELLS : (tune[3] + 3) % BELLS
  b.g.update(DT, keyed(KEY_CODES[wrong][0]))
  assert.equal(b.s().lit, 0)
})

test('the whole tune: every bell peals, and it goes in your journal (with the ones you’d found before)', () => {
  const storage = memory()
  recordRound('bellrope', { day: '2026-12-16', score: 100, keepsake: { tunes: [{ day: '2026-12-16', notes: tuneFor('2026-12-16') }] } }, storage)
  const b = sit({ storage })
  // a few notes first, then the tune: it's the last notes that count
  playTune(b, [7, 7])
  playTune(b, b.s().tune)
  assert.ok(b.s().pealed)
  const peal = b.ear.heard.filter((h) => h.name === 'bell' && h.delay > 0)
  assert.ok(peal.length >= 16, 'the bells ring out')
  for (let i = 0; i < 60 * 10 && !b.ended.length; i += 1) b.g.update(DT, blank())
  assert.equal(b.ended.length, 1)
  const { score, keepsake } = b.ended[0]
  assert.equal(keepsake.tunes.length, 2)
  assert.equal(score, 200)
  assert.deepEqual(keepsake.tunes[1], { day: '2026-12-17', notes: tuneFor('2026-12-17') })
  assert.equal(THE_BELL_ROPE.showScore(score), '2 tunes found')
})

test('sometimes, after the peal, the tune comes once more from far off, faint; and it changes nothing', () => {
  for (const [rng, far] of [[() => 0.1, true], [() => 0.9, false]]) {
    const b = sit({ rng })
    playTune(b, b.s().tune)
    const faint = b.ear.heard.filter((h) => h.name === 'bell' && h.volume < 0.1 && h.delay >= 12)
    assert.equal(faint.length, far ? b.s().tune.length : 0)
    if (far) assert.deepEqual(faint.map((h) => Math.round(Math.log2(h.rate / 0.98) * 12)), b.s().tune.map((k) => [0, 2, 4, 5, 7, 9, 11, 12][k]))
    for (let i = 0; i < 60 * 10 && !b.ended.length; i += 1) b.g.update(DT, blank())
    assert.equal(b.ended[0].keepsake.tunes.length, 1)
  }
})

test('the keepsake: the tunes found, as stars on staves (old pages too)', () => {
  THE_BELL_ROPE.drawKeepsake(fakeContext(), { tunes: [{ day: '2026-12-17', notes: [0, 2, 4, 2, 0] }] }, 72, 48)
  THE_BELL_ROPE.drawKeepsake(fakeContext(), { height: 12, won: true }, 72, 48)
  THE_BELL_ROPE.drawKeepsake(fakeContext(), {}, 72, 48)
  assert.deepEqual(THE_BELL_ROPE.keepsakeLines({ tunes: [{ day: '2026-12-17', notes: [0, 1, 2, 3, 4] }] }), ['2026-12-17: 5 notes'])
})
