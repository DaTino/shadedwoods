// The three games played out in the woods (the bench, the scarecrow, the stepping stones), driven
// frame by frame with stand-in terrain, woods and stones: they play, score, end, and put things back.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createScarecrow } from './scarecrow.js'
import { createSteppingStones } from './steppingstones.js'
import { createStillness } from './stillness.js'

const quiet = { play() {}, loop() {}, stopLoop() {}, chime() {}, glide() {}, hiss() {} }
const terrain = { height: () => 0, streamLevels: Array(5).fill(-0.4) }
const woods = { edges: [{ points: [[-10, 0], [-6, 0]] }], stream: { points: [[0, -20], [0, -10], [0, 0], [0, 10], [0, 20]] }, bridges: [] }
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const dyn = () => ({ adds: 0, add() { this.adds += 1 } })
const frames = (n, step) => { for (let i = 0; i < n; i += 1) step(i) }
const settle = () => new Promise((r) => setTimeout(r, 0))

test('Stillness: things come out of the woods, noticing them scores, and dusk ends it', async () => {
  const results = []
  const game = createStillness({ terrain, woods, sound: quiet, finish: async (r) => results.push(r), rng: rand(5) })
  game.start({ site: { x: 0, z: 0 } })
  assert.ok(game.view.at[0] > game.view.from[0], 'facing away from the path, into the woods')
  const d = dyn()
  frames(30 * 80, () => {
    const out = game.debug?.animals.some((a) => !a.hiding && !a.seen && a.t > 1 && a.t < a.stay)
    game.update(1 / 30, { pressed: Boolean(out), taps: new Set(), held: {} }, d)
  })
  await settle()
  assert.equal(results.length, 1)
  assert.ok(results[0].score > 0 && Object.values(results[0].keepsake.seen).some((n) => n > 0))
  assert.ok(d.adds > 0, 'the animals were drawn')
  assert.ok(game.hud.end?.message)
})

test('Stillness: pressing at nothing sends everything back into hiding', () => {
  const game = createStillness({ terrain, woods, sound: quiet, finish: async () => {}, rng: rand(9) })
  game.start({ site: { x: 0, z: 0 } })
  game.update(1 / 30, { pressed: true, taps: new Set(), held: {} }, dyn())
  assert.ok(game.debug.hush > 0)
  assert.match(game.hud.lines[0], /Nothing there/)
})

test('Be the Scarecrow: facing the crows keeps them off; the ones you miss settle in the field', async () => {
  const results = []
  const game = createScarecrow({ terrain, sound: quiet, finish: async (r) => results.push(r), rng: rand(3) })
  game.start({ site: { x: 0, z: 0 }, yaw: 0 })
  // turn toward the nearest crow still coming in, for a while; then stop watching
  frames(30 * 120, (i) => {
    const r = game.debug
    let held = {}
    if (r && i < 30 * 40) {
      const c = r.crows.filter((k) => k.state === 'coming').sort((a, b) => b.t / b.dur - a.t / a.dur)[0]
      if (c) {
        const a = Math.atan2(c.to.z - r.at.z, c.to.x - r.at.x)
        const rel = ((((a - r.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
        held = rel > 0.05 ? { right: true } : rel < -0.05 ? { left: true } : {}
      }
    }
    game.update(1 / 30, { held }, dyn())
  })
  await settle()
  assert.equal(results.length, 1)
  assert.ok(results[0].keepsake.kept > 3, `kept ${results[0].keepsake.kept} off`)
  game.stop()
  // and after you step out, walking away, it watches you go
  const d = dyn()
  game.ambient(1 / 30, d, { x: 12, z: 0 })
  assert.ok(d.adds > 0)
})

test('Stepping Stones: hop when the next stone swings close, across and back; the stones go back after', async () => {
  const results = []
  const stone = (x, z) => ({ position: { x, z }, rotation: { z: 0 } })
  const group = { position: { y: -0.4 }, children: [stone(-3, -0.25), stone(-1, 0.25), stone(1, -0.25), stone(3, 0.25)] }
  const bridge = { kind: 'stones', x: 0, z: 0, angle: 0, span: 8 }
  const game = createSteppingStones({ terrain, woods: { ...woods, bridges: [bridge] }, crossings: [{ bridge, group }], sound: quiet, finish: async (r) => results.push(r), rng: rand(11) })
  const spot = game.spotAt(-4, 0)
  assert.equal(spot.place, 'stones-0')
  game.start(spot)
  frames(30 * 200, () => {
    const r = game.debug
    if (!r || r.hop || game.hud.phase !== 'play') return game.update(1 / 30, { pressed: false, taps: new Set() }, dyn())
    // a careful hopper: only when the next one is close
    const lz = (k) => (k < 0 || k > 3 ? 0 : r.meshes[k].position.z)
    const close = Math.abs(lz(r.at + r.dir) - lz(r.at)) < 0.5
    game.update(1 / 30, { pressed: close, taps: new Set() }, dyn())
  })
  await settle()
  assert.equal(results.length, 1)
  assert.ok(results[0].keepsake.crossings >= 2, `${results[0].keepsake.crossings} crossings`)
  game.stop()
  assert.deepEqual(group.children.map((m) => [m.position.x, m.position.z]), [[-3, -0.25], [-1, 0.25], [1, -0.25], [3, 0.25]])
})
