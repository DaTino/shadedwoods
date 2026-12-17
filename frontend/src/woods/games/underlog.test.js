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

const { UNDER_THE_LOG, TINY, BOSS, LIVES, BOSS_EVERY, FASTER_EVERY, tempoAfter } = await import('./underlog.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const tap = (x, y) => ({ ...blank(), pressed: true, pointer: { x, y, active: true } })
const space = () => ({ ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) })
const arrow = (d) => ({ ...blank(), [d]: true, taps: new Set([d]) })

/** How to win each tiny game, frame by frame, knowing what's going on in it. */
const WIN = {
  roll: (m, i) => (i % 3 === 0 ? space() : blank()),
  cup: (m) => tap(m.eft.x, m.eft.y),
  count: (m) => (m.t < m.show ? blank() : tap(...(() => { const b = TINY.count.box(m, m.choices.indexOf(m.n)); return [b.x + 4, b.y + 4] })())),
  find: (m) => tap(m.at.x, m.at.y),
  ease: (m) => (m.slug.x - 3 < 120 && m.gap <= 5 ? blank() : { ...blank(), held: true, space: true }),
  hush: () => blank(),
  rightit: (m, i, ctx) => {
    const tilt = TINY.rightit.tilt(m, ctx)
    return Math.abs(tilt) > 0.6 ? arrow(tilt < 0 ? 'left' : 'right') : blank()
  },
  moss: (m) => (m.hand.x === m.bare.x + 5 && m.hand.y === m.bare.y + 3 ? space() : { ...blank(), touching: true, pointer: { x: m.bare.x + 5, y: m.bare.y + 3, active: true } }),
  jump: (m, i, ctx) => (m.y === 0 && m.beetles.some((b) => b.x - 40 > 4 && b.x - 40 < 22 * ctx.tempo) ? space() : blank()),
}

function play(key, tempo, strategy, seed = 'tiny') {
  const found = new Set()
  const ctx = { rng: seeded(seed, key, tempo), sound: quiet, tempo, bosses: 0, intro: false, found: (k) => found.add(k), say() {}, figure: () => false }
  const game = TINY[key]
  const m = game.setup(ctx)
  for (let i = 0; i < (game.time / tempo) * 60; i += 1) {
    const r = game.update(m, DT, strategy(m, i, ctx), ctx)
    if (r) {
      if (r === 'win') game.onWin?.(ctx)
      return { result: r, found }
    }
  }
  if (game.timeout === 'win') game.onWin?.(ctx)
  return { result: game.timeout, found }
}

for (const key of Object.keys(TINY)) {
  test(`${TINY[key].word}: won by doing the right thing, at the start and at full speed`, () => {
    for (const tempo of [1, tempoAfter(1000)]) {
      for (const seed of ['a', 'b', 'c']) assert.equal(play(key, tempo, WIN[key], seed).result, 'win', `${key} at ${tempo}x (${seed})`)
    }
  })
}

test('and lost by doing nothing (or, for HUSH!, by doing anything)', () => {
  for (const key of Object.keys(TINY)) {
    if (key === 'hush') continue
    assert.equal(play(key, 1, () => blank()).result, 'lose', key)
  }
  assert.equal(play('hush', 1, () => space()).result, 'lose')
  assert.equal(play('hush', 1, (m, i) => (i === 20 ? arrow('left') : blank())).result, 'lose')
})

test('CUP! is lost by grabbing (holding), however well aimed', () => {
  assert.equal(play('cup', 1, (m) => ({ ...tap(m.eft.x, m.eft.y), pressed: false, held: true, touching: true })).result, 'lose')
})

test('COUNT! is lost by picking the wrong number', () => {
  const wrong = (m) => (m.t < m.show ? blank() : tap(...(() => { const b = TINY.count.box(m, m.choices.findIndex((v) => v !== m.n)); return [b.x + 4, b.y + 4] })()))
  assert.equal(play('count', 1, wrong).result, 'lose')
})

test('EASE IT DOWN! is lost by letting the log down on the slug', () => {
  assert.equal(play('ease', 1, () => ({ ...blank(), held: true })).result, 'lose')
})

test('RIGHT IT! is lost by pressing the wrong way', () => {
  const wrong = (m, i, ctx) => {
    const tilt = TINY.rightit.tilt(m, ctx)
    return Math.abs(tilt) > 0.6 ? arrow(tilt < 0 ? 'right' : 'left') : blank()
  }
  assert.equal(play('rightit', 1, wrong).result, 'lose')
})

test('the things you meet go in the field guide', () => {
  assert.ok(play('cup', 1, WIN.cup).found.has('eft'))
  assert.ok(play('find', 1, WIN.find).found.has('salamander'))
  assert.ok(play('hush', 1, WIN.hush).found.has('frog'))
  assert.ok(play('jump', 1, WIN.jump).found.has('cricket'))
})

test('faster every four, never past twice as fast', () => {
  assert.equal(tempoAfter(0), 1)
  assert.equal(tempoAfter(FASTER_EVERY - 1), 1)
  assert.ok(tempoAfter(FASTER_EVERY) > 1)
  assert.equal(tempoAfter(1000), 2)
})

// ---- the whole rush ----

function rush(seed = 'run') {
  const ended = []
  const g = UNDER_THE_LOG.create({ sound: quiet, finish: (r) => ended.push(r), rng: seeded(seed) })
  return { g, s: () => g.debug, ended }
}
/** Play the rush: win (knowing the trick) or lose each game as `win(key, n)` says. */
function playRush(run, win, games = 30) {
  const { g, s } = run
  let n = 0
  let i = 0
  let key = null
  for (let f = 0; f < 60 * 400 && !run.ended.length && n < games; f += 1) {
    const st = s()
    if (st.phase === 'play' && st.key !== key) {
      key = st.key
      n += 1
      i = 0
    }
    if (st.phase === 'result') key = null
    let input = blank()
    if (st.phase === 'play') {
      const ctx = { tempo: tempoAfter(st.cleared), intro: false }
      if (!win(st.key, n)) input = st.key === 'hush' ? space() : blank()
      else if (st.key === 'boss') {
        const c = st.m.critters.find((k) => !k.gone)
        input = c ? tap(c.x, c.y) : blank()
      } else input = WIN[st.key](st.m, i, st.key === 'boss' ? { tempo: 1 } : ctx)
      i += 1
    }
    g.update(DT, input)
  }
}

test('miss four and the run is over', () => {
  const run = rush()
  playRush(run, () => false)
  assert.equal(run.ended.length, 1)
  assert.equal(run.s().lives, 0)
  assert.equal(run.s().cleared, 0)
})

test('every eighth is the boss; clearing it gives a life back', () => {
  const run = rush('boss')
  let lost = false
  // lose the first one, then win everything
  playRush(run, (key, n) => {
    if (n === 1) return false
    return true
  }, 11)
  const s = run.s()
  assert.equal(s.lives, LIVES, 'the life lost was given back by the boss')
  assert.ok(s.bosses >= 1)
  assert.ok(s.cleared >= BOSS_EVERY)
  assert.ok(!lost)
})

test('the boss is lost if more than a couple get away', () => {
  const found = new Set()
  const ctx = { rng: seeded('boss-lose'), sound: quiet, tempo: 1, bosses: 0, intro: false, found: (k) => found.add(k), say() {}, figure: () => false }
  const m = BOSS.setup(ctx)
  let r
  for (let i = 0; i < 60 * BOSS.time && !r; i += 1) r = BOSS.update(m, DT, blank(), ctx)
  assert.equal(r ?? BOSS.timeout, 'lose')
})

test('the carved figure is under the log once at most, and gone the next time', () => {
  let seen = 0
  for (const seed of ['f1', 'f2', 'f3', 'f4', 'f5', 'f6']) {
    const run = rush(seed)
    const shows = []
    const { g, s } = run
    for (let f = 0; f < 60 * 300 && !run.ended.length; f += 1) {
      const st = s()
      if ((st.key === 'roll' || st.key === 'boss') && st.phase === 'intro' && st.t === 0) shows.push(!!st.m.figure)
      let input = blank()
      if (st.phase === 'play') input = st.key === 'boss' ? (() => { const c = st.m.critters.find((k) => !k.gone); return c ? tap(c.x, c.y) : blank() })() : WIN[st.key](st.m, f, { tempo: tempoAfter(st.cleared) })
      g.update(DT, input)
      if (st.cleared > 20) break
    }
    const n = shows.filter(Boolean).length
    assert.ok(n <= 1)
    seen += n
  }
  assert.ok(seen >= 1, 'it turns up for someone')
})

test('Space, with the mouse resting off to one side, doesn’t pull your hand to it', () => {
  const ctx = { rng: seeded('space'), sound: quiet, tempo: 1, bosses: 0, intro: false, found() {}, say() {}, figure: () => false }
  const m = TINY.find.setup(ctx)
  const at = { ...m.hand }
  TINY.find.update(m, DT, { ...blank(), pointer: { x: 150, y: 20, active: true } }, ctx) // the mouse resting
  TINY.find.update(m, DT, { ...space(), pointer: { x: 150, y: 20, active: true } }, ctx)
  assert.deepEqual(m.hand, at)
})
