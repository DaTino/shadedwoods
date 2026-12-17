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

const { OWLS_GLIDE, STRETCHES, GROUND, HOME_X, START_FEATHERS, PERCH_REACH, courseFor, seasonFor, reachOf } = await import('./owlglide.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const DT = 1 / 60
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const flapKey = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
const diveKey = () => ({ ...blank(), down: true, taps: new Set(['down']) })
const SUMMER = '2026-07-03'
const WINTER = '2026-12-17'

/** A night, with the woods cleared out of the way: put back only what a test needs. */
function night(day = SUMMER) {
  const ended = []
  const g = OWLS_GLIDE.create({ sound: quiet, finish: (r) => ended.push(r), day, rng: seeded('owl-test', day) })
  const s = g.debug
  s.wrong = null
  Object.assign(s.course, { pines: [], snags: [], boughs: [], clearings: [], mists: [], mice: [], fox: null })
  return { g, s, ended, run: (n, input = blank) => { for (let i = 0; i < n; i += 1) g.update(DT, input()) } }
}
const mouse = (x, extra = {}) => ({ x, ph: 0, t: 0, alert: 0, hide: 0, bolt: 0, caught: false, frozen: false, ...extra })
const at = (s, y) => Object.assign(s, { x: 0, off: 0, y, vy: 0 }) // (the owl at x HOME_X, this high)

test('the season follows the woods’ day', () => {
  assert.equal(seasonFor('2026-12-17'), 'winter')
  assert.equal(seasonFor('2026-02-28'), 'winter')
  assert.equal(seasonFor('2026-04-10'), 'spring')
  assert.equal(seasonFor('2026-07-03'), 'summer')
  assert.equal(seasonFor('2026-10-09'), 'autumn')
})

test('tonight’s stretches: the same for everyone, each ending at a snag, harder as they go', () => {
  assert.deepEqual(courseFor(WINTER, 3), courseFor(WINTER, 3))
  assert.notDeepEqual(courseFor(WINTER, 3), courseFor('2026-12-18', 3))
  for (let d = 1; d <= 60; d += 1) {
    for (let n = 0; n < STRETCHES.length; n += 1) {
      const c = courseFor(`2026-${String(1 + (d % 12)).padStart(2, '0')}-${String(1 + (d % 28)).padStart(2, '0')}`, n)
      assert.equal(c.perch.x, STRETCHES[n].length)
      assert.ok(c.mice.length >= 8)
      const things = [...c.pines, ...c.snags, ...c.boughs.flatMap((b) => [{ x: b.x }, { x: b.x + b.w }])]
      for (const t of things) {
        assert.ok(t.x >= 150 && t.x <= c.length - 130, 'clear air after a perch, and on the way in to the next')
        for (const k of c.clearings) assert.ok(t.x <= k.x0 - 12 || t.x >= k.x1 + 12, 'nothing standing in the clearing')
      }
      if (n === 0) assert.equal(c.snags.length + c.boughs.length, 0, 'the first stretch: only pines')
      assert.equal(!!c.fox, !!STRETCHES[n].fox)
      assert.equal(c.clearings.length > 0, !!STRETCHES[n].clearing)
      assert.equal(c.mists.length > 0, !!STRETCHES[n].mist)
    }
  }
})

test('when a mouse is in reach, the owl looks at it, and ↓ swoops onto it: a mouse, and strength back', () => {
  const { s, run } = night()
  at(s, 50)
  s.course.mice.push(mouse(HOME_X + 40))
  run(1)
  assert.equal(s.aim, s.course.mice[0], 'it looks at the mouse')
  run(1, diveKey)
  assert.ok(s.swoop, 'and swoops')
  for (let i = 0; i < 60 && s.swoop; i += 1) run(1)
  assert.equal(s.mice, 1)
  assert.equal(s.feathers, START_FEATHERS + 2)
  assert.ok(s.vy < -80, 'and climbs away with it')
  run(90)
  assert.ok(s.y < 70, 'back up near where it dropped from')
})

test('out of reach (too far ahead, or behind, or a trunk between) it doesn’t look, and ↓ only drops you lower', () => {
  const { s, run } = night()
  at(s, 50)
  s.course.mice.push(mouse(HOME_X + reachOf(50) + 10), mouse(HOME_X - 6))
  run(1)
  assert.equal(s.aim, null)
  run(1, diveKey)
  assert.equal(s.swoop, null)
  assert.ok(s.vy > 30, 'a stoop')
  const b = night()
  at(b.s, 50)
  b.s.course.mice.push(mouse(HOME_X + 40))
  b.s.course.pines.push({ x: HOME_X + 25, top: 80 })
  b.run(1)
  assert.equal(b.s.aim, null)
})

test('a flap costs a feather and lifts you; the mice nearby hear it, and a swoop at one that’s listening misses', () => {
  const { s, run } = night()
  at(s, 60)
  s.course.mice.push(mouse(HOME_X + 30), mouse(HOME_X + 150))
  run(1, flapKey)
  assert.equal(s.feathers, START_FEATHERS - 1)
  assert.ok(s.vy < -20)
  assert.ok(s.course.mice[0].alert > 0, 'it heard')
  assert.equal(s.course.mice[1].alert, 0, 'too far off to hear')
  // it's up on its hind legs, listening; swoop anyway
  s.y = 60
  s.vy = 0
  run(1)
  assert.equal(s.aim, s.course.mice[0])
  run(1, diveKey)
  run(60)
  assert.equal(s.mice, 0, 'it ran')
  assert.match(g(s), /heard you/)
})
const g = (s) => s.message

test('no strength left: a flap hardly lifts you', () => {
  const { s, run } = night()
  at(s, 50)
  s.feathers = 0
  run(1, flapKey)
  assert.equal(s.feathers, 0)
  assert.ok(s.vy > -10)
})

test('in the moonlit clearing, flying low, your shadow sends the mice it crosses running; high, it doesn’t', () => {
  const low = night()
  at(low.s, 70)
  low.s.course.clearings.push({ x0: 0, x1: 400 })
  const shadowLow = HOME_X + (GROUND - 70) * 0.3
  low.s.course.mice.push(mouse(shadowLow + 1))
  low.run(1)
  assert.ok(low.s.course.mice[0].bolt > 0)
  const high = night()
  at(high.s, 30)
  high.s.course.clearings.push({ x0: 0, x1: 400 })
  high.s.course.mice.push(mouse(HOME_X + (GROUND - 30) * 0.3 + 1))
  high.run(1)
  assert.equal(high.s.course.mice[0].bolt, 0)
})

test('a fox hunting the same bracken: swoop at its mouse and it snaps, a feather lost', () => {
  const { s, run } = night()
  at(s, 50)
  s.course.fox = { x0: HOME_X + 34, x1: HOME_X + 34, ph: 0 }
  s.course.mice.push(mouse(HOME_X + 40))
  run(1)
  run(1, diveKey)
  run(60)
  assert.equal(s.mice, 0)
  assert.equal(s.feathers, START_FEATHERS - 1)
  assert.equal(s.course.mice[0].caught, true, 'the fox has it')
})

test('under the snow (and in mist) the mice are heard, not seen; one that heard you goes still, and can’t be found', () => {
  const { s, run } = night(WINTER)
  at(s, 50)
  s.course.mice.push(mouse(HOME_X + 40))
  run(1)
  assert.equal(s.aim, s.course.mice[0], 'you can hear it running under the snow')
  s.course.mice[0].alert = 1
  run(1)
  assert.equal(s.aim, null, 'it went still')
  const mist = night()
  at(mist.s, 50)
  mist.s.course.mists.push({ x0: 0, x1: 400 })
  mist.s.course.mice.push(mouse(HOME_X + 40, { alert: 1 }))
  mist.run(1)
  assert.equal(mist.s.aim, null)
})

test('the snag at a stretch’s end: come in high enough and you land and rest, then fly on; too low, and the night ends', () => {
  const { s, run } = night()
  const c = s.course
  Object.assign(s, { x: c.perch.x - HOME_X - 2, off: 0, y: c.perch.top + PERCH_REACH - 4, vy: 0 })
  run(3)
  assert.equal(s.phase, 'perch')
  assert.equal(s.perches, 1)
  run(5, flapKey)
  assert.equal(s.phase, 'perch', '(a moment’s rest first)')
  run(40)
  run(1, flapKey)
  assert.equal(s.phase, 'fly')
  assert.equal(s.n, 1)
  assert.equal(s.feathers >= START_FEATHERS, true, 'strength enough to start')
  const low = night()
  const lc = low.s.course
  Object.assign(low.s, { x: lc.perch.x - HOME_X - 2, off: 0, y: lc.perch.top + PERCH_REACH + 10, vy: 0 })
  low.run(3)
  assert.equal(low.s.phase, 'over')
  low.run(200)
  assert.equal(low.ended.length, 1)
  assert.equal(low.ended[0].keepsake.dawn, false)
})

test('the last snag is at first light: the night ends there, and it counts', () => {
  const { g: game, s, ended, run } = night()
  s.n = STRETCHES.length - 1
  s.course = courseFor(SUMMER, s.n)
  Object.assign(s.course, { pines: [], snags: [], boughs: [], clearings: [], mists: [], mice: [], fox: null })
  Object.assign(s, { perches: 5, mice: 12, x: s.course.perch.x - HOME_X - 2, off: 0, y: s.course.perch.top, vy: 0 })
  run(3)
  assert.equal(s.phase, 'dawn')
  run(60 * 4)
  assert.equal(ended.length, 1)
  assert.deepEqual(ended[0].keepsake, { perches: 6, mice: 12, dawn: true, season: 'summer' })
  assert.equal(ended[0].score, 12 * 50 + 6 * 100 + 200)
  assert.equal(game.status().over, true)
})

test('the haunting: once in the night, over the clearing, the shadow below isn’t yours; and it scares nothing', () => {
  const { s, run } = night()
  at(s, 70)
  s.wrong = { n: 0, at: 0.3, done: false }
  s.course.clearings.push({ x0: 60, x1: 260 })
  let seen = 0
  let bolted = 0
  for (let i = 0; i < 60 * 4; i += 1) {
    s.y = 70
    s.vy = 0
    s.course.mice = [mouse(s.x + HOME_X + (GROUND - 70) * 0.3 + 1)]
    run(1)
    if (s.wrongT > 0) {
      seen += 1
      if (s.course.mice[0].bolt > 0) bolted += 1
    }
  }
  assert.ok(seen > 60, 'there for a moment')
  assert.ok(seen < 60 * 2, 'and gone')
  assert.equal(bolted, 0)
  assert.equal(s.wrong.done, true)
})

// An owl that flies carefully: over the trees, under the boughs, swoops when it's safe, lands on the snags.
function pilot(s) {
  if (s.phase === 'perch') return s.restT > 1 ? flapKey() : blank()
  if (s.phase !== 'fly' || s.swoop) return blank()
  const c = s.course
  const o = s.x + HOME_X + s.off
  const things = [
    ...c.pines.map((p) => ({ x0: p.x - 12, x1: p.x + 10, over: p.top - 7 })),
    ...c.snags.map((n) => ({ x0: n.x - 4, x1: n.x + 3, over: n.top - 6 })),
    ...c.boughs.map((b) => ({ x0: b.x - 3, x1: b.x + b.w + 2, under: b.low + 7 })),
    { x0: c.perch.x - 100, x1: c.perch.x + 4, over: c.perch.top + 8 },
  ]
    .filter((t) => t.x1 > o && t.x0 < o + 130)
    .sort((a, b) => a.x0 - b.x0)
  let hi = 52
  let lo = 18
  const [next, then] = things
  if (next?.over !== undefined) hi = Math.min(hi, next.over)
  if (next?.under !== undefined) lo = Math.max(lo, next.under)
  if (next?.under !== undefined && then?.over !== undefined && o > next.x0 + 6) hi = Math.min(hi, Math.max(lo + 2, then.over))
  if (s.aim && s.feathers < 8 && s.aim.alert <= 0 && s.aim.x < c.perch.x - 150) {
    const m = s.aim
    const risky = [...c.pines, ...c.snags].some((t) => t.x > m.x - 4 && t.x < m.x + 60) || c.boughs.some((b) => b.x < m.x + 70 && b.x + b.w > m.x - 10)
    if (!risky) return diveKey()
  }
  if (s.y > hi - 3 && s.vy > -18 && s.feathers > 0 && !(next?.under !== undefined && o > next.x0 - 4 && o < next.x1 && s.y < lo + 6)) return flapKey()
  if (s.y < lo && next?.under !== undefined && next.x0 - o < 60) return diveKey()
  return blank()
}

test('a careful owl can hunt the night through to first light, in every season', () => {
  const days = ['2026-12-18', '2026-04-11', '2026-07-02', '2026-07-03', '2026-10-09', '2026-10-10', '2026-01-05', '2026-11-30']
  let dawns = 0
  for (const day of days) {
    let result = null
    const game = OWLS_GLIDE.create({ sound: quiet, finish: (r) => (result = r), day, rng: seeded('n', day) })
    for (let i = 0; i < 60 * 400 && !result; i += 1) game.update(DT, pilot(game.debug))
    assert.ok(result, `${day}: the night ends`)
    assert.ok(result.keepsake.perches >= 1, `${day}: the first snag, at least`)
    if (result.keepsake.dawn) dawns += 1
  }
  assert.ok(dawns >= 4, `${dawns} of ${days.length} nights to first light`)
})

test('the keepsake draws, new pages and old', () => {
  OWLS_GLIDE.drawKeepsake(fakeContext(), { perches: 4, mice: 9, dawn: false, season: 'winter' }, 72, 48)
  OWLS_GLIDE.drawKeepsake(fakeContext(), { perches: 6, mice: 20, dawn: true }, 72, 48)
  OWLS_GLIDE.drawKeepsake(fakeContext(), { marks: [120, 300], d: 400 }, 72, 48)
})
