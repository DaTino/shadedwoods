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

const { WIND_UNCOVERS, CALM, FOREST, FLOODS, settle, shoreProfile, stormOf } = await import('./windsand.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const DT = 1 / 60
const total = (h) => h.reduce((a, b) => a + b, 0)

function game(seed = 'shore') {
  const ended = []
  const g = WIND_UNCOVERS.create({ sound: quiet, finish: (r) => ended.push(r), day: '2026-12-16', rng: seeded(seed) })
  return { g, s: () => g.debug, ended }
}
const run = (g, seconds, input = blank) => {
  for (let i = 0; i < seconds * 60; i += 1) g.update(DT, input())
}

test('sand slumps to its own slope, and none is lost doing it', () => {
  const h = Array.from({ length: 60 }, (_, i) => (i === 30 ? 40 : 10))
  const before = total(h)
  for (let k = 0; k < 400; k += 1) settle(h)
  assert.ok(Math.abs(total(h) - before) < 1e-6)
  for (let i = 0; i < h.length - 1; i += 1) assert.ok(Math.abs(h[i] - h[i + 1]) <= 0.75, `column ${i}`)
})

test('grass, and a log, let sand stand steeper', () => {
  const plain = Array.from({ length: 40 }, (_, i) => (i === 20 ? 30 : 10))
  const grassy = plain.slice()
  const logged = plain.slice()
  for (let k = 0; k < 300; k += 1) {
    settle(plain)
    settle(grassy, { grass: grassy.map(() => 1) })
    settle(logged, { logs: [{ x: 20, w: 12 }] })
  }
  assert.ok(Math.max(...grassy) > Math.max(...plain) + 1)
  assert.ok(Math.max(...logged) > Math.max(...plain) + 1)
})

test('storms come in higher each time, with less calm before them', () => {
  for (let k = 2; k <= 10; k += 1) {
    assert.ok(stormOf(k).surge > stormOf(k - 1).surge)
    assert.ok(stormOf(k).calm <= stormOf(k - 1).calm)
  }
  assert.ok(stormOf(1).surge > CALM)
})

test('the wind gathers sand and lets it fall, and none is lost on the way', () => {
  const { g, s } = game()
  Object.assign(s().wind, { x: 70 })
  s().st.calm = 999 // no storm, and nothing from the lake, while we weigh it
  const lake = s().h.slice(0, 60)
  const before = total(s().h.slice(60))
  run(g, 0.8, () => ({ ...blank(), held: true }))
  assert.ok(s().wind.load > 20)
  run(g, 0.5, () => ({ ...blank(), held: true, right: true }))
  g.update(DT, blank()) // let go
  assert.equal(s().wind.load, 0)
  s().h.splice(0, 60, ...lake.map((v, i) => s().h[i]))
  const after = total(s().h.slice(60))
  assert.ok(Math.abs(after - before) < 25, `${before.toFixed(0)} → ${after.toFixed(0)}`)
})

test('beach grass sprouts on sand left alone, and gathering tears it up', () => {
  const { g, s } = game()
  run(g, 10)
  assert.ok(s().grass[100] > 0.8, 'grass on the dune')
  s().wind.x = 100
  run(g, 0.3, () => ({ ...blank(), held: true }))
  assert.equal(s().grass[100], 0)
})

test('driftwood catches sand you carry over it', () => {
  const { g, s } = game()
  s().logs = [{ x: 90, w: 12 }]
  s().wind.x = 60
  s().wind.load = 60 // full: carrying, not gathering
  const before = s().h[96] + s().h[97] + s().h[98] + s().h[99]
  run(g, 1, () => ({ ...blank(), held: true, right: true }))
  const after = s().h[96] + s().h[97] + s().h[98] + s().h[99]
  assert.ok(after - before > 3, `${(after - before).toFixed(1)} caught behind the log`)
})

test('take the sand off something buried, above the water, and it is yours', () => {
  const { g, s } = game()
  s().items = [{ kind: 'petoskey', x: 70, y: s().h[70] - 3, depth: 3, found: 0 }]
  s().wind.x = 70
  run(g, 2, () => ({ ...blank(), held: true }))
  assert.equal(s().found.petoskey, 1)
  assert.equal(s().score, 30)
})

test('a low dune lets the lake into the forest; three floods and the round is over', () => {
  const { g, s, ended } = game()
  for (let k = 1; k <= FLOODS; k += 1) {
    s().phaseT = s().st.calm // the storm comes now
    run(g, 17)
    assert.equal(s().floods, k)
  }
  assert.equal(ended.length, 1)
  assert.match(ended[0].message, /third time/)
})

test('a tall, grassy dune holds the first storm', () => {
  const { g, s } = game()
  for (let i = 60; i < FOREST; i += 1) s().h[i] = Math.max(s().h[i], 40 - Math.abs(i - 100) * 0.6)
  s().grass = s().h.map(() => 1)
  s().phaseT = s().st.calm
  run(g, 17)
  assert.equal(s().floods, 0)
  assert.equal(s().held, 1)
  assert.equal(s().score, 100)
})

test('a sensible builder holds several storms; doing nothing holds none', () => {
  const play = () => {
    let plan = 'gather'
    let from = null
    let sweep = 0
    let k = 0
    const site = 104
    return (s) => {
      if (s.phase === 'calm' && s.phaseT > s.st.calm - 8) return {} // leave it, and let the grass take
      if (plan === 'gather') {
        if (from == null) {
          let best = null
          for (let x = 30; x < FOREST; x += 2) {
            if (Math.abs(x - site) < 20) continue
            const spare = s.h[x] - (s.water + 1.5)
            if (spare > 1.5 && (!best || spare > best.spare)) best = { x, spare }
          }
          from = best ? best.x : site + 24
        }
        if (Math.abs(from - s.wind.x) > 6 && sweep === 0) return { right: from > s.wind.x, left: from < s.wind.x }
        const tx = from + Math.sin(s.t * 3) * 5
        if (s.wind.load >= 55 || ++sweep > 150) {
          plan = 'carry'
          sweep = 0
          from = null
        }
        return { held: true, right: tx > s.wind.x + 1, left: tx < s.wind.x - 1 }
      }
      const tx = site + [-6, -3, 0, 3, 6][k % 5]
      if (Math.abs(tx - s.wind.x) < 2) {
        plan = 'gather'
        k += 1
        return {}
      }
      return { held: true, right: tx > s.wind.x, left: tx < s.wind.x }
    }
  }
  const builder = game('a')
  const p = play()
  for (let i = 0; i < 60 * 600 && !builder.ended.length; i += 1) builder.g.update(DT, { ...blank(), ...p(builder.s()) })
  assert.ok(builder.s().held >= 5, `held ${builder.s().held}`)
  const idle = game('a')
  run(idle.g, 200)
  assert.equal(idle.s().held, 0)
  assert.equal(idle.ended.length, 1)
})

test('the shore starts with a beach, a low dune, a hollow and the forest floor', () => {
  const h = shoreProfile()
  assert.ok(h[20] < CALM && h[60] > CALM)
  assert.ok(h[104] > h[90] && h[104] > h[120])
  assert.ok(h[FOREST + 5] < h[104])
})

test('Space, with the mouse resting off to one side, gathers where the wind is', () => {
  const { g, s } = game()
  s().wind.x = 70
  for (let i = 0; i < 30; i += 1) g.update(DT, { ...blank(), pressed: i === 0, held: true, space: true, taps: new Set(i === 0 ? ['button'] : []), pointer: { x: 150, y: 40, active: true } })
  assert.equal(s().wind.x, 70)
  assert.ok(s().wind.load > 0)
})
