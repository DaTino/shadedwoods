import assert from 'node:assert/strict'
import { test } from 'node:test'

const fakeContext = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) })

const { TALES, TALE_IDS, taleFor, sample, match } = await import('./tales.js')
const { STILLNESS, createStillness, STILL_FOR, SETTLE, TALE_LENGTH, FIREFLIES, HOLD } = await import('./stillness.js')
const { seeded } = await import('./kit.js')

const quiet = { loop() {}, stopLoop() {}, play() {}, chime() {} }
const DT = 1 / 30
const still = { pressed: false, taps: new Set(), held: { left: false, right: false } }
const turn = { pressed: false, taps: new Set(), held: { left: true, right: false } }

test('four tales, six pictures each, every one with whose story it is', () => {
  assert.equal(TALE_IDS.length, 4)
  for (const id of TALE_IDS) {
    const tale = TALES[id]
    assert.equal(tale.scenes.length, 6, id)
    assert.ok(tale.credit.length > 20 && tale.title)
    for (const scene of tale.scenes) {
      const pts = sample(scene, FIREFLIES)
      assert.equal(pts.length, FIREFLIES)
      assert.ok(pts.every(([x, y]) => x >= -2 && x <= 102 && y >= -2 && y <= 52), `${id}: in the frame`)
    }
  }
})

test('tonight’s tale is the same for everyone, and over the nights they all come round', () => {
  assert.equal(taleFor('2026-12-17'), taleFor('2026-12-17'))
  const seen = new Set()
  for (let d = 1; d <= 60; d += 1) seen.add(taleFor(`2027-01-${d}`))
  assert.equal(seen.size, 4)
})

test('each firefly flies to its own place in the next picture', () => {
  const a = sample(TALES.sleepingbear.scenes[0], 50)
  const b = sample(TALES.sleepingbear.scenes[1], 50)
  const to = match(a, b)
  assert.equal(new Set(to.map(String)).size, 50)
})

// ---- at the bench ----

const terrain = { height: () => 0 }
const woods = { edges: [{ points: [[0, 0]] }] }
function sit({ seed = 's', heard = [] } = {}) {
  const done = []
  const game = createStillness({ terrain, woods, sound: quiet, day: '2026-12-17', heard: () => heard, finish: async (r) => (done.push(r), {}), rng: seeded(seed) })
  game.start({ site: { x: 20, z: 20 } })
  return { game, r: () => game.debug, done }
}
const wait = (b, seconds, input = still) => {
  for (let i = 0; i < seconds / DT; i += 1) b.game.update(DT, input, null)
}

test('keep still a while, and the fireflies rise: tonight’s tale', () => {
  const b = sit()
  wait(b, STILL_FOR - 1)
  assert.equal(b.r().tale.state, 'grass')
  wait(b, 2)
  assert.notEqual(b.r().tale.state, 'grass')
  assert.equal(b.r().tale.id, taleFor('2026-12-17'))
  assert.deepEqual(b.game.hud.lines, [], 'pictures only: nothing to read while it’s told')
})

test('turn your head while you wait, and you have to begin being still again', () => {
  const b = sit()
  wait(b, STILL_FOR - 2)
  wait(b, 0.2, turn)
  wait(b, 4)
  assert.equal(b.r().tale.state, 'grass')
})

test('sit through the whole tale, and it goes in the journal (the tales you’ve heard, credited)', async () => {
  const b = sit({ heard: ['maple'] })
  wait(b, STILL_FOR + TALE_LENGTH + 2)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(b.done.length, 1)
  const { score, keepsake } = b.done[0]
  const id = taleFor('2026-12-17')
  assert.ok(keepsake.tales.includes(id) && keepsake.tales.includes('maple'))
  assert.equal(score, 100 * keepsake.tales.length)
  assert.match(b.game.hud.end.message, new RegExp(TALES[id].title))
  assert.ok(STILLNESS.keepsakeLines(keepsake).some((l) => l.includes(TALES[id].credit)))
  assert.equal(STILLNESS.showScore(score), `${keepsake.tales.length} of 4 tales`)
})

test('turn mid-tale and the fireflies scatter; sit still again and they go on from where they were', () => {
  const b = sit()
  wait(b, STILL_FOR + 1)
  wait(b, 4.5 + HOLD + 4) // into the second picture
  const scene = b.r().tale.scene
  assert.ok(scene >= 1)
  wait(b, 0.2, turn)
  assert.ok(b.r().tale.scattered)
  wait(b, SETTLE - 1)
  assert.ok(b.r().tale.scattered, 'still waiting for you to settle')
  wait(b, 3)
  assert.ok(!b.r().tale.scattered)
  assert.equal(b.r().tale.scene, scene, 'on from the same picture')
  wait(b, TALE_LENGTH)
  assert.equal(b.r().tale.state, 'done')
})

test('the one who sits beside you comes only while you wait, never during a tale', () => {
  let during = 0
  let before = 0
  for (let k = 0; k < 30; k += 1) {
    const b = sit({ seed: `beside-${k}` })
    for (let i = 0; i < (STILL_FOR + TALE_LENGTH) / DT; i += 1) {
      b.game.update(DT, still, null)
      const shown = b.r().beside?.shown && !b.r().beside.gone
      if (shown && b.r().tale.state !== 'grass') during += 1
      if (shown && b.r().tale.state === 'grass') before += 1
    }
  }
  assert.equal(during, 0)
  assert.ok(before > 0)
})

test('the journal page: each tale’s last picture (and the old page still draws)', () => {
  STILLNESS.drawKeepsake(fakeContext(), { tales: ['sleepingbear', 'serpent', 'maple'] }, 72, 48)
  STILLNESS.drawKeepsake(fakeContext(), { seen: { hare: 2, deer: 1 } }, 72, 48)
  assert.deepEqual(STILLNESS.keepsakeLines({}), [])
})
