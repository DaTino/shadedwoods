/**
 * Two Lights (The Mirror Pool, on still nights). You guide a light over the black water, and its
 * reflection moves with it, mirrored, below. Above the water there are branches and stones; below,
 * the reflection has dangers of its own: drowned branches, the hanging roots of lily pads, and the
 * shadows of pike. Lights drift by one at a time, some above the water and some below: gather each
 * with whichever of your two is in its world.
 *
 * Further on, the dangers come as gates: one above and one below at the same moment, so that only
 * one height lets the light and its reflection both slip through. And now and then a stand of reeds
 * rises from the bottom of the pool through the surface, with one gap above the water and another
 * below, not quite mirroring each other: find the thin band where both line up. It quickens as you go.
 *
 * The haunting: after a while a second, fainter reflection appears. It lags behind you; later, it
 * moves first. It's only a glimpse, and it can't hurt you.
 */
import { banded, clamp, glow, paint, px } from './kit.js'

const W = 160
const H = 120
const WL = 60 // the water line (and H is twice it: the reflection of y is 2 * WL - y)
const LIVES = 3
const REACH = 5
const TOP = 4 // how high, and how close to the water, the light can go
const LOW = WL - 3
const GATES_FROM = 15 // seconds in, gates begin
const REEDS_FROM = 35
const REEDS_EVERY = 40
const BONUS = { gate: 5, reeds: 20 }

const mirror = (y) => 2 * WL - y

/** How wide the way through a gate is, in the light's own heights: narrower as you go. */
export const gateGap = (t) => Math.max(10, 22 - (t - GATES_FROM) * 0.12)
/** How often a danger is a gate rather than one alone. */
export const gateChance = (t) => (t < GATES_FROM ? 0 : Math.min(0.45, 0.12 + (t - GATES_FROM) * 0.006))

/**
 * The heights (as the light's, 0 at the top to the water line) that a danger blocks. Dangers below
 * the water are kept in the reflection's own heights (WL to H); this turns them into the light's.
 */
export function blockedHeights(o) {
  return o.world === 'above' ? o.spans : o.spans.map(([a, b]) => [mirror(b), mirror(a)])
}

/**
 * A gate: a danger above and one below, lined up so that the light can only get through at the
 * heights [gap0, gap1]. flip: the above one hangs from the top (and the below one rises from the
 * surface down) or the above one rises from the water (and the below one from the pool's floor).
 */
export function gateAt(x, gap0, gap1, flip) {
  if (!flip) {
    return [
      { world: 'above', kind: 'branch', x, w: 3, spans: [[0, gap0]] },
      { world: 'below', kind: 'roots', x, w: 4, spans: [[WL, mirror(gap1)]] },
    ]
  }
  return [
    { world: 'above', kind: 'stone', x, w: 5, spans: [[gap1, WL]] },
    { world: 'below', kind: 'drowned', x, w: 3, spans: [[mirror(gap0), H]] },
  ]
}

/**
 * A stand of reeds through the surface, with one gap above the water and one below, offset so they
 * only share the heights [band0, band1]. up: whether the gap above reaches higher than the band (and
 * the gap below lower), or the other way about.
 */
export function reedsAt(x, band0, band1, up, extra = 8) {
  const above = up ? [band0 - extra, band1] : [band0, band1 + extra]
  const below = up ? [band0, band1 + extra] : [band0 - extra, band1] // (as the light's heights)
  const clampH = ([a, b]) => [clamp(a, 0, WL), clamp(b, 0, WL)]
  const [a0, a1] = clampH(above)
  const [b0, b1] = clampH(below)
  return [
    { world: 'above', kind: 'reeds', x, w: 8, spans: [[0, a0], [a1, WL]] },
    { world: 'below', kind: 'reeds', x, w: 8, spans: [[WL, mirror(b1)], [mirror(b0), H]] },
  ]
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y < WL) {
      const star = (x * 31 + y * 17) % 211 === 0 || (x * 7 + y * 53) % 397 === 0
      if (star && y < WL - 10) return [200, 205, 225]
      // the treeline across the pool
      const tree = WL - 6 - Math.abs(Math.sin(x * 0.19) * 5 + Math.sin(x * 0.53) * 3)
      if (y > tree) return banded([[0, '#0c120e'], [1, '#060908']], (y - tree) / 10, x, y)
      return banded([[0, '#0a0d1c'], [1, '#141a30']], y / WL, x, y)
    }
    // the black water, holding a dim sky
    const ripple = Math.sin(y * 1.3 + Math.sin(x * 0.08) * 2) > 0.85
    return banded([[0, ripple ? '#1a2238' : '#0e1426'], [1, '#04060c']], (y - WL) / (H - WL), x, y)
  })
}

export const TWO_LIGHTS = {
  id: 'twolights',
  title: 'Two Lights',
  size: [W, H],
  controls: 'dirs',
  help: 'Move with the mouse or arrows · your reflection follows below · gather the lights above and below · find the way through',
  fieldNote: 'A reflection shows the world as if seen from as far below the water as you are above it.',
  sounds: ['night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.3 })

    function reset() {
      s = {
        t: 0,
        x: 40,
        y: 30,
        lives: LIVES,
        hurt: 0,
        score: 0,
        streak: 0,
        caught: 0,
        speed: 26,
        dangers: [], // {world, kind, x, w, spans: [[from, to]] (in that world's heights), vx?, bonus?, spoiled?}
        lights: [], // {x, y, world, missed?}
        nextDanger: 1.2,
        nextLight: 1.5,
        lastReeds: -Infinity,
        trail: [],
        path: [],
        pathT: 0,
        ghost: null,
        puffs: [],
        over: false,
        started: false,
        message: '',
      }
    }
    reset()

    const mult = () => Math.min(5, 1 + Math.floor(s.streak / 5))
    const length = () => 10 + rng() * (18 + Math.min(16, s.t * 0.15))

    /** One danger, in one world. */
    function single() {
      const x = W + 6
      if (rng() < 0.5) {
        const len = length()
        if (rng() < 0.6) s.dangers.push({ world: 'above', kind: 'branch', x, w: 2 + Math.floor(rng() * 2), spans: [[0, len]] })
        else s.dangers.push({ world: 'above', kind: 'stone', x, w: 4 + Math.floor(rng() * 3), spans: [[WL - len * 0.6, WL]] })
        return
      }
      const u = rng()
      if (u < 0.45) {
        const len = length()
        s.dangers.push({ world: 'below', kind: 'drowned', x: x + 4, w: 2 + Math.floor(rng() * 2), spans: [[H - len, H]] })
      } else if (u < 0.7) {
        s.dangers.push({ world: 'below', kind: 'roots', x: x + 4, w: 4, spans: [[WL, WL + 8 + rng() * 14]] })
      } else {
        const y = WL + 8 + rng() * (H - WL - 16)
        s.dangers.push({ world: 'below', kind: 'pike', x: x + 4, w: 9, spans: [[y - 2, y + 2]], vx: 10 + rng() * 14 })
      }
    }

    /** A gate: one height through, for both of you. */
    function gate() {
      const gap = gateGap(s.t)
      const mid = 10 + gap / 2 + rng() * (LOW - 14 - gap)
      const pair = gateAt(W + 6, mid - gap / 2, mid + gap / 2, rng() < 0.5)
      pair[0].bonus = 'gate'
      s.dangers.push(...pair)
      if (rng() < 0.5) addLight(W + 22, rng() < 0.5 ? 'above' : 'below', mid) // a light in the way through
    }

    /** The reeds: a set piece, now and then. */
    function reeds() {
      const band = Math.max(8, 12 - (s.t - REEDS_FROM) * 0.02)
      const mid = 14 + band / 2 + rng() * (LOW - 22 - band)
      const pair = reedsAt(W + 8, mid - band / 2, mid + band / 2, rng() < 0.5)
      pair[0].bonus = 'reeds'
      s.dangers.push(...pair)
      s.lastReeds = s.t
    }

    /** A light, above or below, somewhere that isn't inside a danger (as the light's height y, if given). */
    function addLight(x = W + 6, world = rng() < 0.5 ? 'above' : 'below', at = null) {
      const near = s.dangers.filter((o) => Math.abs(o.x - x) < 14)
      const free = (y) => near.every((o) => blockedHeights(o).every(([a, b]) => y < a - 4 || y > b + 4))
      let y = at
      for (let k = 0; y == null && k < 10; k += 1) {
        const c = 8 + rng() * (LOW - 14)
        if (free(c)) y = c
      }
      if (y == null) return
      s.lights.push({ x, world, y: world === 'above' ? y : mirror(y) })
    }

    const touches = (o, x, y) => Math.abs(x - o.x) < o.w / 2 + 1.5 && o.spans.some(([a, b]) => y > a - 1.5 && y < b + 1.5)

    function hurt() {
      s.lives -= 1
      s.hurt = 1.5
      s.streak = 0
      for (const o of s.dangers) if (Math.abs(o.x - s.x) < 12) o.spoiled = true // no bonus for a gate you hit
      sound.chime(110, { volume: 0.08, duration: 0.7 })
      if (s.lives <= 0) end()
    }

    function end() {
      s.over = true
      s.message = s.caught ? `${s.caught} lights gathered.` : 'The pool kept its lights.'
      finish({ score: s.score, keepsake: { path: s.path.slice(0, 64) }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        let tx = s.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 60 * dt
        let ty = s.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 60 * dt
        if (input.pointer?.active) {
          tx = input.pointer.x
          ty = input.pointer.y > WL ? mirror(input.pointer.y) : input.pointer.y // steer the reflection directly, if you like
        }
        if (!s.started) {
          if (input.up || input.down || input.left || input.right || input.pressed) s.started = true
          else return
        }
        s.t += dt
        s.speed = 26 + Math.min(40, s.t * 0.35)
        const prev = { x: s.x, y: s.y }
        s.x = clamp(s.x + clamp(tx - s.x, -70 * dt, 70 * dt), 6, 110)
        s.y = clamp(s.y + clamp(ty - s.y, -70 * dt, 70 * dt), TOP, LOW)
        s.trail.push({ t: s.t, x: s.x, y: s.y, vx: (s.x - prev.x) / dt, vy: (s.y - prev.y) / dt })
        while (s.trail.length && s.trail[0].t < s.t - 0.5) s.trail.shift()
        if ((s.pathT += dt) > 0.4) {
          s.pathT = 0
          if (s.path.length < 64) s.path.push([Math.round(s.x), Math.round(s.y)])
        }
        if ((s.nextDanger -= dt) <= 0) {
          if (s.t > REEDS_FROM && s.t - s.lastReeds > REEDS_EVERY) {
            reeds()
            s.nextDanger = 2.4
          } else if (rng() < gateChance(s.t)) {
            gate()
            s.nextDanger = Math.max(1.1, 2 - s.t * 0.006)
          } else {
            single()
            s.nextDanger = Math.max(0.65, 1.6 - s.t * 0.008) * (0.7 + rng() * 0.6)
          }
        }
        if ((s.nextLight -= dt) <= 0) {
          s.nextLight = 1.1 + rng() * 1.1
          addLight()
        }
        const ry = mirror(s.y)
        for (let i = s.dangers.length - 1; i >= 0; i -= 1) {
          const o = s.dangers[i]
          o.x -= (s.speed + (o.vx || 0)) * dt
          if (o.bonus && !o.spoiled && !o.passed && o.x + o.w / 2 < s.x - 3) {
            o.passed = true // through, untouched
            s.score += BONUS[o.bonus] * mult()
            s.puffs.push({ x: s.x, y: s.y, t: 0, faint: true }, { x: s.x, y: ry, t: 0, faint: true })
            sound.chime(o.bonus === 'reeds' ? 784 : 659, { volume: 0.05, duration: 0.5 })
          }
          if (o.x < -14) s.dangers.splice(i, 1)
        }
        s.hurt = Math.max(0, s.hurt - dt)
        if (s.hurt <= 0 && s.dangers.some((o) => (o.world === 'above' ? touches(o, s.x, s.y) : touches(o, s.x, ry)))) hurt()
        for (let i = s.lights.length - 1; i >= 0; i -= 1) {
          const l = s.lights[i]
          l.x -= s.speed * dt
          const mine = l.world === 'above' ? { x: s.x, y: s.y } : { x: s.x, y: ry }
          if (!l.missed && Math.hypot(mine.x - l.x, mine.y - l.y) < REACH) {
            s.lights.splice(i, 1)
            s.caught += 1
            s.streak += 1
            s.score += 10 * mult()
            s.puffs.push({ x: l.x, y: l.y, t: 0 })
            const step = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][s.streak % 5]
            sound.chime((l.world === 'above' ? 523 : 261.6) * step, { volume: 0.06, duration: 0.6 })
            continue
          }
          if (!l.missed && l.x < s.x - REACH - 2) {
            l.missed = true // it got past you: the streak breaks
            s.streak = 0
          }
          if (l.x < -6) s.lights.splice(i, 1)
        }
        s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.4)
        if (s.over) return
        // the haunting: a second reflection that lags, and later leads
        if (s.t > 40) {
          const lead = s.t > 80
          const k = s.trail[0]
          const last = s.trail[s.trail.length - 1]
          s.ghost = lead ? { x: last.x + last.vx * 0.35, y: last.y + last.vy * 0.35 } : { x: k.x, y: k.y }
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        for (const o of s.dangers) {
          const left = Math.round(o.x - o.w / 2)
          if (o.kind === 'reeds') {
            // a stand of reeds, the same stand above the water and below it
            const above = o.world === 'above'
            for (const [a, b] of o.spans) {
              for (let i = 0; i < o.w; i += 2) {
                const sway = above ? Math.round(Math.sin(time * 1.5 + i) * 0.5) : 0
                px(g, left + i + sway, a, above ? (i % 4 ? '#3a4a24' : '#2c3a1c') : i % 4 ? '#1c2c26' : '#16241e', 1, Math.max(1, b - a))
              }
            }
            continue
          }
          if (o.world === 'above') {
            const [[a, b]] = o.spans
            const c = o.kind === 'branch' ? '#3a281c' : '#4a5058'
            px(g, left, a, c, o.w, b - a)
            px(g, left, a, o.kind === 'branch' ? '#6e5842' : '#7e8690', 1, b - a) // its moonlit edge
            if (o.kind === 'branch') px(g, left - 2, b - 3, c, 2, 1)
            // its reflection: faint, and harmless
            g.globalAlpha = 0.25
            px(g, left + Math.round(Math.sin(time * 3 + o.x) * 0.6), mirror(b), c, o.w, b - a)
            g.globalAlpha = 1
            continue
          }
          // the world below: dangers only the reflection meets
          const [[a, b]] = o.spans
          if (o.kind === 'pike') {
            const y = (a + b) / 2
            px(g, o.x - 4, y - 1, '#2a3a50', 9, 3)
            px(g, o.x - 3, y - 2, '#3e5270', 6, 1)
            px(g, o.x + 5, y - 2, '#2a3a50', 2, 5)
            px(g, o.x - 3, y - 1, '#a8c0d8')
          } else if (o.kind === 'roots') {
            // a lily pad on the surface, its roots hanging down
            px(g, left - 2, WL - 1, '#2e5a26', o.w + 4, 2)
            for (let i = 0; i < o.w; i += 1) px(g, left + i, a + 1, i % 2 ? '#4a5a34' : '#3a4a2a', 1, Math.max(1, b - a - (i % 2) * 3))
          } else {
            px(g, left, a, '#2a3e30', o.w, b - a)
            px(g, left, a, '#4a6a52', 1, b - a)
            px(g, left - 2, a + 4, '#2a3e30', 2, 1)
          }
        }
        px(g, 0, WL, 'rgba(160,180,220,0.25)', W, 1)
        for (const l of s.lights) {
          g.globalAlpha = l.missed ? 0.3 : 1
          const above = l.world === 'above'
          glow(g, l.x, l.y, 4, above ? [255, 230, 160] : [180, 210, 255], 0.8)
          px(g, l.x, l.y, above ? '#fff3c4' : '#e0ecff')
          g.globalAlpha = 1
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 14)
          g.globalAlpha = p.faint ? 0.5 : 1
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) px(g, p.x + dx, p.y + dy, '#fff6d8')
          g.globalAlpha = 1
        }
        if (s.ghost) {
          g.globalAlpha = 0.35
          glow(g, s.ghost.x, mirror(s.ghost.y), 4, [200, 220, 255], 0.6)
          px(g, s.ghost.x, mirror(s.ghost.y), '#dfe8ff')
          g.globalAlpha = 1
        }
        if (!(s.hurt > 0 && Math.floor(time * 10) % 2)) {
          glow(g, s.x, s.y, 6, [255, 220, 150], 0.9)
          px(g, s.x - 1, s.y - 1, '#fff3c4', 2, 2)
          const ry = mirror(s.y) + Math.round(Math.sin(time * 4) * 0.6)
          glow(g, s.x, ry, 6, [170, 200, 255], 0.7)
          px(g, s.x - 1, ry - 1, '#dfe8ff', 2, 2)
        }
        for (let i = 0; i < LIVES; i += 1) px(g, 4 + i * 5, 4, i < s.lives ? '#fff3c4' : '#2a2f44', 3, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : !s.started ? 'Move to begin.' : mult() > 1 ? `${s.caught} lights · ×${mult()}` : `${s.caught} lights`,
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

  /** The keepsake: your best run, drawn as a mirrored ink pattern. */
  drawKeepsake(g, { path = [] }, w, h) {
    const cx = w / 2
    const cy = h / 2
    g.fillStyle = '#3a2414'
    for (let i = 1; i < path.length; i += 1) {
      const [x0, y0] = path[i - 1]
      const [x1, y1] = path[i]
      for (let k = 0; k <= 4; k += 1) {
        const x = ((x0 + ((x1 - x0) * k) / 4) / 110) * (w / 2)
        const y = ((y0 + ((y1 - y0) * k) / 4) / WL) * (h / 2)
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.fillRect(Math.round(cx + sx * (x - w / 4)), Math.round(cy + sy * (y - h / 4)), 1, 1)
      }
    }
  },
}
