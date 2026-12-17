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

const { FIREFLY_JAR, kindsFor, paceOf, flashesOf } = await import('./fireflies.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

function game(seed = 'jar-test') {
  const ended = []
  const g = FIREFLY_JAR.create({ sound: quiet, finish: (r) => ended.push(r), day: '2026-12-16', storage: memory(), rng: seeded(seed) })
  g.update(DT, { ...blank(), held: true }) // begin
  g.update(DT, blank())
  return { g, s: () => g.debug, ended }
}

/**
 * Play for a while, answering every firefly as it waits: `answer(code)` gives the code to flash back
 * (the right one, unless a test says otherwise). Eyes are left alone.
 */
function play({ g, s }, seconds, answer = (code) => code) {
  const done = new Set()
  let plan = []
  for (let i = 0; i < seconds * 60 && !s().over; i += 1) {
    const now = s().callers.find((c) => c.state === 'waiting' && !c.eyes)
    if (now && !done.has(now)) {
      done.add(now)
      let at = s().t + 0.15
      for (const ch of answer(now.code)) {
        const hold = ch === 'L' ? 0.5 : 0.12
        plan.push({ down: at, up: at + hold })
        at += hold + 0.2
      }
    }
    while (plan.length && s().t >= plan[0].up) plan.shift()
    g.update(DT, { ...blank(), held: plan.length > 0 && s().t >= plan[0].down })
  }
}

test("tonight's codes are the same for everyone, and each kind has its own", () => {
  const kinds = kindsFor('2026-12-16')
  assert.deepEqual(kinds, kindsFor('2026-12-16'))
  assert.deepEqual(kinds.map((k) => k.code.length), [1, 1, 2, 2, 3, 3, 4])
  assert.deepEqual([kinds[0].code, kinds[1].code].sort(), ['L', 'S'], 'the first two: one short flash, one long')
  assert.equal(new Set(kinds.map((k) => k.code)).size, kinds.length)
  assert.notDeepEqual(kindsFor('2026-12-16'), kindsFor('2026-12-19'))
})

test('fireflies drift in glowing faintly before they call, and their flashes are never too short to see', () => {
  const run = game()
  play(run, 1.2, () => '')
  const c = run.s().callers[0]
  assert.ok(c, 'a firefly has come out')
  assert.ok(c.callAt - c.born >= 1.2 - 1e-9, 'it takes a moment to arrive before calling')
  for (const n of [0, 10, 30, 100]) {
    for (const k of kindsFor('2026-12-16')) for (const f of flashesOf(k.code, paceOf(n).tempo)) assert.ok(f.b - f.a >= 0.2 - 1e-9)
  }
})

test('answering each code well puts the firefly in the jar, and more kinds come out', () => {
  const run = game()
  play(run, 90)
  const s = run.s()
  assert.equal(s.over, false, 'a perfect answerer is still out at the pool')
  assert.ok(s.count >= 15, `${s.count} in the jar`)
  assert.equal(s.jar.reduce((a, b) => a + b, 0), s.count)
  assert.ok(s.introduced.size >= 5, `${s.introduced.size} kinds have called`)
  assert.equal(s.score, s.jar.reduce((sum, n, k) => sum + n * kindsFor('2026-12-16')[k].code.length, 0))
})

test('a wrong answer ends the night', () => {
  const run = game()
  play(run, 30, (code) => (code[0] === 'S' ? 'L' : 'S'))
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /didn’t know your light/)
  assert.match(run.ended[0].message, /jar stayed dark/)
})

test('no answer at all ends the night too', () => {
  const run = game()
  play(run, 30, () => '')
  assert.equal(run.ended.length, 1)
  assert.match(run.ended[0].message, /waited, then went out/)
})

test('answering the eyes turns the jar cold, but the night goes on', () => {
  const run = game()
  const { g, s } = run
  play(run, 6) // a few answered first
  const before = s().count
  // eyes in the dark, waiting, as if they'd just blinked their code
  s().callers = [{ eyes: true, x: 20, y: 60, born: s().t - 2, callAt: s().t - 1, code: 'S', flashes: flashesOf('S'), codeEnd: s().t - 0.8, state: 'ready' }]
  s().nextAt = Infinity
  g.update(DT, blank())
  assert.equal(s().callers[0].state, 'waiting')
  g.update(DT, { ...blank(), held: true })
  g.update(DT, blank())
  assert.equal(s().callers[0].state, 'gone')
  assert.equal(s().over, false)
  assert.equal(s().ending, null)
  assert.equal(s().count, before)
  play(run, 20)
  assert.ok(s().count > before, 'and the fireflies keep coming')
  play({ g, s }, 200, () => '')
  assert.equal(run.ended.at(-1).keepsake.cold, true, 'the jar glows cold blue')
})

test('later on, a second firefly calls while you are still answering the first', () => {
  let overlapped = false
  for (const seed of ['two-1', 'two-2', 'two-3']) {
    const run = game(seed)
    const done = new Set()
    let plan = []
    for (let i = 0; i < 200 * 60 && !run.s().over && !overlapped; i += 1) {
      const s = run.s()
      const now = s.callers.find((c) => c.state === 'waiting' && !c.eyes)
      if (now && !done.has(now)) {
        done.add(now)
        let at = s.t + 0.15
        for (const ch of now.code) {
          plan.push({ down: at, up: at + (ch === 'L' ? 0.5 : 0.12) })
          at += (ch === 'L' ? 0.5 : 0.12) + 0.2
        }
      }
      if (s.callers.some((c) => c.state === 'answering') && s.callers.some((c) => !c.eyes && c.state === 'calling')) overlapped = true
      while (plan.length && s.t >= plan[0].up) plan.shift()
      run.g.update(DT, { ...blank(), held: plan.length > 0 && s.t >= plan[0].down })
    }
  }
  assert.ok(overlapped)
})

test('pace: more kinds, less waiting, and the eyes from the seventh answer', () => {
  assert.equal(paceOf(0).kinds, 2)
  assert.equal(paceOf(0).eyes, 0)
  assert.ok(paceOf(6).eyes > 0)
  assert.ok(paceOf(30).wait < paceOf(0).wait)
  assert.equal(paceOf(0).overlap, 0)
  assert.ok(paceOf(20).overlap > 0)
})
