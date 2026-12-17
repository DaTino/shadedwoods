/**
 * Echo (Coldbreath Sink, at dusk or night). You're a bat, flying on down the cave under the sink, seen
 * from your own eyes. It's black. Tap to click: the rock close by lights up as a scatter of points
 * where the echo touches it. Hold to call: the cave lights up far ahead. The points fade, but stay
 * where they were in the cave, so you fly on by what you last heard. ← → and ↑ ↓ steer.
 *
 * Catch moths. They have ears: every call warns the moths in earshot (a click only the nearest; a
 * call, most of what it shows you), and a warned moth dodges for a while. And an echo shows a moth
 * where it was when the sound reached it. So find one with a call from far off, and close in on it in
 * silence. Calling takes breath, a little for a click and a lot for a call, and it comes back slowly.
 * The cave twists more and narrows the deeper you go, with stone hanging from the roof and rising
 * from the floor. Three bumps into the rock and you flutter back out.
 *
 * The haunting: now and then an echo comes back from something hanging in the dark. Call again and
 * there's nothing there.
 */
import { clamp, note, px, seeded } from './kit.js'

const W = 160
const H = 120
const F = 78 // the lens: pixels across for a unit across, a unit away
export const SOUND = 40 // how fast an echo spreads, units a second
export const CLICK = { range: 9, earshot: 6, breath: 0.12, fade: 1.4 }
export const CALL = { range: 34, earshot: 20, breath: 0.45, fade: 2.2 }
export const HOLD = 0.25 // hold this long and a click becomes a call
export const BUMPS = 3
const DZ = 1.2 // rings of rock, this far apart
const RING = 22 // points round each ring
const STEER = 6.5

/** Today's cave: where its middle runs, how wide it is, and the stone hanging or rising in it. */
export function caveFor(day) {
  const r = seeded(day, 'echo')
  const ph = Array.from({ length: 6 }, () => r() * Math.PI * 2)
  const deep = (z) => clamp(z / 400, 0, 1)
  const cave = {
    x: (z) => (2 + 3.4 * deep(z)) * (Math.sin(z * 0.045 + ph[0]) + 0.5 * Math.sin(z * 0.11 + ph[1])),
    y: (z) => (1 + 2.5 * deep(z)) * (0.8 * Math.sin(z * 0.06 + ph[2]) + 0.4 * Math.sin(z * 0.15 + ph[3])),
    r: (z) => Math.max(2.6, 5 - 2 * deep(z)) + 0.5 * Math.sin(z * 0.13 + ph[4]),
    spikes: [],
  }
  // stone hanging from the roof and rising from the floor, more of it deeper in
  for (let z = 30; z < 4000; z += 14 - 8 * deep(z) + r() * 10) {
    const fromRoof = r() < 0.6
    cave.spikes.push({ z, ang: (fromRoof ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 1.2, len: 0.35 + r() * 0.35 })
  }
  return cave
}

/** Is (x, y) at depth z clear of the rock (with room to spare)? */
export function clear(cave, x, y, z, room = 0.45) {
  if (Math.hypot(x - cave.x(z), y - cave.y(z)) > cave.r(z) - room) return false
  for (const sp of cave.spikes) {
    if (Math.abs(sp.z - z) > 0.7) continue
    if (sp.z > z + 1 || sp.z < z - 1) continue
    const tip = spikeTip(cave, sp, 1)
    const base = spikeTip(cave, sp, 0)
    // how near the spike's line, from its base on the rock to its tip
    const dx = tip.x - base.x
    const dy = tip.y - base.y
    const t = clamp(((x - base.x) * dx + (y - base.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    if (Math.hypot(base.x + dx * t - x, base.y + dy * t - y) < 0.35 + (1 - t) * 0.3) return false
  }
  return true
}

function spikeTip(cave, sp, k) {
  const r = cave.r(sp.z) * (1 - sp.len * k)
  return { x: cave.x(sp.z) + Math.cos(sp.ang) * r, y: cave.y(sp.z) + Math.sin(sp.ang) * r }
}

/** Can sound go straight from a to b without passing through rock? */
export function heard(cave, a, b) {
  for (let k = 1; k < 8; k += 1) {
    const t = k / 8
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    const z = a.z + (b.z - a.z) * t
    if (Math.hypot(x - cave.x(z), y - cave.y(z)) > cave.r(z) + 0.2) return false
  }
  return true
}

export const ECHO = {
  id: 'echo',
  title: 'Echo',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap Space to click, hold it to call (on a screen: tap to click, double tap to call, hold a finger to steer) · ← → ↑ ↓ steer · moths hear you, and dodge · calling takes breath',
  fieldNote: 'A bat finds its way in the dark by listening to the echoes of its own calls. Some moths can hear them coming, and dive.',
  sounds: ['flutter', 'night'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    let s
    sound.loop('night', { volume: 0.15 })

    function ring(k) {
      const z = k * DZ
      const cave = s.cave
      const pts = []
      // rough rock: each point a little off the ring, and here and there a gap
      const rough = (j, n) => {
        const v = Math.sin(j * 12.9898 + k * 78.233 + n * 37.719) * 43758.5453
        return v - Math.floor(v)
      }
      for (let j = 0; j < RING; j += 1) {
        if (rough(j, 0) < 0.14) continue
        const a = ((j + (rough(j, 1) - 0.5) * 0.7) / RING) * Math.PI * 2 + (k % 2) * (Math.PI / RING)
        const pz = z + (rough(j, 2) - 0.5) * DZ * 0.8
        const r = cave.r(pz) * (1 + (rough(j, 3) - 0.5) * 0.2)
        pts.push({ x: cave.x(pz) + Math.cos(a) * r, y: cave.y(pz) + Math.sin(a) * r, z: pz, lit: -9, str: 0, fade: 1 })
      }
      return pts
    }

    /** Keep the rock (and the moths) made for a stretch around you. */
    function extend() {
      const z0 = Math.floor((s.z - 6) / DZ)
      const z1 = Math.ceil((s.z + CALL.range + 6) / DZ)
      for (const k of [...s.rings.keys()]) if (k < z0) s.rings.delete(k)
      for (let k = Math.max(0, z0); k <= z1; k += 1) if (!s.rings.has(k)) s.rings.set(k, ring(k))
      // spikes, as lines of points
      for (const sp of s.cave.spikes) {
        if (sp.z < s.z - 6 || sp.z > s.z + CALL.range + 6 || sp.pts) continue
        sp.pts = Array.from({ length: 6 }, (_, i) => {
          const p = spikeTip(s.cave, sp, i / 5)
          return { x: p.x, y: p.y, z: sp.z, lit: -9, str: 0, fade: 1, spike: true }
        })
      }
      // moths, scattered on ahead
      while (s.nextMoth < s.z + CALL.range + 10) {
        const z = s.nextMoth
        const a = rng() * Math.PI * 2
        const d = rng() * s.cave.r(z) * 0.55
        s.moths.push({ x: s.cave.x(z) + Math.cos(a) * d, y: s.cave.y(z) + Math.sin(a) * d, z, warned: 0, turn: 0, vx: 0, vy: 0, vz: 0, lit: -9, str: 0, fade: 1, seen: null, phase: rng() * 6 })
        s.nextMoth += 7 + rng() * 9
      }
      // the haunting, once: something hanging from the roof
      if (s.hanging === undefined && s.z > 40) {
        s.hanging = rng() < 0.6 ? { z: s.z + CALL.range - 4, pts: null, heardAt: null, gone: false } : null
        if (s.hanging) {
          const z = s.hanging.z
          const top = s.cave.y(z) + s.cave.r(z) * 0.95
          const x = s.cave.x(z)
          s.hanging.pts = [
            ...Array.from({ length: 4 }, (_, i) => ({ x, y: top - i * 0.25 })), // a rope, or a cord
            ...Array.from({ length: 10 }, (_, i) => ({ x: x + ((i % 3) - 1) * 0.22, y: top - 1.1 - Math.floor(i / 3) * 0.35 })),
          ].map((p) => ({ ...p, z, lit: -9, str: 0, fade: 1, haunt: true }))
        }
      }
    }

    function reset() {
      s = {
        t: 0,
        cave: caveFor(day),
        rings: new Map(),
        moths: [],
        nextMoth: 14,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        breath: 1,
        bumps: 0,
        stun: 0,
        caught: 0,
        holdT: 0,
        holding: false,
        pressT: 0,
        lastCall: -9,
        over: false,
        message: '',
        said: '',
        saidT: 0,
        map: [],
        mapT: 0,
        hanging: undefined,
      }
      s.x = s.cave.x(0)
      s.y = s.cave.y(0)
      extend()
      echo(CLICK, true) // a first click, to see the way in
      s.breath = 1
    }

    const say = (text, t = 2) => {
      s.said = text
      s.saidT = t
    }
    const speed = () => 6 + Math.min(3, s.z / 150)

    /** Every point the sound reaches (and isn't hidden from by rock) lights up as the echo arrives. */
    function light(points, kind, origin, quiet = false) {
      for (const p of points) {
        const d = Math.hypot(p.x - origin.x, p.y - origin.y, p.z - origin.z)
        if (d > kind.range) continue
        if (!p.spike && !p.haunt && !heard(s.cave, origin, { x: p.x * 0.97 + s.cave.x(p.z) * 0.03, y: p.y * 0.97 + s.cave.y(p.z) * 0.03, z: p.z })) continue
        if (p.spike && !heard(s.cave, origin, p)) continue
        p.lit = s.t + d / SOUND
        p.str = (quiet ? 0.5 : 1) * (1 - (d / kind.range) * 0.55)
        p.fade = kind.fade
      }
    }

    function echo(kind, free = false) {
      if (!free) {
        if (s.breath < kind.breath) {
          say('Out of breath: wait for it to come back.', 1.2)
          return
        }
        s.breath -= kind.breath
      }
      const origin = { x: s.x, y: s.y, z: s.z }
      const rock = [...s.rings.values()].flat()
      for (const sp of s.cave.spikes) if (sp.pts) rock.push(...sp.pts)
      light(rock, kind, origin)
      // moths: lit where they are now; and those in earshot hear you, and dodge
      for (const m of s.moths) {
        const d = Math.hypot(m.x - origin.x, m.y - origin.y, m.z - origin.z)
        if (d <= kind.range && heard(s.cave, origin, m)) {
          m.lit = s.t + d / SOUND
          m.str = 1 - (d / kind.range) * 0.4
          m.fade = kind.fade
          m.seen = { x: m.x, y: m.y, z: m.z }
        }
        if (d <= kind.earshot) m.warned = 2.6
      }
      // the haunting: heard once; call again, and there's nothing there
      const hg = s.hanging
      if (hg && !hg.gone) {
        if (hg.heardAt != null && s.t > hg.heardAt + 0.2) hg.gone = true
        else {
          light(hg.pts, kind, origin)
          if (hg.pts.some((p) => p.lit > 0)) hg.heardAt = s.t
        }
      }
      s.lastCall = s.t
      sound.chime(note(kind === CALL ? 11 : 13), { volume: kind === CALL ? 0.04 : 0.025, duration: kind === CALL ? 0.22 : 0.06 })
    }

    function bump() {
      s.bumps += 1
      s.stun = 0.55
      sound.play('flutter', { volume: 0.3, rate: 0.6 })
      // pushed back toward the middle; the knock lights the rock around you a little
      s.x += (s.cave.x(s.z) - s.x) * 0.55
      s.y += (s.cave.y(s.z) - s.y) * 0.55
      s.vx = 0
      s.vy = 0
      light([...s.rings.values()].flat(), { range: 4, fade: 0.8 }, { x: s.x, y: s.y, z: s.z }, true)
      if (s.bumps >= BUMPS) {
        s.over = true
        const n = s.caught
        s.message = `A third knock against the rock, and you flutter back out. ${n} moth${n === 1 ? '' : 's'}, ${Math.round(s.z)} wingbeats deep.`
        finish({ score: score(), keepsake: { map: s.map }, message: s.message })
        return
      }
      say(`You knock against the rock. ${BUMPS - s.bumps} more and you'll turn back.`, 1.8)
    }

    const score = () => s.caught * 25 + Math.floor(s.z / 4)

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        s.stun = Math.max(0, s.stun - dt)
        s.breath = Math.min(1, s.breath + 0.14 * dt)

        // calling: Space tapped clicks, held calls; on a screen, a tap clicks and a double tap calls
        if (input.touching && !s.finger) s.finger = { at: s.t }
        if (!input.touching && s.finger) {
          if (s.t - s.finger.at < 0.22) {
            if (s.t - (s.lastTap ?? -9) < 0.4) echo(CALL)
            else echo(CLICK)
            s.lastTap = s.t
          }
          s.finger = null
        }
        const pressing = !!input.space
        if (pressing) {
          if (!s.holding) {
            s.holding = true
            s.holdT = 0
            s.called = false
          }
          s.holdT += dt
          if (!s.called && s.holdT >= HOLD) {
            s.called = true
            echo(CALL)
          }
        } else if (s.holding) {
          s.holding = false
          if (!s.called) echo(CLICK)
        }

        // steering
        let sx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let sy = (input.up ? 1 : 0) - (input.down ? 1 : 0)
        if (input.touching && input.pointer) {
          sx = clamp((input.pointer.x - W / 2) / 30, -1, 1)
          sy = clamp((H / 2 - input.pointer.y) / 24, -1, 1)
        }
        if (s.stun > 0) sx = sy = 0
        s.vx += (sx * STEER - s.vx) * 5 * dt
        s.vy += (sy * STEER - s.vy) * 5 * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.z += speed() * dt
        extend()
        if (s.stun > 0) {
          // a moment to recover: kept clear of the rock
          const cx = s.cave.x(s.z)
          const cy = s.cave.y(s.z)
          const lim = s.cave.r(s.z) * 0.55
          const d = Math.hypot(s.x - cx, s.y - cy)
          if (d > lim) {
            s.x = cx + ((s.x - cx) / d) * lim
            s.y = cy + ((s.y - cy) / d) * lim
          }
        } else if (!clear(s.cave, s.x, s.y, s.z)) return bump()

        // the moths: drifting, or (warned) dodging
        for (const m of s.moths) {
          m.phase += dt
          if (m.warned > 0) {
            m.warned -= dt
            if ((m.turn -= dt) <= 0) {
              m.turn = 0.25 + rng() * 0.2
              const a = rng() * Math.PI * 2
              m.vx = Math.cos(a) * 3
              m.vy = Math.sin(a) * 3
              m.vz = 1 + rng() * 2
            }
          } else {
            m.vx = Math.sin(m.phase * 1.3) * 0.5
            m.vy = Math.cos(m.phase * 0.9) * 0.4
            m.vz = Math.sin(m.phase * 0.7) * 0.3
          }
          m.x += m.vx * dt
          m.y += m.vy * dt
          m.z += m.vz * dt
          // keep inside the cave
          const cx = s.cave.x(m.z)
          const cy = s.cave.y(m.z)
          const lim = s.cave.r(m.z) * 0.7
          const d = Math.hypot(m.x - cx, m.y - cy)
          if (d > lim) {
            m.x = cx + ((m.x - cx) / d) * lim
            m.y = cy + ((m.y - cy) / d) * lim
          }
        }
        s.moths = s.moths.filter((m) => {
          if (Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < 0.85) {
            s.caught += 1
            sound.play('flutter', { volume: 0.15, rate: 2.2 })
            sound.chime(note(7 + (s.caught % 5)), { volume: 0.04, duration: 0.3 })
            return false
          }
          return m.z > s.z - 4
        })
        if ((s.mapT += dt) > 1) {
          s.mapT = 0
          const cy = s.cave.y(s.z)
          const r = s.cave.r(s.z)
          s.map.push([Math.round(60 - (cy + r) * 6), Math.round(60 - (cy - r) * 6)])
          if (s.map.length > 60) s.map.shift()
        }
      },

      draw(g, time) {
        g.fillStyle = '#020204'
        g.fillRect(0, 0, W, H)
        const cam = { x: s.x, y: s.y, z: s.z }
        // a little bank and tilt into the turn
        const yaw = clamp(s.vx * 0.035, -0.2, 0.2)
        const cos = Math.cos(yaw)
        const sin = Math.sin(yaw)
        const project = (p) => {
          const rx = p.x - cam.x
          const ry = p.y - cam.y
          const rz = p.z - cam.z
          const x = rx * cos - rz * sin
          const z = rx * sin + rz * cos
          if (z < 0.35) return null
          return { x: W / 2 + (x / z) * F, y: H / 2 - ((ry - s.vy * 0.04) / z) * F, z }
        }
        const dot = (p, at, rgb, a) => {
          const q = project(at)
          if (!q || q.x < -2 || q.x > W + 2 || q.y < -2 || q.y > H + 2) return
          const near = q.z < 4 ? 2 : 1
          px(g, q.x, q.y, `rgba(${rgb},${clamp(a * (1.2 - q.z / 45), 0, 1).toFixed(2)})`, near, near)
        }
        const glowOf = (p) => {
          const age = s.t - p.lit
          if (age < 0 || age > p.fade) return 0
          return p.str * (1 - age / p.fade) * (age < 0.08 ? 1.3 : 1)
        }
        for (const ringPts of s.rings.values()) for (const p of ringPts) {
          const a = glowOf(p)
          if (a > 0.02) dot(p, p, '170,190,225', a)
        }
        for (const sp of s.cave.spikes) {
          if (!sp.pts) continue
          for (const p of sp.pts) {
            const a = glowOf(p)
            if (a > 0.02) dot(p, p, '205,195,175', a)
          }
        }
        for (const m of s.moths) {
          const a = glowOf(m)
          if (a > 0.02 && m.seen) {
            // where it was when the echo found it
            dot(m, m.seen, '255,240,190', Math.min(1, a * 1.4))
            dot(m, { ...m.seen, y: m.seen.y + (Math.floor(time * 14) % 2 ? 0.08 : -0.08) }, '255,240,190', a)
          }
        }
        const hg = s.hanging
        if (hg && !hg.gone) for (const p of hg.pts) {
          const a = glowOf(p)
          if (a > 0.02) dot(p, p, '215,210,235', a * 0.9)
        }
        // you: the edges of your wings, beating
        const beat = Math.sin(time * 14) * 4
        g.fillStyle = '#0e0c14'
        for (const side of [-1, 1]) {
          for (let k = 0; k < 18; k += 1) {
            const x = side < 0 ? k : W - 1 - k
            const h = Math.max(0, 14 - k * 0.7 + beat * (1 - k / 18))
            g.fillRect(x, H - h, 1, h)
          }
        }
        // breath, and bumps
        px(g, W / 2 - 20, H - 4, '#14121a', 40, 2)
        px(g, W / 2 - 20, H - 4, s.breath < CLICK.breath ? '#6a4a5a' : '#9aa8c8', Math.round(40 * s.breath), 2)
        px(g, W / 2 - 20 + Math.round(40 * CALL.breath), H - 5, 'rgba(200,210,230,0.4)', 1, 4) // enough for a call, from here
        for (let k = 0; k < BUMPS; k += 1) px(g, 4 + k * 5, 4, k < s.bumps ? '#3a3440' : '#9aa8c8', 3, 3)
      },

      status: () => ({
        score: score(),
        over: s.over,
        message: s.over ? s.message : s.saidT ? s.said : `${s.caught} moth${s.caught === 1 ? '' : 's'} · ${Math.round(s.z)} wingbeats deep`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the shape of the cave you mapped by echo. */
  drawKeepsake(g, { map = [] }, w, h) {
    g.fillStyle = '#14141a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#a8b4d0'
    map.forEach(([top, bottom], i) => {
      const x = 2 + (i / Math.max(1, map.length)) * (w - 4)
      g.fillRect(x, (top / H) * h, 1, 1)
      g.fillRect(x, (bottom / H) * h, 1, 1)
    })
  },
}
