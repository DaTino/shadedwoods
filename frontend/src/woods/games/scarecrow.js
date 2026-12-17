/**
 * Be the Scarecrow (The Scarecrow, at dusk). Played in the woods themselves: step inside the
 * scarecrow and look out through its eyes, over the old field the woods took back. Pale things come
 * out of the trees and walk, slowly, toward it: seven waves, each faster and from more sides. Turn
 * (← →) to face them, and shake (Space) to drive off the ones in front of you, once they're near.
 * Most come apart like mist; the tall ones take three shakes; the low ones come quick through the
 * stalks; the still one only moves while you aren't looking at it; one parts in two. You hear the
 * ones behind you in the dead stalks, and the crows sitting about the field burst up as they pass.
 * Three reach the scarecrow, and the night is theirs.
 *
 * Together: tonight's seven waves are the same for everyone.
 * The haunting: after you step out and walk away, a pale thing walks along the treeline beside you,
 * keeping pace a moment; and then it isn't there.
 *
 * deps: {terrain, sound, finish(result) -> Promise<{newBest, newToday, tonight}>, day, rng}
 */
import { reactive } from 'vue'
import { note, seeded } from './kit.js'

const EYE = 2.1
export const WAVES = 7
export const THROUGH = 3 // this many reach the scarecrow, and the night is theirs
export const START = 18 // they step out of the trees this far off
export const REACH = 1.1 // and this close, they're through
/** What a shake reaches (either side of where you look, and how near), and how long the straw takes to settle after one that found something, or nothing. */
export const SHAKE = { cone: 0.42, reach: 8, hit: 0.45, miss: 1.3 }
export const VIEW = 0.8 // what you can see, either side of where you look
const TURN = 2.1
const BREATH = 4
export const KINDS = {
  walker: { speed: 1, hp: 1, sprite: 'pale', width: 0.75 },
  low: { speed: 2, hp: 1, sprite: 'pale_low', width: 1.3, opacity: 0.8 },
  tall: { speed: 0.6, hp: 3, sprite: 'pale_tall', width: 0.85 },
  still: { speed: 1.6, hp: 1, sprite: 'pale', width: 0.75 },
  parting: { speed: 0.9, hp: 1, sprite: 'pale', width: 0.9 },
  half: { speed: 1.25, hp: 1, sprite: 'pale', width: 0.5 },
}
const CROWS = 7
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh']

export const BE_THE_SCARECROW = {
  id: 'scarecrow',
  title: 'Be the Scarecrow',
  fieldNote: 'Crows can recognise a human face, and remember it for years. They know, too, when something is wrong in a field.',
  help: '← → turn to face them · Space to shake, once they’re near · listen for the ones behind you, and watch the crows · Esc to step out',
  sounds: ['flutter', 'leaf', 'night'],

  /** The keepsake: the waves you held (seven, if you kept the field), and how many you scattered. */
  drawKeepsake(g, keepsake, w, h) {
    if (keepsake.waves === undefined) {
      // (an older page: the crows you kept off)
      const { kept = 0 } = keepsake
      g.fillStyle = '#101014'
      for (let k = 0; k < Math.min(40, kept); k += 1) g.fillRect(4 + (k % 10) * 7, 6 + Math.floor(k / 10) * 9, 4, 2)
      g.fillStyle = '#3a2414'
      g.font = '8px Georgia, serif'
      g.fillText(String(kept), 4, h - 3)
      return
    }
    const { waves = 0, scattered = 0 } = keepsake
    for (let k = 0; k < WAVES; k += 1) {
      g.fillStyle = k < waves ? '#a08040' : '#5a4a38'
      g.fillRect(6 + k * 6, 6, 2, 14) // a stalk for each wave held
    }
    g.fillStyle = '#c9d0dc'
    for (let k = 0; k < Math.min(50, scattered); k += 1) g.fillRect(6 + (k % 25) * 2.6, 26 + Math.floor(k / 25) * 5, 1, 3)
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(String(scattered), 6, h - 3)
  },
}

const wrap = (a) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI

/**
 * Tonight's seven waves (the same for everyone): who comes, when, and from where (bearings from the
 * way the scarecrow faces). Each wave is faster, comes from more sides, and brings a new kind in.
 */
export function wavesFor(day) {
  const r = seeded(day, 'scarecrow')
  const newest = { 2: 'low', 3: 'tall', 4: 'still', 5: 'parting' }
  return Array.from({ length: WAVES }, (_, i) => {
    const n = i + 1
    const sides = Math.min(4, 1 + Math.floor(n / 2))
    // the first wave comes from in front of you; later ones from all about
    const base = n === 1 ? (r() - 0.5) * 0.6 : r() * Math.PI * 2
    const dirs = Array.from({ length: sides }, (_, k) => base + (k * Math.PI * 2) / sides + (n === 1 ? 0 : (r() - 0.5) * 0.6))
    const kinds = ['walker', 'low', 'tall', 'still', 'parting'].slice(0, Math.min(5, n))
    const count = 3 + n
    const spread = Math.max(7, 15 - n)
    const comers = Array.from({ length: count }, (_, k) => ({
      at: (k / count) * spread + r() * 1.2,
      kind: k === 0 && newest[n] ? newest[n] : r() < 0.5 ? 'walker' : kinds[Math.floor(r() * kinds.length)],
      bearing: dirs[Math.floor(r() * sides)] + (r() - 0.5) * 0.35,
      weave: r() * 6,
    })).sort((a, b) => a.at - b.at)
    return { n, speed: 0.75 + 0.12 * i, comers }
  })
}

export function createScarecrow({ terrain, sound, finish, day = 'today', rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, end: null })
  let run = null
  let walker = null // after you step out: the one that walks beside you, a while

  const posOf = (a) => {
    const b = run.yaw0 + a.bearing + Math.sin(a.walk * 0.45 + a.weave) * 0.05 * (a.dist / START)
    return { x: run.at.x + Math.cos(b) * a.dist, z: run.at.z + Math.sin(b) * a.dist }
  }
  const relOf = (p) => wrap(Math.atan2(p.z - run.at.z, p.x - run.at.x) - run.yaw)

  function crowSpot() {
    const b = rng() * Math.PI * 2
    const d = 3.5 + rng() * 9
    return { x: run.at.x + Math.cos(b) * d, z: run.at.z + Math.sin(b) * d }
  }
  /** Crows coming back in to the field, between waves. */
  function landCrows() {
    for (const c of run.crows) {
      if (c.state !== 'gone') continue
      const spot = crowSpot()
      const b = rng() * Math.PI * 2
      Object.assign(c, { state: 'land', t: -rng() * 1.5, dur: 1.6 + rng() * 0.8, spot, from: { x: spot.x + Math.cos(b) * 25, z: spot.z + Math.sin(b) * 25 } })
    }
  }

  function arrive(comer) {
    const k = KINDS[comer.kind]
    run.pale.push({ kind: comer.kind, bearing: comer.bearing, weave: comer.weave, dist: START, hp: k.hp, walk: 0, rustle: rng(), flick: 0 })
  }

  function scatter(a, p) {
    a.gone = true
    run.scattered += 1
    for (let k = 0; k < 6; k += 1) run.puffs.push({ x: p.x + (rng() - 0.5) * 0.6, z: p.z + (rng() - 0.5) * 0.6, y: 0.3 + rng() * (a.kind === 'tall' ? 3.5 : a.kind === 'low' ? 0.4 : 1.8), t: 0, up: 0.5 + rng() * 0.6 })
  }

  function shake() {
    const r = run
    const hits = r.pale.filter((a) => !a.gone && a.dist < SHAKE.reach && Math.abs(relOf(posOf(a))) < SHAKE.cone)
    for (const a of hits) {
      const p = posOf(a)
      a.hp -= 1
      if (a.hp > 0) {
        // (a tall one: it falters, and steps back)
        a.dist = Math.min(START, a.dist + 3)
        a.flick = 0.5
      } else if (a.kind === 'parting') {
        // it comes apart in two, which come on from either side
        a.gone = true
        r.scattered += 1
        for (const side of [-1, 1]) r.pale.push({ kind: 'half', bearing: a.bearing + side * 0.35, weave: a.weave + side, dist: a.dist + 1.5, hp: 1, walk: 0, rustle: rng(), flick: 0.3 })
      } else scatter(a, p)
    }
    r.settle = r.settleMax = hits.length ? SHAKE.hit : SHAKE.miss
    r.shakeT = 0.35
    for (let k = 0; k < 5; k += 1) {
      const b = r.yaw + (rng() - 0.5) * SHAKE.cone * 2
      r.straw.push({ x: r.at.x + Math.cos(b) * 0.6, z: r.at.z + Math.sin(b) * 0.6, y: 1.4 + rng() * 0.6, vx: Math.cos(b) * (2 + rng() * 2), vz: Math.sin(b) * (2 + rng() * 2), vy: 1 + rng(), t: 0 })
    }
    sound.play('leaf', { volume: 0.35, rate: 1.15 })
    if (hits.length) sound.play('flutter', { volume: 0.15, rate: 0.7 })
  }

  async function end(kept) {
    const r = run
    hud.phase = 'over'
    const score = r.scattered * 10 + r.held * 100 + (kept ? 300 : 0)
    const message = kept ? `The field is kept: all seven waves. You scattered ${r.scattered}.` : `Three came through, in the ${ORDINAL[r.wave]} wave. You scattered ${r.scattered}.`
    const result = await finish({ score, keepsake: { waves: r.held, scattered: r.scattered, field: kept } })
    hud.end = { score, message, ...(result || {}) }
  }

  function draw(dyn) {
    const r = run
    const H = terrain.height
    for (const a of r.pale) {
      if (a.gone) continue
      const k = KINDS[a.kind]
      const p = posOf(a)
      const frame = Math.floor(a.walk * 1.6) % 2
      const emerge = Math.min(1, (START - a.dist) / 2 + 0.25) // (stepping out of the trees)
      const flick = a.flick > 0 && Math.floor(a.flick * 20) % 2 ? 0.35 : 1
      dyn?.add(`${k.sprite}_${frame}`, p.x, H(p.x, p.z), p.z, k.width, { opacity: emerge * flick * (k.opacity ?? 1), flip: a.kind === 'low' && Math.sin(a.walk * 0.45 + a.weave) > 0 })
    }
    for (const c of r.crows) {
      if (c.state === 'sit') dyn?.add('crow_sit', c.spot.x, H(c.spot.x, c.spot.z), c.spot.z, 0.8)
      else if (c.state === 'flush' || (c.state === 'land' && c.t > 0)) {
        const p = crowAt(c)
        dyn?.add(Math.floor(c.t * 8) % 2 ? 'crow_0' : 'crow_1', p.x, p.y, p.z, 1.5, { flip: p.vx < 0 })
      }
    }
    for (const f of r.puffs) dyn?.add('spirit', f.x, H(f.x, f.z) + f.y + f.t * f.up, f.z, 0.35, { tint: [0.86, 0.9, 1], opacity: Math.max(0, 1 - f.t) })
    for (const s of r.straw) dyn?.add('leaf_small', s.x, H(s.x, s.z) + s.y, s.z, 0.18, { tint: [0.9, 0.78, 0.45] })
  }

  function crowAt(c) {
    const H = terrain.height
    if (c.state === 'flush') {
      // up and away, out of the field
      const x = c.spot.x + c.out.x * c.t * 6
      const z = c.spot.z + c.out.z * c.t * 6
      return { x, z, y: H(c.spot.x, c.spot.z) + 0.3 + c.t * 3.2, vx: c.out.x }
    }
    const u = Math.min(1, c.t / c.dur)
    const x = c.from.x + (c.spot.x - c.from.x) * u
    const z = c.from.z + (c.spot.z - c.from.z) * u
    return { x, z, y: H(x, z) + 0.2 + 9 * (1 - u) * (1 - u) + Math.sin(u * Math.PI) * 1.2, vx: c.spot.x - c.from.x }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    start(spot) {
      const site = spot.site
      const yaw = spot.yaw ?? 0
      run = { at: { x: site.x, z: site.z }, yaw, yaw0: yaw, t: 0, waves: wavesFor(day), wave: 0, phase: 'breath', phaseT: 0, queue: [], waveT: 0, pale: [], crows: [], puffs: [], straw: [], scattered: 0, through: 0, held: 0, settle: 0, settleMax: 1, shakeT: 0, veil: 0 }
      for (let k = 0; k < CROWS; k += 1) run.crows.push({ state: 'sit', spot: crowSpot(), t: 0 })
      Object.assign(hud, { phase: 'play', end: null })
      walker = null
      sound.loop('night', { volume: 0.25 })
    },

    stop() {
      // the haunting, most times: walk away, and something walks beside you a while
      if (run && rng() < 0.65) walker = { home: { ...run.at }, last: null, t: 0, ghost: null }
      run = null
      hud.phase = 'off'
      sound.stopLoop('night')
    },

    /** Looking out through the scarecrow's eyes (and shaken, when it shakes). */
    get view() {
      if (!run) return null
      const y = terrain.height(run.at.x, run.at.z) + EYE
      const j = run.shakeT > 0 ? Math.sin(run.t * 70) * 0.05 * (run.shakeT / 0.35) : 0
      const yaw = run.yaw + j
      return { from: [run.at.x, y + j * 0.5, run.at.z], at: [run.at.x + Math.cos(yaw) * 10, y - 0.9, run.at.z + Math.sin(yaw) * 10] }
    },

    /** A cold pale wash over everything, when one comes through you. */
    get veil() {
      return run ? run.veil : 0
    },

    /** input: {pressed, held: {left, right}} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
      r.t += dt
      r.veil = Math.max(0, r.veil - dt * 1.2)
      r.shakeT = Math.max(0, r.shakeT - dt)
      for (const f of r.puffs) f.t += dt
      r.puffs = r.puffs.filter((f) => f.t < 1)
      for (const s of r.straw) {
        s.t += dt
        s.vy -= 6 * dt
        s.x += s.vx * dt
        s.z += s.vz * dt
        s.y = Math.max(0.05, s.y + s.vy * dt)
      }
      r.straw = r.straw.filter((s) => s.t < 1.2)
      for (const c of r.crows) {
        if (c.state === 'flush' || c.state === 'land') c.t += dt
        if (c.state === 'flush' && c.t > 3) c.state = 'gone'
        if (c.state === 'land' && c.t >= c.dur) c.state = 'sit'
      }
      draw(dyn)
      if (hud.phase !== 'play') return
      r.yaw += ((input.held?.right ? 1 : 0) - (input.held?.left ? 1 : 0)) * TURN * dt
      r.settle = Math.max(0, r.settle - dt)
      if (input.pressed && r.settle <= 0) shake()

      if (r.phase === 'breath') {
        r.phaseT += dt
        if (r.phaseT >= (r.wave === 0 ? 3 : BREATH)) {
          r.phase = 'wave'
          r.waveT = 0
          r.queue = [...r.waves[r.wave].comers]
        }
      } else {
        r.waveT += dt
        while (r.queue.length && r.queue[0].at <= r.waveT) arrive(r.queue.shift())
      }

      const speed = r.waves[r.wave].speed
      for (const a of r.pale) {
        if (a.gone) continue
        a.flick = Math.max(0, a.flick - dt)
        const p = posOf(a)
        const rel = relOf(p)
        // the still one only moves while you aren't looking at it
        const v = a.kind === 'still' && Math.abs(rel) < VIEW ? 0 : speed * KINDS[a.kind].speed
        a.dist -= v * dt
        a.walk += v * dt
        if (v > 0 && (a.rustle -= dt) <= 0) {
          // you hear them in the dead stalks, from the side they're on
          a.rustle = 0.7 + a.dist * 0.05 + rng() * 0.5
          sound.play('leaf', { volume: Math.max(0.05, 0.3 - a.dist * 0.013), rate: 0.6 + rng() * 0.25, pan: Math.sin(rel) })
        }
        // the crows know: they burst up as one passes near
        for (const c of r.crows) {
          if (c.state !== 'sit' || Math.hypot(c.spot.x - p.x, c.spot.z - p.z) > 2.3) continue
          const out = Math.atan2(c.spot.z - r.at.z, c.spot.x - r.at.x)
          Object.assign(c, { state: 'flush', t: 0, out: { x: Math.cos(out), z: Math.sin(out) } })
          sound.play('flutter', { volume: 0.4, rate: 0.85 + rng() * 0.3, pan: Math.sin(relOf(c.spot)) })
        }
        if (a.dist <= REACH) {
          // through: it walks into the scarecrow, and through you
          a.gone = true
          r.through += 1
          r.veil = 0.85
          sound.play('leaf', { volume: 0.45, rate: 0.5 })
          sound.chime(note(-6), { volume: 0.05, duration: 1.4 })
        }
      }
      r.pale = r.pale.filter((a) => !a.gone)
      if (r.through >= THROUGH) return end(false)

      if (r.phase === 'wave' && !r.queue.length && !r.pale.length) {
        r.held += 1
        sound.chime(note(r.held + 2), { volume: 0.05 })
        if (r.held >= WAVES) return end(true)
        r.wave += 1
        r.phase = 'breath'
        r.phaseT = 0
        landCrows()
      }

      // what's happening, and a word about the one close behind you
      const behind = r.pale.map((a) => ({ a, rel: relOf(posOf(a)) })).filter(({ a, rel }) => a.dist < 6 && Math.abs(rel) > VIEW).sort((x, y) => x.a.dist - y.a.dist)[0]
      const waiting = r.pale.length && r.pale.every((a) => a.kind === 'still' && a.dist > SHAKE.reach && Math.abs(relOf(posOf(a))) < VIEW)
      hud.lines = [
        `Wave ${r.wave + 1} of ${WAVES} · ${r.scattered} scattered · ${r.through} of ${THROUGH} through`,
        r.phase === 'breath' ? (r.wave === 0 ? 'Something is coming out of the trees. Face it, and shake.' : 'Something’s moving in the trees again…') : behind ? `Close behind you, on your ${behind.rel > 0 ? 'right' : 'left'}…` : waiting ? 'It won’t come while you watch it…' : r.settle > 0 ? 'The straw settles…' : 'Space to shake',
      ]
      hud.meter = r.settle > 0 ? 1 - r.settle / r.settleMax : 1
    },

    /** After you've stepped out, walking away: a pale thing walks along the treeline beside you, keeping pace, a while. */
    ambient(dt, dyn, cam) {
      if (!walker || run) return
      const w = walker
      w.t += dt
      const dx = w.last ? cam.x - w.last.x : 0
      const dz = w.last ? cam.z - w.last.z : 0
      const moved = Math.hypot(dx, dz)
      w.last = { x: cam.x, z: cam.z }
      if (!w.ghost) {
        if (w.t > 40) walker = null
        else if (Math.hypot(cam.x - w.home.x, cam.z - w.home.z) > 10 && moved > 0.02) {
          // off to one side, at the edge of where you're looking: there to be glimpsed, not seen
          const facing = cam.yaw ?? Math.atan2(dz, dx)
          const side = rng() < 0.5 ? 1 : -1
          w.ghost = { x: cam.x + Math.cos(facing + side * 0.6) * 13, z: cam.z + Math.sin(facing + side * 0.6) * 13, t: 0, seen: 0, walk: 0 }
        }
        return
      }
      const gh = w.ghost
      gh.t += dt
      gh.x += dx // keeping pace with you
      gh.z += dz
      gh.walk += moved
      if (cam.yaw !== undefined && Math.abs(wrap(Math.atan2(gh.z - cam.z, gh.x - cam.x) - cam.yaw)) < 0.2) gh.seen += dt
      if (gh.t > 7 || gh.seen > 0.5) {
        walker = null // and then it isn't there
        return
      }
      dyn?.add(`pale_${Math.floor(gh.walk * 1.6) % 2}`, gh.x, terrain.height(gh.x, gh.z), gh.z, 0.75, { opacity: Math.min(1, gh.t) * 0.85 })
    },

    get debug() {
      return run
    },
    get walker() {
      return walker
    },

    dispose() {
      this.stop()
      walker = null
    },
  }
}
