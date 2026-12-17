import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createScarecrow, wavesFor, BE_THE_SCARECROW, WAVES, THROUGH, START, SHAKE, VIEW, KINDS } from './scarecrow.js'
import { seeded } from './kit.js'

const quiet = { play() {}, loop() {}, stopLoop() {}, chime() {}, glide() {} }
const terrain = { height: () => 0 }
const DT = 1 / 30
const wrap = (a) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function field(day = '2026-12-17') {
  const results = []
  const game = createScarecrow({ terrain, sound: quiet, day, finish: async (r) => results.push(r), rng: seeded('scare', day) })
  game.start({ site: { x: 0, z: 0 }, yaw: 0 })
  const step = (input = {}) => game.update(DT, { pressed: false, taps: new Set(), held: {}, ...input }, null)
  return { game, r: game.debug, results, step }
}
/** A pale thing, placed: bearing from the way the scarecrow faced at the start. */
const pale = (r, kind, bearing, dist) => {
  const a = { kind, bearing, weave: 0, dist, hp: KINDS[kind].hp, walk: 0, rustle: 9, flick: 0 }
  r.pale.push(a)
  return a
}
/** Into the first wave, with nothing more coming: just the ones a test puts there. */
function quietWave(r) {
  r.phase = 'wave'
  r.queue = []
  r.crows = []
}

test('tonight’s seven waves: the same for everyone; faster, from more sides, each bringing in a new kind', () => {
  assert.deepEqual(wavesFor('2026-12-17'), wavesFor('2026-12-17'))
  assert.notDeepEqual(wavesFor('2026-12-17'), wavesFor('2026-12-18'))
  const waves = wavesFor('2026-12-17')
  assert.equal(waves.length, WAVES)
  for (let i = 1; i < WAVES; i += 1) {
    assert.ok(waves[i].speed > waves[i - 1].speed)
    assert.ok(waves[i].comers.length > waves[i - 1].comers.length)
  }
  assert.ok(waves[0].comers.every((c) => c.kind === 'walker' && Math.abs(c.bearing) < 0.6), 'the first: walkers, from in front of you')
  assert.deepEqual(waves.slice(1, 5).map((w) => w.comers[0].kind), ['low', 'tall', 'still', 'parting'])
  for (const [i, w] of waves.entries()) {
    const kinds = new Set(w.comers.map((c) => c.kind))
    assert.ok([...kinds].every((k) => ['walker', 'low', 'tall', 'still', 'parting'].indexOf(k) <= i), `wave ${i + 1}: nothing before its time`)
  }
})

test('a shake drives off the ones you face, once they’re near; not the far ones, nor the ones to the side', () => {
  const { r, step } = field()
  quietWave(r)
  const near = pale(r, 'walker', 0.1, 6)
  const far = pale(r, 'walker', -0.1, SHAKE.reach + 4)
  const aside = pale(r, 'walker', 1.4, 5)
  step({ pressed: true })
  assert.equal(near.gone, true)
  assert.equal(r.scattered, 1)
  assert.ok(!far.gone && !aside.gone)
  assert.equal(r.settleMax, SHAKE.hit)
})

test('a shake at nothing: the straw takes longer to settle (so shaking all the time, spinning, does no good)', () => {
  const { r, step } = field()
  quietWave(r)
  step({ pressed: true })
  assert.equal(r.settleMax, SHAKE.miss)
  pale(r, 'walker', 0, 5)
  step({ pressed: true })
  assert.equal(r.scattered, 0, 'not settled yet')
  for (let t = 0; t < SHAKE.miss; t += DT) step()
  step({ pressed: true })
  assert.equal(r.scattered, 1)
})

test('the tall ones take three shakes, falling back a little each time', () => {
  const { r, step } = field()
  quietWave(r)
  const tall = pale(r, 'tall', 0, 5)
  step({ pressed: true })
  assert.equal(tall.hp, 2)
  assert.ok(tall.dist > 7)
  tall.dist = 5
  for (let t = 0; t < 1; t += DT) step()
  step({ pressed: true })
  tall.dist = 5
  for (let t = 0; t < 1; t += DT) step()
  step({ pressed: true })
  assert.equal(tall.gone, true)
  assert.equal(r.scattered, 1)
})

test('the low ones come quick; one parts in two, which come on from either side', () => {
  const { r, step } = field()
  quietWave(r)
  const low = pale(r, 'low', 2, 12)
  const walker = pale(r, 'walker', -2, 12)
  for (let t = 0; t < 1; t += DT) step()
  assert.ok(12 - low.dist > (12 - walker.dist) * 1.8)
  const parting = pale(r, 'parting', 0, 5)
  step({ pressed: true })
  assert.equal(parting.gone, true)
  const halves = r.pale.filter((a) => a.kind === 'half')
  assert.equal(halves.length, 2)
  assert.ok(halves[0].bearing < 0 && halves[1].bearing > 0)
})

test('the still one only moves while you aren’t looking at it', () => {
  const { game, r, step } = field()
  quietWave(r)
  const still = pale(r, 'still', 0, 15)
  for (let t = 0; t < 2; t += DT) step()
  assert.equal(still.dist, 15, 'watched, it waits')
  assert.match(game.hud.lines[1], /won’t come while you watch/)
  r.yaw = Math.PI
  for (let t = 0; t < 1; t += DT) step()
  assert.ok(still.dist < 14, 'and comes on while your back is turned')
})

test('you hear them in the stalks, from their side; and the crows sitting about the field burst up as one passes', () => {
  const heard = []
  const game = createScarecrow({ terrain, sound: { ...quiet, play: (name, o) => heard.push({ name, ...o }) }, day: 'x', finish: async () => {}, rng: seeded('h') })
  game.start({ site: { x: 0, z: 0 }, yaw: 0 })
  const r = game.debug
  r.phase = 'wave'
  r.queue = []
  for (const c of r.crows) c.state = 'gone'
  r.crows[0] = { state: 'sit', spot: { x: 0, z: 6 }, t: 0 } // a crow, off to your right
  pale(r, 'walker', Math.PI / 2, 7).rustle = 0
  game.update(DT, { pressed: false, taps: new Set(), held: {} }, null)
  const rustle = heard.find((h) => h.name === 'leaf')
  assert.ok(rustle && rustle.pan > 0.9, 'a rustle, on your right')
  for (let t = 0; t < 2; t += DT) game.update(DT, { pressed: false, taps: new Set(), held: {} }, null)
  assert.equal(r.crows[0].state, 'flush')
  assert.ok(heard.some((h) => h.name === 'flutter' && h.pan > 0.5), 'wings clattering, on your right')
})

test('one reaches the scarecrow: a cold pale wash; three, and the night is theirs', async () => {
  const { game, r, step, results } = field()
  quietWave(r)
  for (let k = 0; k < THROUGH; k += 1) pale(r, 'walker', Math.PI, 1.12 + k * 0.6)
  for (let t = 0; t < 0.1; t += DT) step()
  assert.ok(game.veil > 0.5)
  for (let t = 0; t < 3; t += DT) step()
  await settle()
  assert.equal(game.hud.phase, 'over')
  assert.equal(results.length, 1)
  assert.deepEqual(results[0].keepsake, { waves: 0, scattered: 0, field: false })
  assert.match(game.hud.end.message, /Three came through, in the first wave/)
})

/** A player who turns to the most urgent one, and shakes when it's in reach (turning their back on the still one, to let it come). */
function facing(r) {
  const live = r.pale.filter((a) => !a.gone)
  if (!live.length) return {}
  const pos = (a) => ({ x: Math.cos(r.yaw0 + a.bearing) * a.dist, z: Math.sin(r.yaw0 + a.bearing) * a.dist })
  const speed = r.waves[r.wave].speed
  const urgent = live.map((a) => ({ a, eta: (a.dist - 1.1) / (speed * KINDS[a.kind].speed) + (a.hp - 1) * 2 })).sort((x, y) => x.eta - y.eta)[0].a
  const p = pos(urgent)
  let rel = wrap(Math.atan2(p.z, p.x) - r.yaw)
  if (urgent.kind === 'still' && urgent.dist > SHAKE.reach - 1) rel = wrap(rel + Math.PI)
  const held = rel > 0.12 ? { right: true } : rel < -0.12 ? { left: true } : {}
  const ready = r.settle <= 0 && live.some((a) => a.dist < SHAKE.reach - 0.3 && Math.abs(wrap(Math.atan2(pos(a).z, pos(a).x) - r.yaw)) < SHAKE.cone - 0.05)
  return { held, pressed: ready }
}
async function play(day, bot) {
  const { game, r, step, results } = field(day)
  for (let t = 0; t < 600 && game.hud.phase === 'play'; t += DT) step(bot(r))
  await settle()
  return { r, results }
}

test('facing them, one by one, keeps the field; spinning round and shaking all the time doesn’t', async () => {
  for (const day of ['2026-12-17', '2026-12-18', '2026-12-20']) {
    const kept = await play(day, facing)
    assert.equal(kept.results.length, 1)
    assert.ok(kept.r.held >= 6, `${day}: facing them held ${kept.r.held}`)
    const spun = await play(day, (r) => ({ held: { right: true }, pressed: r.settle <= 0 }))
    assert.equal(spun.results.length, 1)
    assert.ok(spun.r.held <= 3, `${day}: spinning held ${spun.r.held}`)
    assert.ok(kept.results[0].score > spun.results[0].score * 2)
  }
  const all = await play('2026-12-17', facing)
  assert.equal(all.results[0].keepsake.field, true)
  assert.equal(all.results[0].score, all.r.scattered * 10 + WAVES * 100 + 300)
})

test('the haunting: step out and walk away, and a pale thing walks along beside you, keeping pace; look at it, and it isn’t there', () => {
  let found = false
  for (let seed = 0; seed < 10 && !found; seed += 1) {
    const game = createScarecrow({ terrain, sound: quiet, day: 'x', finish: async () => {}, rng: seeded('walk', seed) })
    game.start({ site: { x: 0, z: 0 }, yaw: 0 })
    game.stop()
    if (!game.walker) continue
    found = true
    const adds = []
    const dyn = { add: (name, x, y, z) => adds.push({ name, x, z }) }
    // walk east, away from it (from just short of where it starts to follow)
    let x = 9
    for (let t = 0; t < 4; t += DT) game.ambient(DT, dyn, { x: (x += 1.4 * DT), z: 0, yaw: 0 })
    const beside = adds.filter((a) => a.name.startsWith('pale_'))
    assert.ok(beside.length > 10, 'something walks beside you')
    const first = beside[0]
    const last = beside[beside.length - 1]
    assert.ok(Math.abs(first.z) > 5 && first.x - x > 0, 'off along the treeline, to one side, at the edge of your sight')
    assert.ok(last.x - first.x > 2, 'keeping pace')
    // turn to look straight at it
    const g = game.walker.ghost
    const yaw = Math.atan2(g.z, g.x - x)
    for (let t = 0; t < 1; t += DT) game.ambient(DT, dyn, { x, z: 0, yaw })
    assert.equal(game.walker, null, 'and it isn’t there')
  }
  assert.ok(found, 'most times you step out, it walks with you')
})

test('the keepsake draws: the waves held and the ones scattered; and old pages, of crows', () => {
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) })
  BE_THE_SCARECROW.drawKeepsake(g, { waves: 5, scattered: 40, field: false }, 72, 48)
  BE_THE_SCARECROW.drawKeepsake(g, { kept: 12 }, 72, 48)
  assert.ok(START > SHAKE.reach && VIEW > SHAKE.cone)
})
