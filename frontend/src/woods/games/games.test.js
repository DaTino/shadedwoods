// Smoke tests for the cabinet games: each one plays for a while on a virtual clock with a restless
// bot at the controls, and must never throw, always draw, and only ever finish with a score the
// server would believe (registry caps). Runs in Node with a stand-in canvas.
import assert from 'node:assert/strict'
import { test } from 'node:test'

const fakeContext = (w = 1, h = 1) =>
  new Proxy(
    { canvas: { width: w, height: h } },
    {
      get(target, key) {
        if (key in target) return target[key]
        if (key === 'createImageData' || key === 'getImageData') return (iw = w, ih = h) => ({ width: iw, height: ih, data: new Uint8ClampedArray(Math.max(1, iw * ih * 4)) })
        if (key === 'measureText') return () => ({ width: 4 })
        return () => {}
      },
      set(target, key, value) {
        target[key] = value
        return true
      },
    },
  )
globalThis.document = {
  createElement: () => {
    const c = { width: 1, height: 1 }
    c.getContext = () => fakeContext(c.width, c.height)
    return c
  },
}

const memory = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const quiet = { play() {}, loop() {}, stopLoop() {}, stopAll() {}, chime() {}, glide() {}, hiss() {}, wake() {}, preload() {} }
const traces = () => {
  const t = new Map()
  return {
    tally: async () => 0,
    addTally: async (game, place, n) => n,
    list: async () => [],
    leave: async (game, place, data) => {
      t.set(`${game}:${place}`, data)
      return true
    },
  }
}

const { GAMES } = await import('./registry.js')

function makeRand(seed) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

for (const entry of GAMES.filter((e) => e.mode === 'cabinet' && e.game.id !== 'runebreak')) {
  test(`${entry.game.title} plays, draws and scores believably`, () => {
    const G = entry.game
    let clock = Date.parse('2026-12-09T23:00:00Z')
    const results = []
    const rand = makeRand(7)
    const instance = G.create({
      sound: quiet,
      finish: (r) => results.push(r),
      personalBest: 10,
      day: '2026-12-09',
      place: 'test',
      traces: traces(),
      storage: memory(),
      now: () => clock,
      shades: 2,
      rng: rand,
    })
    const [w, h] = G.size
    const g = fakeContext(w, h)
    const input = { held: false, pressed: false, left: false, right: false, up: false, down: false, taps: new Set(), pointer: null }
    const dirs = ['left', 'right', 'up', 'down']
    const dt = 1 / 30
    for (let i = 0; i < 30 * 200; i += 1) {
      clock += dt * 1000
      if (i % 8 === 0) {
        // the bot: hold a direction or two, sometimes press, sometimes tap somewhere
        for (const d of dirs) input[d] = rand() < 0.3
        input.held = rand() < 0.5
        input.space = input.held && rand() < 0.5
        input.touching = input.held && !input.space
        input.pressed = rand() < 0.4
        if (input.pressed && rand() < 0.5) input.taps.add('button')
        if (rand() < 0.4) input.taps.add(dirs[Math.floor(rand() * 4)])
        input.pointer = rand() < 0.5 ? { x: rand() * w, y: rand() * h, active: rand() < 0.5 } : null
      }
      if (results.length && i % 300 === 0) instance.restart() // and play again
      instance.update(dt, input)
      input.pressed = false
      input.taps.clear()
      if (i % 15 === 0) instance.draw(g, i * dt)
      const st = instance.status()
      assert.equal(typeof st.score, 'number', 'status has a score')
      assert.ok(Number.isFinite(st.score), 'the score is a number')
    }
    instance.dispose?.()
    for (const r of results) {
      assert.ok(Number.isInteger(r.score) && r.score >= 0, `a whole, non-negative score (${r.score})`)
      assert.ok(r.score <= entry.cap, `${r.score} is within the server's cap of ${entry.cap}`)
      if (r.keepsake && G.drawKeepsake) G.drawKeepsake(fakeContext(72, 48), r.keepsake, 72, 48)
    }
    if (entry.finishes) assert.ok(results.length > 0, 'a round comes to an end')
  })
}

test('every score cap here matches the server’s (backend games_service.CLIENT_SCORED)', async () => {
  const { readFileSync } = await import('node:fs')
  const py = readFileSync(new URL('../../../../backend/app/services/games_service.py', import.meta.url), 'utf8')
  const server = {}
  for (const m of py.matchAll(/"([a-z]+)": ([\d_]+),/g)) server[m[1]] = Number(m[2].replace(/_/g, ''))
  const serverScored = new Set([...py.matchAll(/SERVER_SCORED = \{([^}]*)\}/g)][0][1].match(/[a-z]+/g))
  for (const entry of GAMES) {
    const id = entry.game.id
    if (entry.cap == null || serverScored.has(id)) continue
    assert.equal(server[id], entry.cap, `${id}: the arcade believes up to ${entry.cap}, the server up to ${server[id]}`)
  }
})
