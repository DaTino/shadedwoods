// The three games played out in the woods (the bench, the scarecrow, the stepping stones), driven
// frame by frame with stand-in terrain, woods and stones: they play, score, end, and put things back.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createScarecrow } from './scarecrow.js'
import { createSteppingStones } from './steppingstones.js'
import { createStillness, STILL_FOR, TALE_LENGTH } from './stillness.js'

const quiet = { play() {}, loop() {}, stopLoop() {}, chime() {}, glide() {}, hiss() {} }
const terrain = { height: () => 0, streamLevels: Array(5).fill(-0.4) }
const woods = { edges: [{ points: [[-10, 0], [-6, 0]] }], stream: { points: [[0, -20], [0, -10], [0, 0], [0, 10], [0, 20]] }, bridges: [] }
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const dyn = () => ({ adds: 0, add() { this.adds += 1 } })
const frames = (n, step) => { for (let i = 0; i < n; i += 1) step(i) }
const settle = () => new Promise((r) => setTimeout(r, 0))

test('Stillness: the animals come out while you wait, then the fireflies tell tonight’s tale to the end', async () => {
  const results = []
  const game = createStillness({ terrain, woods, sound: quiet, day: '2026-12-17', finish: async (r) => results.push(r), rng: rand(5) })
  game.start({ site: { x: 0, z: 0 } })
  assert.ok(game.view.at[0] > game.view.from[0], 'facing away from the path, into the woods')
  const d = dyn()
  frames(30 * (STILL_FOR + TALE_LENGTH + 3), () => game.update(1 / 30, { pressed: false, taps: new Set(), held: {} }, d))
  await settle()
  assert.ok(d.adds > 0, 'the animals were drawn while you waited')
  assert.equal(results.length, 1)
  assert.equal(results[0].keepsake.tales.length, 1)
  assert.ok(game.hud.end?.message)
})

test('Stillness: turning your head sends everything back into hiding', () => {
  const game = createStillness({ terrain, woods, sound: quiet, finish: async () => {}, rng: rand(9) })
  game.start({ site: { x: 0, z: 0 } })
  frames(30 * 8, () => game.update(1 / 30, { pressed: false, taps: new Set(), held: {} }, dyn()))
  game.debug.beside = null // (no one beside you this time: turning is just turning)
  game.update(1 / 30, { pressed: false, taps: new Set(), held: { left: true } }, dyn())
  assert.ok(game.debug.hush > 0 && game.debug.still === 0)
  assert.ok(game.debug.animals.every((a) => a.hiding))
})

test('Be the Scarecrow: pale things come out of the trees; face them and shake, and they come apart; let three through and the night ends', async () => {
  const results = []
  const game = createScarecrow({ terrain, sound: quiet, day: '2026-12-17', finish: async (r) => results.push(r), rng: rand(3) })
  game.start({ site: { x: 0, z: 0 }, yaw: 0 })
  // the first wave comes from in front: wait, and shake whenever one is near; then stop, and let them through
  frames(30 * 240, (i) => {
    const r = game.debug
    const near = r?.pale.some((a) => a.dist < 6)
    game.update(1 / 30, { pressed: i < 30 * 30 && near, taps: new Set(), held: {} }, dyn())
  })
  await settle()
  assert.equal(results.length, 1)
  assert.ok(results[0].keepsake.scattered >= 3, `scattered ${results[0].keepsake.scattered}`)
  assert.equal(results[0].keepsake.field, false)
  assert.ok(game.debug.pale.length < 20)
})

test('Stepping Stones: hop when the next stone swings close, keeping your balance, across and back; the stones go back after', async () => {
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
    // a careful hopper: keeping their balance, and hopping only when the next one is close (and not under)
    const lz = (k) => (k < 0 || k > 3 ? 0 : r.meshes[k].position.z)
    const next = r.at + r.dir
    const close = Math.abs(lz(next) - lz(r.at)) < 0.5 && !(next >= 0 && next <= 3 && r.sink[next].phase !== 'up')
    const held = r.lean > 0.12 ? { left: true } : r.lean < -0.12 ? { right: true } : {}
    game.update(1 / 30, { pressed: close, taps: new Set(), held }, dyn())
  })
  await settle()
  assert.equal(results.length, 1)
  assert.ok(results[0].keepsake.crossings >= 2, `${results[0].keepsake.crossings} crossings`)
  game.stop()
  assert.deepEqual(group.children.map((m) => [m.position.x, m.position.z]), [[-3, -0.25], [-1, 0.25], [1, -0.25], [3, 0.25]])
})
