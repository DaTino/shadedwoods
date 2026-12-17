/**
 * Stepping Stones (the stream's stepping-stone crossings, on days the stream has one). Played on the
 * real crossing, in the woods: the current pushes the stones about, sliding them up and down the
 * stream. Hop from stone to stone (Space), timing each hop for when the next one swings close. Your
 * stone rocks under you: lean against it (← →) or you lose your balance, and the longer you stand the
 * worse it rocks. Each crossing the stream rises: the stones swing wider and faster, mossy ones turn
 * up (land on one and you start to slide: hop off quick), some dip under the water now and then, and
 * logs come down the current (one that reaches your stone knocks you off, unless you hop as it comes).
 * Fall in, and you're swept down the stream a while, and wash up on the bank. Pick up whatever the
 * stream has left on the stones as you go.
 *
 * The haunting: swept down, now and then, faint lights glimmer in the water beside you, as if
 * lanterns lay on the streambed; gone when you wash up.
 *
 * deps: {terrain, woods, crossings (the scene's [{bridge, group}]), sound, finish, rng}
 */
import * as THREE from 'three'
import { reactive } from 'vue'
import { closestPoint, cumulative, pointAt } from '../map/geometry.js'
import { note } from './kit.js'

const EYE = 1.5
export const REACH = 0.95 // how far up or down the stream the next stone may be, and still be reached
const HOP = 0.35
/** Your balance: how hard your stone pushes you (more, the longer you stand), how a lean grows on its own, how hard you can lean back. */
export const BALANCE = { push: 0.35, grow: 0.4, tip: 0.6, lean: 1.7, jolt: 0.35 }
export const SLICK = 2.5 // seconds on a mossy stone before you slide off it
export const SINK = { up: [5, 7.5], warn: 1, under: 1.3, rise: 0.5 }
export const SWEPT = 7 // seconds carried down the stream
const SWEEP = 22 // and how far
const LOGS_FROM = 2 // the crossing the logs start coming on (the third)

/** How the stream runs at crossing n (0 the first): how far the stones swing, how fast. */
export const streamAt = (n) => ({ amp: Math.min(1.8, 0.55 + 0.07 * n), speed: Math.min(1.8, 1 + 0.05 * n) })

/** Which stones are mossy, which sink, at crossing n (more of both as the stream rises). */
export function stonesFor(n, rng) {
  const moss = n >= 6 ? 2 : n >= 1 ? 1 : 0
  const sink = n >= 8 ? 2 : n >= 3 ? 1 : 0
  const order = [0, 1, 2, 3].sort(() => rng() - 0.5)
  return [0, 1, 2, 3].map((k) => (order.indexOf(k) < moss ? 'moss' : order.indexOf(k) < moss + sink ? 'sink' : 'plain'))
}

export const STEPPING_STONES = {
  id: 'steppingstones',
  title: 'Stepping Stones',
  fieldNote: 'A stream moves its stones most in spring, when the snowmelt runs high.',
  help: 'Space (or ↑, or tap) to hop when the next stone swings close · ← → to keep your balance · mind the moss, the sinking stones and the logs · Esc to stop',
  sounds: ['lapping', 'splash', 'leaf', 'knock'],

  /** The keepsake: your best run across and back. */
  drawKeepsake(g, { crossings = 0, finds = 0 }, w, h) {
    g.fillStyle = '#2a3a4a'
    g.fillRect(2, h / 2 - 6, w - 4, 12)
    g.fillStyle = '#6a6a70'
    for (let k = 0; k < 4; k += 1) g.fillRect(12 + k * 13, h / 2 - 3 + (k % 2) * 2, 7, 4)
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(`${crossings} across${finds ? ` · ${finds} finds` : ''}`, 3, h - 3)
  },
}

export function createSteppingStones({ terrain, woods, crossings = [], sound, finish, rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, lean: null, end: null })
  const stones = crossings.filter((c) => c.bridge.kind === 'stones')
  const pts = woods.stream.points
  const cum = cumulative(pts)
  const total = cum[cum.length - 1]
  const half = (woods.stream.width ?? 3) / 2
  let run = null
  let landed = null // where you washed up, for the walk on from there
  let moss = null // (the mossy stones' look: the stone's own, greened)

  const levelAt = (s) => {
    const levels = terrain.streamLevels
    if (!levels) return 0
    const p = pointAt(pts, cum, s)
    const i = Math.min(levels.length - 2, p.seg)
    const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1)
    return levels[i] + (levels[i + 1] - levels[i]) * Math.max(0, Math.min(1, t))
  }
  const streamPoint = (s, u) => {
    const p = pointAt(pts, cum, s)
    return { x: p.x - p.tz * u, z: p.z + p.tx * u, tx: p.tx, tz: p.tz }
  }

  /** Where index k is right now (−1 the near bank, 0–3 the stones, 4 the far bank), in the world. */
  function placeOf(k) {
    const r = run
    const b = r.bridge
    const ax = [Math.cos(b.angle), Math.sin(b.angle)]
    const az = [-Math.sin(b.angle), Math.cos(b.angle)]
    let lx
    let lz = 0
    let y = r.water + 0.37
    if (k < 0 || k > 3) {
      lx = (k < 0 ? -1 : 1) * (b.span / 2 + 1.2)
      y = terrain.height(b.x + ax[0] * lx, b.z + ax[1] * lx)
    } else {
      const m = r.meshes[k]
      lx = m.position.x
      lz = m.position.z
      y -= r.sink[k].depth
    }
    return { x: b.x + ax[0] * lx + az[0] * lz, z: b.z + ax[1] * lx + az[1] * lz, y, lx, lz }
  }

  function setMoss(r) {
    r.meshes.forEach((m, k) => {
      if (!m.material?.uniforms?.uColor) return
      if (r.kinds[k] !== 'moss') m.material = r.rest[k].material
      else {
        if (!moss) {
          const base = r.rest[k].material
          const c = base.uniforms.uColor.value.clone()
          moss = new THREE.ShaderMaterial({ vertexShader: base.vertexShader, fragmentShader: base.fragmentShader, uniforms: { ...base.uniforms, uColor: { value: new THREE.Color(c.r * 0.62, c.g * 0.95, c.b * 0.5) } } })
        }
        m.material = moss
      }
    })
  }

  /** The stream rises: crossing n's stones (mossy, sinking, plain), its current, its logs. */
  function rise(r) {
    r.stream = streamAt(r.crossings)
    r.kinds = stonesFor(r.crossings, rng)
    r.sink = r.kinds.map((kind) => ({ kind, phase: 'up', t: 0, dur: SINK.up[0] + rng() * (SINK.up[1] - SINK.up[0]), depth: 0 }))
    setMoss(r)
  }

  async function end(message) {
    const r = run
    hud.phase = 'over'
    hud.lean = null
    hud.meter = null
    const score = r.crossings * 20 + r.finds * 5
    const result = await finish({ score, keepsake: { crossings: r.crossings, finds: r.finds } })
    hud.end = { score, message, ...(result || {}) }
  }

  /** Into the stream: carried away down it, and (at the end) washed up on a bank. */
  function fall(why) {
    const r = run
    const p = r.hop ? placeOf(r.hop.to) : placeOf(r.at)
    const near = closestPoint(pts, cum, [p.x, p.z])
    const at = pointAt(pts, cum, near.s)
    const u0 = -(p.x - at.x) * at.tz + (p.z - at.z) * at.tx
    const far = Math.max(4, Math.min(SWEEP, total - 3 - near.s))
    const lights = rng() < 0.7 ? Array.from({ length: 6 }, (_, k) => ({ s: near.s + 4 + ((far - 6) * (k + rng() * 0.6)) / 6, u: (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.9), ph: rng() * 6 })) : []
    r.swept = { why, t: 0, s0: near.s, u0, far, side: rng() < 0.5 ? -1 : 1, lights }
    r.hop = null
    hud.lean = null
    hud.meter = null
    hud.lines = [why, 'Into the stream! Carried away…']
    sound.play('splash', { volume: 0.6 })
  }

  /** Swept down: where you are, t seconds after you fell in. */
  function sweptAt(sw, t) {
    const u = Math.min(1, t / SWEPT)
    const ease = 1 - (1 - u) ** 2
    const s = sw.s0 + sw.far * ease
    // out to the middle of the current, then (near the end) in toward a bank, and up onto it
    const toBank = Math.max(0, (u - 0.7) / 0.3)
    const lateral = sw.u0 * Math.max(0, 1 - u * 4) + sw.side * (half + 1.6) * toBank * toBank
    const p = streamPoint(s, lateral)
    const water = levelAt(s)
    const out = Math.max(0, (u - 0.88) / 0.12)
    const y = water + 0.25 + Math.sin(t * 5) * 0.06 * (1 - out) + (terrain.height(p.x, p.z) + EYE - water - 0.25) * out * out
    return { ...p, s, y, u }
  }

  function arriveOn(r) {
    r.at = r.hop.to
    const jolt = r.hop.jolt
    r.hop = null
    r.standT = 0
    sound.play('leaf', { volume: 0.15, rate: 0.7 })
    if (r.at >= 0 && r.at <= 3) {
      if (r.sink[r.at].phase === 'under') return fall('The stone was under the water.')
      const log = r.logs.find((l) => Math.abs(l.lx - placeOf(r.at).lx) < 0.95 && Math.abs(l.lz - placeOf(r.at).lz) < 0.6)
      if (log) return fall('A log was going by that stone.')
      r.lean = r.lean * 0.4 + jolt // landing: the farther the stone had swung, the harder the jolt
      r.slick = r.kinds[r.at] === 'moss' ? SLICK * Math.max(0.65, 1 - 0.05 * r.crossings) : null
    } else {
      r.lean = 0
      r.slick = null
    }
    const found = r.items.findIndex((it) => it.on === r.at)
    if (found >= 0) {
      r.items.splice(found, 1)
      r.finds += 1
      sound.chime(note(r.finds + 2), { volume: 0.04 })
    }
    if (r.at === 4 || (r.at === -1 && r.crossings > 0)) {
      r.crossings += 1
      r.dir = -r.dir
      sound.chime(note(r.crossings + 4), { volume: 0.05, duration: 0.7 })
      rise(r)
    }
  }

  function draw(r, dyn) {
    for (const it of r.items) {
      const p = placeOf(it.on)
      dyn?.add(it.kind === 'leaf' ? 'leaf_small' : 'spirit', p.x, p.y + 0.02, p.z, it.kind === 'leaf' ? 0.35 : 0.14, it.kind === 'leaf' ? {} : { tint: [1, 0.9, 0.6] })
    }
    const b = r.bridge
    for (const l of r.logs) {
      const x = b.x + Math.cos(b.angle) * l.lx - Math.sin(b.angle) * l.lz
      const z = b.z + Math.sin(b.angle) * l.lx + Math.cos(b.angle) * l.lz
      dyn?.add('log', x, r.water - 0.12, z, l.len, { flip: l.flip })
    }
    // a stone about to go under: bubbles round it
    r.sink.forEach((sk, k) => {
      if (sk.phase !== 'warn') return
      const p = placeOf(k)
      for (let j = 0; j < 3; j += 1) {
        const a = r.t * 3 + j * 2.1
        dyn?.add('spirit', p.x + Math.cos(a) * 0.9, r.water + 0.05 + ((r.t * 2 + j) % 1) * 0.15, p.z + Math.sin(a) * 0.9, 0.12, { tint: [0.8, 0.9, 1], opacity: 0.7 })
      }
    })
    // the haunting: swept down, lights glimmering in the water beside you
    const sw = r.swept
    if (sw && sw.t < SWEPT * 0.85) {
      for (const l of sw.lights) {
        const p = streamPoint(l.s, l.u)
        dyn?.add('spirit', p.x, levelAt(l.s) - 0.06, p.z, 0.32, { tint: [1, 0.82, 0.45], opacity: 0.35 + 0.25 * Math.sin(r.t * 3 + l.ph) })
      }
    }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    /** Standing at a stepping-stone crossing? -> {place, crossing} or null. */
    spotAt(x, z) {
      const c = stones.find((s) => Math.hypot(s.bridge.x - x, s.bridge.z - z) < s.bridge.span / 2 + 2)
      return c ? { place: `stones-${woods.bridges.indexOf(c.bridge)}`, crossing: c } : null
    },

    start(spot) {
      const { bridge, group } = spot.crossing
      const meshes = group.children.slice(0, 4)
      const near = closestPoint(pts, cum, [bridge.x, bridge.z])
      const at = pointAt(pts, cum, near.s)
      run = {
        bridge,
        group,
        meshes,
        rest: meshes.map((m) => ({ x: m.position.x, z: m.position.z, y: m.position.y ?? 0.12, rz: m.rotation.z, material: m.material })),
        water: group.position.y,
        motion: meshes.map(() => ({ w: 0.9 + rng() * 0.8, phase: rng() * 6, a: 0 })),
        amp: streamAt(0).amp,
        at: -1,
        dir: 1,
        hop: null,
        t: 0,
        crossings: 0,
        finds: 0,
        items: [],
        nextItem: 3,
        logs: [],
        nextLog: 4,
        lean: 0,
        standT: 0,
        slick: null,
        swept: null,
        // which way the water runs past the crossing, along the stones' slide (+1 or −1)
        flowLz: Math.sign(-Math.sin(bridge.angle) * at.tx + Math.cos(bridge.angle) * at.tz) || 1,
      }
      rise(run)
      landed = null
      Object.assign(hud, { phase: 'play', end: null, lean: null, meter: null })
      sound.loop('lapping', { volume: 0.35 })
    },

    stop() {
      // the stones go back to where they lie, as they were
      run?.meshes.forEach((m, k) => {
        const rest = run.rest[k]
        m.position.x = rest.x
        m.position.z = rest.z
        if (m.position.y !== undefined) m.position.y = rest.y
        m.rotation.z = rest.rz
        if (rest.material) m.material = rest.material
      })
      run = null
      hud.phase = 'off'
      sound.stopLoop('lapping')
    },

    /** Where you washed up (after a fall), for the walk on from there; null otherwise. */
    get landed() {
      return landed
    },

    /** Where the camera is: on your stone, looking across (swaying as you lean); or swept down the stream. */
    get view() {
      if (!run) return null
      const r = run
      if (r.swept) {
        const sw = r.swept
        const p = sweptAt(sw, sw.t)
        if (p.u >= 1) {
          // washed up: looking back up the stream, the way you came
          const back = streamPoint(Math.max(0, p.s - 8), 0)
          return { from: [p.x, p.y, p.z], at: [back.x, levelAt(p.s) + 0.4, back.z] }
        }
        const ahead = streamPoint(Math.min(total, p.s + 6), Math.sin(sw.t * 1.3) * 0.8)
        return { from: [p.x, p.y, p.z], at: [ahead.x, p.y - 0.15 + Math.sin(sw.t * 2.3) * 0.2, ahead.z] }
      }
      let p = placeOf(r.at)
      if (r.hop) {
        const q = placeOf(r.hop.to)
        const u = Math.min(1, r.hop.t / HOP)
        p = { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, y: p.y + (q.y - p.y) * u + Math.sin(u * Math.PI) * 0.5 }
      }
      const b = r.bridge
      const ax = [Math.cos(b.angle) * r.dir, Math.sin(b.angle) * r.dir]
      // leaning: the view sways to the side you're tipping
      const side = [-ax[1], ax[0]]
      const sway = r.lean * 0.3
      return { from: [p.x + side[0] * sway, p.y + EYE - Math.abs(sway) * 0.2, p.z + side[1] * sway], at: [p.x + ax[0] * 6 + side[0] * sway * 2, p.y + EYE - 1.4, p.z + ax[1] * 6 + side[1] * sway * 2] }
    },

    /** input: {pressed, taps, held: {left, right}} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
      // the current moves the stones: sliding up and down the stream, rocking; some go under, now and then.
      // (each stone keeps its own swing, so when the stream rises they swing faster and wider from where they are)
      if (hud.phase === 'play' && !r.swept) r.amp += Math.sign(r.stream.amp - r.amp) * Math.min(Math.abs(r.stream.amp - r.amp), dt * 0.15)
      r.meshes.forEach((m, k) => {
        const mo = r.motion[k]
        const sk = r.sink[k]
        mo.a += mo.w * r.stream.speed * dt
        m.position.z = r.rest[k].z + Math.sin(mo.a + mo.phase) * r.amp
        m.rotation.z = Math.sin(mo.a * 2 + mo.phase) * 0.06 * (1 + r.amp)
        if (m.position.y !== undefined) m.position.y = r.rest[k].y - sk.depth
        if (sk.phase === 'warn') m.position.x = r.rest[k].x + Math.sin(r.t * 40) * 0.04
        else m.position.x = r.rest[k].x
      })
      draw(r, dyn)
      if (r.swept) {
        const sw = r.swept
        sw.t += dt
        r.t += dt
        if (sw.t >= SWEPT && hud.phase === 'play') {
          const p = sweptAt(sw, SWEPT)
          const back = streamPoint(Math.max(0, p.s - 8), 0)
          landed = { x: p.x, z: p.z, yaw: Math.atan2(back.z - p.z, back.x - p.x) }
          end(`${sw.why} Swept down the stream, you washed up on the bank. ${r.crossings} crossing${r.crossings === 1 ? '' : 's'}${r.finds ? `, ${r.finds} found` : ''}.`)
        }
        return
      }
      if (hud.phase !== 'play') return
      r.t += dt

      // the sinking stones: up a while; a warning (bubbles, a shudder); under; up again
      for (const sk of r.sink) {
        if (sk.kind !== 'sink') continue
        sk.t += dt
        if (sk.phase === 'up' && sk.t >= sk.dur) Object.assign(sk, { phase: 'warn', t: 0 })
        else if (sk.phase === 'warn' && sk.t >= SINK.warn) Object.assign(sk, { phase: 'under', t: 0 })
        else if (sk.phase === 'under' && sk.t >= SINK.under) Object.assign(sk, { phase: 'rise', t: 0 })
        else if (sk.phase === 'rise' && sk.t >= SINK.rise) Object.assign(sk, { phase: 'up', t: 0, dur: SINK.up[0] + rng() * (SINK.up[1] - SINK.up[0]) })
        sk.depth = sk.phase === 'under' ? 0.6 : sk.phase === 'rise' ? 0.6 * (1 - sk.t / SINK.rise) : sk.phase === 'warn' ? 0.1 * (sk.t / SINK.warn) : 0
      }

      // logs, coming down the current, from the third crossing on
      if (r.crossings >= LOGS_FROM && (r.nextLog -= dt) <= 0) {
        const lane = rng() < 0.6 ? placeOf(Math.max(0, Math.min(3, r.at + (rng() < 0.5 ? 0 : r.dir)))).lx : placeOf(Math.floor(rng() * 4)).lx
        r.logs.push({ lx: lane + (rng() - 0.5) * 0.4, lz: -12 * r.flowLz, speed: (1.6 + rng() * 0.8) * r.stream.speed, len: 1.4 + rng(), flip: rng() < 0.5, hit: new Set() })
        r.nextLog = (7 + rng() * 4) / r.stream.speed
      }
      for (const l of r.logs) {
        l.lz += l.speed * r.flowLz * dt
        if (!l.heard && Math.abs(l.lz) < 6) {
          // you hear it before you see it: knocking along in the current, off to one side
          l.heard = true
          sound.play('splash', { volume: 0.18, rate: 1.4, pan: Math.max(-1, Math.min(1, (l.lz * r.dir) / 4)) })
        }
        for (let k = 0; k < 4; k += 1) {
          const p = placeOf(k)
          if (l.hit.has(k) || Math.abs(l.lx - p.lx) > 0.95 || Math.abs(l.lz - p.lz) > 0.6) continue
          l.hit.add(k)
          l.flip = !l.flip // (it knocks against the stone, and swings round)
          l.lz -= 0.3 * r.flowLz
          sound.play('knock', { volume: 0.25, rate: 0.6 + rng() * 0.2 })
          if (r.at === k && !r.hop) {
            fall('A log knocked you off your stone.')
            return
          }
        }
      }
      r.logs = r.logs.filter((l) => Math.abs(l.lz) < 13)

      if (r.hop) {
        r.hop.t += dt
        if (r.hop.t >= HOP) arriveOn(r)
        if (r.swept) return
      } else if (input.pressed || input.taps?.has('up')) {
        const to = r.at + r.dir
        const here = placeOf(r.at)
        const there = placeOf(to)
        const gap = Math.abs(there.lz - here.lz) // (a bank doesn't move: its lz is 0)
        if (gap < REACH) r.hop = { to, t: 0, jolt: (there.lz - here.lz) * BALANCE.jolt * r.dir }
        else return fall('Too far: you missed the stone.')
      }

      // standing on a stone: it rocks you, more the longer you stand; lean against it with ← →
      if (!r.hop && r.at >= 0 && r.at <= 3) {
        r.standT += dt
        const mo = r.motion[r.at]
        const rock = Math.sin(mo.a * 2 + mo.phase)
        const push = BALANCE.push * (1 + 0.2 * r.crossings) * (1 + r.standT * BALANCE.grow)
        const lean = (input.held?.right ? 1 : 0) - (input.held?.left ? 1 : 0)
        r.lean += (rock * push + r.lean * BALANCE.tip + lean * BALANCE.lean) * dt
        if (Math.abs(r.lean) >= 1) return fall('You lost your balance.')
        if (r.slick !== null && (r.slick -= dt) <= 0) return fall('You slid off the moss.')
        if (r.sink[r.at].phase === 'under') return fall('Your stone went under.')
      } else if (!r.hop) r.lean *= Math.max(0, 1 - dt * 4)

      // what the stream carries down, left on a stone
      if ((r.nextItem -= dt) <= 0) {
        const on = Math.floor(rng() * 4)
        if (!r.items.some((it) => it.on === on) && on !== r.at) r.items.push({ on, kind: rng() < 0.6 ? 'leaf' : 'seed' })
        r.nextItem = 4 + rng() * 4
      }

      // what's happening: the worst first
      const onStone = r.at >= 0 && r.at <= 3 && !r.hop
      const next = r.at + r.dir
      const coming = r.logs.find((l) => onStone && Math.abs(l.lx - placeOf(r.at).lx) < 0.95 && (placeOf(r.at).lz - l.lz) * r.flowLz > 0 && (placeOf(r.at).lz - l.lz) * r.flowLz < 6)
      const say = onStone && r.sink[r.at].phase === 'warn'
        ? 'Your stone is going under!'
        : coming
          ? 'A log’s coming down at you: hop!'
          : onStone && r.slick !== null
            ? 'Slick with moss: hop off, quick!'
            : next >= 0 && next <= 3 && r.sink[next].phase === 'under'
              ? 'The next stone is under the water…'
              : onStone && Math.abs(r.lean) > 0.55
                ? `You’re tipping ${r.lean > 0 ? 'right: lean ←' : 'left: lean →'}`
                : 'Hop when the next stone swings close'
      hud.lines = [`${r.crossings} crossing${r.crossings === 1 ? '' : 's'} · ${r.finds} found${r.crossings ? ' · the stream is rising' : ''}`, say]
      hud.lean = onStone ? r.lean : null
      hud.meter = onStone && r.slick !== null ? Math.max(0, r.slick / SLICK) : null
    },

    get debug() {
      return run
    },

    dispose() {
      this.stop()
      moss?.dispose()
      moss = null
    },
  }
}
