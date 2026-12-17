import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSteppingStones, streamAt, stonesFor, REACH, SLICK, SWEPT } from './steppingstones.js'
import { seeded } from './kit.js'

const quiet = { play() {}, loop() {}, stopLoop() {}, chime() {} }
const terrain = { height: () => 0, streamLevels: Array(5).fill(-0.4) }
const woods = { stream: { width: 3, points: [[0, -40], [0, -20], [0, 0], [0, 20], [0, 40]] }, bridges: [] }
const DT = 1 / 30
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function crossing(seed = 1) {
  const results = []
  const stone = (x, z) => ({ position: { x, z, y: 0.12 }, rotation: { z: 0 } })
  const group = { position: { y: -0.4 }, children: [stone(-3, -0.25), stone(-1, 0.25), stone(1, -0.25), stone(3, 0.25)] }
  const bridge = { kind: 'stones', x: 0, z: 0, angle: 0, span: 8 }
  const game = createSteppingStones({ terrain, woods: { ...woods, bridges: [bridge] }, crossings: [{ bridge, group }], sound: quiet, finish: async (r) => results.push(r), rng: seeded('stones', seed) })
  game.start(game.spotAt(-4, 0))
  const step = (input = {}) => game.update(DT, { pressed: false, taps: new Set(), held: {}, ...input }, null)
  return { game, r: game.debug, group, results, step }
}
const lz = (r, k) => (k < 0 || k > 3 ? 0 : r.meshes[k].position.z)
/** Stand on stone k, as if just landed there. */
function standOn(r, k, extra = {}) {
  Object.assign(r, { at: k, hop: null, lean: 0, standT: 0, slick: null, ...extra })
}
/** Keep your balance: lean against the way you're tipping. */
const balance = (r) => (r.lean > 0.12 ? { left: true } : r.lean < -0.12 ? { right: true } : {})

test('each crossing, the stream rises: the stones swing wider and faster; moss, then sinking stones, come in', () => {
  for (let n = 1; n < 12; n += 1) {
    assert.ok(streamAt(n).amp >= streamAt(n - 1).amp && streamAt(n).speed >= streamAt(n - 1).speed)
  }
  assert.ok(streamAt(0).amp * 2 > REACH, 'from the first hop, the stones can swing too far apart')
  const count = (n, kind) => stonesFor(n, seeded('k', n)).filter((k) => k === kind).length
  assert.deepEqual([0, 1, 3, 6, 8].map((n) => [count(n, 'moss'), count(n, 'sink')]), [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]])
})

test('when the stream rises, the stones swing on from where they are (they don’t jump)', () => {
  const { r, step } = crossing()
  for (let t = 0; t < 9; t += DT) step()
  const before = r.meshes.map((m) => m.position.z)
  r.crossings = 3
  r.stream = streamAt(3)
  step()
  r.meshes.forEach((m, k) => assert.ok(Math.abs(m.position.z - before[k]) < 0.15, `stone ${k} moved ${(m.position.z - before[k]).toFixed(2)}`))
})

test('stand on a rocking stone doing nothing and you lose your balance; lean against it and you keep it', () => {
  const idle = crossing()
  standOn(idle.r, 1, { lean: 0.2 })
  for (let t = 0; t < 8 && !idle.r.swept; t += DT) idle.step()
  assert.match(idle.r.swept?.why ?? '', /balance/)
  const steady = crossing()
  standOn(steady.r, 1, { lean: 0.2 })
  for (let t = 0; t < 3; t += DT) steady.step({ held: balance(steady.r) })
  assert.equal(steady.r.swept, null)
  assert.ok(Math.abs(steady.r.lean) < 0.5)
})

test('a mossy stone: you start to slide, and must hop off in time', () => {
  const { r, step } = crossing()
  r.kinds = ['plain', 'moss', 'plain', 'plain']
  standOn(r, 1, { slick: SLICK })
  for (let t = 0; t < SLICK + 0.3 && !r.swept; t += DT) step({ held: balance(r) })
  assert.match(r.swept?.why ?? '', /moss/)
})

test('a sinking stone: on it as it goes under and you’re in; hop onto it while it’s under and you’re in', () => {
  const on = crossing()
  on.r.sink[1] = { kind: 'sink', phase: 'warn', t: 0, dur: 6, depth: 0 }
  standOn(on.r, 1)
  for (let t = 0; t < 1.3 && !on.r.swept; t += DT) on.step({ held: balance(on.r) })
  assert.match(on.r.swept?.why ?? '', /went under/)
  const onto = crossing()
  standOn(onto.r, 0)
  onto.r.sink[1] = { kind: 'sink', phase: 'under', t: 0, dur: 6, depth: 0.6 }
  onto.r.hop = { to: 1, t: 0, jolt: 0 }
  for (let t = 0; t < 0.5 && !onto.r.swept; t += DT) onto.step()
  assert.match(onto.r.swept?.why ?? '', /under the water/)
})

test('a log coming down the stream knocks you off your stone; mid-hop, it misses you', () => {
  const hit = crossing()
  hit.r.crossings = 2
  standOn(hit.r, 1)
  hit.r.nextLog = 99
  hit.r.logs.push({ lx: hit.r.meshes[1].position.x, lz: lz(hit.r, 1) - 2 * hit.r.flowLz, speed: 3, len: 2, flip: false, hit: new Set() })
  for (let t = 0; t < 1.5 && !hit.r.swept; t += DT) hit.step({ held: balance(hit.r) })
  assert.match(hit.r.swept?.why ?? '', /log/)
  const missed = crossing()
  standOn(missed.r, 1)
  missed.r.nextLog = 99
  missed.r.logs.push({ lx: missed.r.meshes[1].position.x, lz: lz(missed.r, 1) - 0.62 * missed.r.flowLz, speed: 3, len: 2, flip: false, hit: new Set() })
  missed.r.hop = { to: 2, t: 0, jolt: 0 } // (hopping as it comes)
  missed.step()
  assert.ok(missed.r.logs[0].hit.has(1), 'it went by the stone you left')
  assert.ok(!missed.r.swept || !/log/.test(missed.r.swept.why))
})

test('fall in, and you’re swept down the stream a while, and wash up on the bank; the round ends there', async () => {
  const { game, r, step, results, group } = crossing()
  standOn(r, 1)
  const rest = r.rest[2].z
  r.rest[2].z = 5 // (the next stone, swung far out of reach)
  step({ pressed: true })
  r.rest[2].z = rest
  assert.ok(r.swept, 'into the stream')
  const start = game.view.from
  assert.ok(start[1] < 0.2, 'down at the water')
  for (let t = 0; t < SWEPT / 2; t += DT) step()
  const mid = game.view.from
  assert.ok(mid[2] - start[2] > 5, 'carried down the stream (it runs +z here)')
  for (let t = 0; t < SWEPT; t += DT) step()
  await settle()
  assert.equal(results.length, 1)
  assert.match(game.hud.end.message, /washed up on the bank/)
  const { landed } = game
  assert.ok(landed && Math.abs(landed.x) > woods.stream.width / 2 + 1, 'on a bank, out of the water')
  assert.ok(landed.z > 10, 'well down the stream from the crossing')
  game.stop()
  assert.equal(game.landed, landed, 'kept, for the walk on from there')
  assert.deepEqual(group.children.map((m) => [m.position.x, m.position.z, m.position.y]), [[-3, -0.25, 0.12], [-1, 0.25, 0.12], [1, -0.25, 0.12], [3, 0.25, 0.12]])
})

test('the haunting: swept down, now and then lights glimmer in the water beside you; gone when you wash up', () => {
  let seen = 0
  for (let seed = 1; seed <= 12; seed += 1) {
    const { game, r } = crossing(seed)
    standOn(r, 0)
    r.rest[1].z = 5
    const lit = (t) => {
      let n = 0
      game.update(DT, { pressed: t === 0, taps: new Set(), held: {} }, { add: (name, x, y, z, w, o) => (n += name === 'spirit' && o?.tint?.[2] < 0.6 ? 1 : 0) })
      return n
    }
    lit(0)
    let during = 0
    for (let t = DT; t < SWEPT * 0.5; t += DT) during += lit(t)
    for (let t = 0; t < SWEPT; t += DT) lit(t)
    if (during) seen += 1
    assert.equal(lit(1), 0, 'gone, once you wash up')
  }
  assert.ok(seen >= 5 && seen < 12, `${seen} of 12 falls`)
})

/** A careful player: keeps their balance, hops when the next stone is close (or must), and minds the moss, the sinking stones and the logs. */
function careful(r) {
  const lx = (k) => r.meshes[Math.max(0, Math.min(3, k))].position.x
  const held = balance(r)
  if (r.hop || r.swept) return { held }
  const next = r.at + r.dir
  const gap = Math.abs(lz(r, next) - lz(r, r.at))
  const onStone = r.at >= 0 && r.at <= 3
  const urgent = onStone && (r.sink[r.at].phase === 'warn' || (r.slick !== null && r.slick < 0.35) || r.logs.some((l) => Math.abs(l.lx - lx(r.at)) < 0.95 && (lz(r, r.at) - l.lz) * r.flowLz > 0 && (lz(r, r.at) - l.lz) * r.flowLz < 1.5) || r.standT > 4)
  const nextBad = next >= 0 && next <= 3 && ((r.sink[next].phase !== 'up' && r.sink[next].phase !== 'rise') || (r.sink[next].phase === 'up' && r.sink[next].dur - r.sink[next].t < 0.6))
  const mossTrap = next >= 0 && next <= 3 && r.kinds[next] === 'moss' && Math.abs(lz(r, next + r.dir) - lz(r, next)) > 0.7
  const logThere = next >= 0 && next <= 3 && r.logs.some((l) => Math.abs(l.lx - lx(next)) < 0.95 && Math.abs(l.lz - lz(r, next)) < 1.4)
  return { held, pressed: (gap < 0.55 && !nextBad && !mossTrap && !logThere) || (urgent && gap < REACH * 0.92 && !nextBad && !logThere) }
}
async function run(seed, bot) {
  const { game, r, step, results } = crossing(seed)
  for (let t = 0; t < 600 && game.hud.phase === 'play'; t += DT) step(bot(r))
  await settle()
  return { r, results }
}

test('hopping carefully gets you across many times; mashing the hop puts you in the stream within seconds', async () => {
  let careful_ = 0
  let mashed = 0
  for (let seed = 1; seed <= 8; seed += 1) {
    const a = await run(seed, careful)
    assert.equal(a.results.length, 1, 'every round ends, in the stream')
    careful_ += a.r.crossings
    const b = await run(seed, (r) => ({ pressed: !r.hop }))
    mashed += b.r.crossings
    assert.ok(b.r.t < 20, `mashing lasted ${b.r.t.toFixed(0)}s`)
  }
  assert.ok(careful_ / 8 >= 6, `careful: ${(careful_ / 8).toFixed(1)} crossings a round`)
  assert.ok(mashed / 8 <= 2, `mashing: ${(mashed / 8).toFixed(1)}`)
})
