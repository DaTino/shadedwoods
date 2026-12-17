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

const { A_NIGHT_IN_THE_RING, MOONS, NIGHTS, YEAR, NIGHT_HALF, DAYS_PER_MOON, SECONDS_PER_DAY, momentAt, nightsFor, judge } = await import('./ringnight.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const DT = 1 / 60
const press = () => ({ pressed: true, taps: new Set(['button']) })
const blank = () => ({ pressed: false, taps: new Set() })

function ring(seed = 'r') {
  const ended = []
  const g = A_NIGHT_IN_THE_RING.create({ sound: quiet, finish: (r) => ended.push(r), day: '2026-12-17', rng: seeded(seed) })
  return { g, s: () => g.debug, ended }
}
/** Play the five nights: player(s) decides each frame whether to step out. */
function play(game, player) {
  for (let i = 0; i < 60 * 600 && !game.ended.length; i += 1) game.g.update(DT, player(game.s()) ? press() : blank())
}

test('the ring’s year: twelve moons of four nights; a year on, the same moon, the same shape, and dark', () => {
  assert.equal(MOONS.length, 12)
  assert.equal(new Set(MOONS.map((m) => m.name)).size, 12)
  assert.equal(YEAR, 48)
  for (let d0 = 0; d0 < YEAR; d0 += 1) {
    const then = momentAt(d0, 0)
    const again = momentAt(d0, YEAR)
    assert.deepEqual([again.moon, again.phase, again.dark], [then.moon, then.phase, true])
    assert.equal(then.moon, Math.floor(d0 / DAYS_PER_MOON), 'you step in at midnight, inside its moon')
    // and at no other night of the year does it all match
    for (let t = 1; t < YEAR; t += 1) {
      const m = momentAt(d0, t)
      assert.ok(!(m.moon === then.moon && m.phase === then.phase), `day ${d0}, ${t} nights on`)
    }
  }
  assert.equal(momentAt(0, 0.5).dark, false, 'noon')
  assert.equal(momentAt(0, 0.9).dark, true, 'after dusk')
})

test('tonight’s five nights are the same for everyone, each under a different moon', () => {
  assert.deepEqual(nightsFor('2026-12-17'), nightsFor('2026-12-17'))
  assert.notDeepEqual(nightsFor('2026-12-17'), nightsFor('2026-12-18'))
  const nights = nightsFor('2026-12-17')
  assert.equal(nights.length, NIGHTS)
  assert.equal(new Set(nights.map((n) => n.moon)).size, NIGHTS)
  for (const n of nights) assert.equal(n.d0, n.moon * DAYS_PER_MOON + n.phase)
})

test('how close you came: the right night is perfect; by daylight, a night off, a moon off, years', () => {
  assert.equal(judge(YEAR).score, 100)
  assert.equal(judge(YEAR + NIGHT_HALF * 0.9).perfect, true)
  assert.match(judge(YEAR - 0.5).line, /daylight/)
  assert.match(judge(YEAR + 2).line, /2 nights too late/)
  assert.match(judge(YEAR - 1).line, /A night too soon/)
  assert.match(judge(YEAR - 8, 'Cold Moon').line, /2 moons too soon: you came out under the Cold Moon/)
  assert.equal(judge(YEAR - 20).score, 0)
  assert.match(judge(YEAR * 2.2).line, /Years had gone/)
  assert.ok(judge(YEAR - 0.5).score > judge(YEAR - 1).score && judge(YEAR - 1).score > judge(YEAR - 4).score)
})

test('stepping out on the night: all five home on time, and the dance quicker each night', () => {
  const game = ring()
  const lengths = []
  let start = 0
  play(game, (s) => {
    if (s.phase === 'dance' && s.days < 0.02) start = s.t
    if (s.phase === 'dance' && s.days >= YEAR) {
      lengths.push(s.t - start)
      return true
    }
    return false
  })
  assert.equal(game.ended.length, 1)
  const { score, keepsake, message } = game.ended[0]
  assert.equal(score, 500)
  assert.deepEqual(keepsake, { nights: [100, 100, 100, 100, 100], perfect: 5 })
  assert.match(message, /All five nights home on time/)
  for (let k = 1; k < lengths.length; k += 1) assert.ok(lengths[k] < lengths[k - 1], 'quicker each night')
  assert.ok(Math.abs(lengths[0] - YEAR * SECONDS_PER_DAY[0]) < 0.5)
})

test('stepping straight out (mashing it) loses the night; never stepping out, you dance on, and lose it too', () => {
  const mash = ring()
  play(mash, () => true)
  assert.equal(mash.ended[0].score, 0)
  const never = ring()
  play(never, () => false)
  assert.equal(never.ended.length, 1, 'the ring lets you go, in the end')
  assert.equal(never.ended[0].score, 0)
})

test('the status line keeps the night you came in on, and says when its moon comes round', () => {
  const { g, s } = ring()
  assert.match(g.status().message, /Night 1 of 5\. You step into the ring under the .+ Moon, (full|waning|dark|waxing)/)
  for (let i = 0; i < 60 * 4; i += 1) g.update(DT, blank())
  assert.equal(s().phase, 'dance')
  assert.match(g.status().message, /you came in under the/)
  s().days = YEAR - 1
  g.update(DT, blank())
  assert.match(g.status().message, /again…/)
})

test('the haunting: now and then, stepping out, your lantern is rusted through; never more than once a game', () => {
  let games = 0
  for (let seed = 0; seed < 12; seed += 1) {
    const game = ring(`h${seed}`)
    let rusted = 0
    let seen = false
    play(game, (s) => {
      if (s.phase === 'out' && s.out.rusted && !seen) {
        seen = true
        rusted += 1
      }
      if (s.phase !== 'out') seen = false
      return s.phase === 'dance' && s.days >= YEAR
    })
    assert.ok(rusted <= 1)
    if (rusted) games += 1
    assert.equal(game.ended[0].score, 500, 'and it changes nothing')
  }
  assert.ok(games >= 3 && games <= 10, `${games} of 12 games`)
})

test('it draws, every moon, by day and night; and the keepsake', () => {
  const { g, s } = ring()
  for (let i = 0; i < 60 * 4; i += 1) g.update(DT, blank())
  for (let d = 0; d < YEAR; d += 0.37) {
    s().days = d
    g.draw(fakeContext(), d)
  }
  A_NIGHT_IN_THE_RING.drawKeepsake(fakeContext(), { nights: [100, 60, 0, 100, 30], perfect: 2 }, 72, 48)
})
