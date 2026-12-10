/**
 * Two Lights (The Mirror Pool, on still nights). You guide a light over the black water, and its
 * reflection moves with it, mirrored, below. Above the water there are branches and stones; below,
 * the reflection has dangers of its own: drowned branches and the shadows of pike. Sparks come in
 * pairs, one above and one below: gather both at the same moment. It quickens as you go.
 *
 * The haunting: after a while a second, fainter reflection appears. It lags behind you; later, it
 * moves first. It's only a glimpse, and it can't hurt you.
 */
import { banded, clamp, glow, paint, px } from './kit.js'

const W = 160
const H = 120
const WL = 60 // the water line
const LIVES = 3
const REACH = 5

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
  help: 'Move with the mouse or arrows · your reflection follows below · gather each pair of sparks at once',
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
        pairs: 0,
        speed: 26,
        above: [],
        below: [],
        sparks: [],
        spawnT: 1,
        sparkT: 1.5,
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

    const mirror = (y) => 2 * WL - y
    const mult = () => Math.min(5, 1 + Math.floor(s.streak / 5))

    function spawnObstacle() {
      const t = s.t
      const kindAbove = rng() < 0.6 ? 'branch' : 'stone'
      if (rng() < 0.85) {
        const len = 10 + rng() * (18 + Math.min(16, t * 0.15))
        s.above.push(kindAbove === 'branch' ? { kind: 'branch', x: W + 4, y0: 0, y1: len, w: 2 + Math.floor(rng() * 2) } : { kind: 'stone', x: W + 4, y0: WL - len * 0.6, y1: WL, w: 4 + Math.floor(rng() * 3) })
      }
      if (rng() < 0.8) {
        if (rng() < 0.55) {
          const len = 10 + rng() * (18 + Math.min(16, t * 0.15))
          s.below.push({ kind: 'drowned', x: W + 10 + rng() * 20, y0: H - len, y1: H, w: 2 + Math.floor(rng() * 2) })
        } else {
          s.below.push({ kind: 'pike', x: W + 10, y: WL + 8 + rng() * (H - WL - 16), w: 9, vx: 10 + rng() * 14 })
        }
      }
    }

    function spawnSparks() {
      const y1 = 8 + rng() * (WL - 18)
      const offset = (rng() - 0.5) * 12
      s.sparks.push({ x: W + 4, above: y1, below: mirror(y1) + offset, got: { above: false, below: false } })
    }

    const hitAbove = (o) => Math.abs(s.x - o.x) < o.w / 2 + 1.5 && s.y > o.y0 - 1.5 && s.y < o.y1 + 1.5
    const hitBelow = (o, ry) => (o.kind === 'pike' ? Math.abs(s.x - o.x) < o.w / 2 + 1.5 && Math.abs(ry - o.y) < 3 : Math.abs(s.x - o.x) < o.w / 2 + 1.5 && ry > o.y0 - 1.5)

    function hurt() {
      s.lives -= 1
      s.hurt = 1.5
      s.streak = 0
      sound.chime(110, { volume: 0.08, duration: 0.7 })
      if (s.lives <= 0) end()
    }

    function end() {
      s.over = true
      s.message = s.pairs ? `${s.pairs} pairs of sparks gathered.` : 'The pool kept its sparks.'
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
        s.y = clamp(s.y + clamp(ty - s.y, -70 * dt, 70 * dt), 4, WL - 3)
        s.trail.push({ t: s.t, x: s.x, y: s.y, vx: (s.x - prev.x) / dt, vy: (s.y - prev.y) / dt })
        while (s.trail.length && s.trail[0].t < s.t - 0.5) s.trail.shift()
        if ((s.pathT += dt) > 0.4) {
          s.pathT = 0
          if (s.path.length < 64) s.path.push([Math.round(s.x), Math.round(s.y)])
        }
        if ((s.spawnT -= dt) <= 0) {
          s.spawnT = Math.max(0.7, 2 - s.t * 0.01) * (0.7 + rng() * 0.6)
          spawnObstacle()
        }
        if ((s.sparkT -= dt) <= 0) {
          s.sparkT = 1.3 + rng() * 1.2
          spawnSparks()
        }
        const ry = mirror(s.y)
        for (const list of [s.above, s.below]) {
          for (let i = list.length - 1; i >= 0; i -= 1) {
            const o = list[i]
            o.x -= (s.speed + (o.vx || 0)) * dt
            if (o.x < -12) list.splice(i, 1)
          }
        }
        s.hurt = Math.max(0, s.hurt - dt)
        if (s.hurt <= 0 && (s.above.some(hitAbove) || s.below.some((o) => hitBelow(o, ry)))) hurt()
        for (let i = s.sparks.length - 1; i >= 0; i -= 1) {
          const p = s.sparks[i]
          p.x -= s.speed * dt
          const a = Math.hypot(s.x - p.x, s.y - p.above) < REACH
          const b = Math.hypot(s.x - p.x, ry - p.below) < REACH
          if (a && b) {
            s.sparks.splice(i, 1)
            s.pairs += 1
            s.streak += 1
            s.score += 10 * mult()
            s.puffs.push({ x: p.x, y: p.above, t: 0 }, { x: p.x, y: p.below, t: 0 })
            sound.chime(523 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][s.streak % 5], { volume: 0.06, duration: 0.6 })
            sound.chime(261.6 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][s.streak % 5], { volume: 0.04, duration: 0.8, delay: 0.05 })
            continue
          }
          if ((a || b) && !p.broken) p.half = Math.max(p.half || 0, 0.01)
          if (p.half && !(a || b)) {
            p.broken = true // only one of the two: the pair is lost
            s.streak = 0
          }
          if (p.x < -6) s.sparks.splice(i, 1)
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
        // the world above, and its reflection (faint, harmless)
        for (const o of s.above) {
          const c = o.kind === 'branch' ? '#2a1d16' : '#3a3f44'
          px(g, o.x - o.w / 2, o.y0, c, o.w, o.y1 - o.y0)
          if (o.kind === 'branch') px(g, o.x - o.w / 2 - 2, o.y1 - 3, c, 2, 1)
          g.globalAlpha = 0.25
          px(g, o.x - o.w / 2 + Math.round(Math.sin(time * 3 + o.x) * 0.6), 2 * WL - o.y1, c, o.w, o.y1 - o.y0)
          g.globalAlpha = 1
        }
        // the world below: dangers only the reflection meets
        for (const o of s.below) {
          if (o.kind === 'pike') {
            px(g, o.x - 4, o.y - 1, '#2a3a50', 9, 3)
            px(g, o.x - 3, o.y - 2, '#3e5270', 6, 1)
            px(g, o.x + 5, o.y - 2, '#2a3a50', 2, 5)
            px(g, o.x - 3, o.y - 1, '#a8c0d8')
          } else {
            px(g, o.x - o.w / 2, o.y0, '#2a3e30', o.w, o.y1 - o.y0)
            px(g, o.x - o.w / 2, o.y0, '#4a6a52', 1, o.y1 - o.y0)
            px(g, o.x - o.w / 2 - 2, o.y0 + 4, '#2a3e30', 2, 1)
          }
        }
        px(g, 0, WL, 'rgba(160,180,220,0.25)', W, 1)
        for (const p of s.sparks) {
          const fade = p.broken ? 0.3 : 1
          g.globalAlpha = fade
          glow(g, p.x, p.above, 4, [255, 230, 160], 0.8)
          px(g, p.x, p.above, '#fff3c4')
          glow(g, p.x, p.below, 4, [180, 210, 255], 0.8)
          px(g, p.x, p.below, '#e0ecff')
          g.globalAlpha = 1
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 14)
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) px(g, p.x + dx, p.y + dy, '#fff6d8')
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
        message: s.over ? s.message : !s.started ? 'Move to begin.' : mult() > 1 ? `×${mult()}` : `${s.pairs} pairs`,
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
