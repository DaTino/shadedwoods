/**
 * Ribbon Toss (The Wishing Tree). Throw a ribbon with a pebble tied in its end up into the branches.
 * Catch a branch and it wraps round and stays: the higher, the better the wish. The wind sways the
 * branches and lifts the old ribbons into the way. Five throws.
 *
 * Together: ribbons tied tonight stay on the tree, for anyone passing.
 * The haunting: when you look up, one of the old ribbons is hanging against the wind.
 */
import { banded, clamp, note, paint, px } from './kit.js'

const W = 160
const H = 120
const GROUND = 110
const FROM = { x: 22, y: 104 }
const THROWS = 5
const COLORS = ['#c84a3a', '#e0b040', '#4a8ac8', '#8ac84a', '#c87ac8', '#e8e0d0', '#4ac8b0', '#c8783a']

/** The tree's branches: [{x0, y0, x1, y1, phase}]. */
function branches() {
  const out = []
  const trunk = 112
  for (const [y, len, dir] of [[96, 26, -1], [86, 30, 1], [76, 34, -1], [64, 30, 1], [54, 36, -1], [42, 28, 1], [32, 30, -1], [22, 22, 1]]) {
    out.push({ x0: trunk, y0: y, x1: trunk + dir * len, y1: y - 6, phase: y * 0.1 })
  }
  return out
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y >= GROUND) return [24, 20, 16]
    if (x >= 110 && x <= 115 && y > 14) return [52, 40, 30] // the trunk
    return banded([[0, '#0c0e18'], [1, '#22202a']], y / GROUND, x, y, { spread: 0.08 })
  })
}

export const RIBBON_TOSS = {
  id: 'ribbons',
  title: 'Ribbon Toss',
  size: [W, H],
  help: '↑ ↓ to aim, hold Space for strength, let go to throw · catch a branch high up · mind the old ribbons',
  fieldNote: 'Cloth that rots away is kindest to a wishing tree. A tight ribbon can strangle a branch as it grows.',
  sounds: ['throw', 'leaf', 'night'],

  create({ sound, finish, place = 'ribbons', traces = null, rng = Math.random }) {
    const back = backdrop()
    const boughs = branches()
    let tied = [] // tonight's ribbons, from everyone: [{b, u, c}]
    traces?.list('ribbons', place).then((list) => {
      tied = [...(list || []).map((t) => t.data).filter((d) => d && Number.isInteger(d.b) && d.b >= 0 && d.b < boughs.length).slice(-30), ...tied]
    })
    // old ribbons, faded; one of them (the haunting) hangs against the wind
    const haunted = Math.floor(rng() * 6)
    for (let k = 0; k < 6; k += 1) tied.push({ b: Math.floor(rng() * boughs.length), u: 0.3 + rng() * 0.6, c: Math.floor(rng() * COLORS.length), old: true, against: k === haunted })
    let s

    function reset() {
      s = { t: 0, angle: 1.0, power: 0, charging: false, pebble: null, throws: 0, color: Math.floor(rng() * COLORS.length), score: 0, best: 0, mine: [], over: false, message: '' }
    }
    reset()

    const wind = () => Math.sin(s.t * 0.6) * 0.7 + Math.sin(s.t * 1.7) * 0.3
    const boughAt = (b, u) => {
      const sway = Math.sin(s.t * 1.3 + b.phase) * wind() * 2 * u
      return { x: b.x0 + (b.x1 - b.x0) * u, y: b.y0 + (b.y1 - b.y0) * u + sway }
    }
    const ribbonEnd = (r) => {
      const p = boughAt(boughs[r.b], r.u)
      const lean = (r.against ? -1 : 1) * wind() * 4
      return { p, x: p.x + lean, y: p.y + 7 }
    }

    function end() {
      s.over = true
      const best = s.mine.reduce((a, m) => (m.h > (a?.h ?? -1) ? m : a), null)
      if (best) traces?.leave('ribbons', place, { b: best.b, u: Math.round(best.u * 100) / 100, c: s.color })
      finish({ score: s.score, keepsake: { color: s.color, height: s.best }, message: s.best ? `Your ribbon is tied ${s.best} high in the tree.` : 'None caught.' })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.pebble) {
          const p = s.pebble
          p.vy += 120 * dt
          p.vx += wind() * 6 * dt
          const ox = p.x
          const oy = p.y
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.trail.push([p.x, p.y])
          // an old ribbon in the way knocks it down
          for (const r of tied) {
            const e = ribbonEnd(r)
            if (Math.abs(p.x - e.x) < 1.5 && p.y > e.p.y && p.y < e.y) {
              p.vx *= -0.3
              p.vy = Math.abs(p.vy) * 0.2
              p.knocked = true
            }
          }
          // a branch: it wraps round and stays
          if (!p.knocked) {
            for (const [bi, b] of boughs.entries()) {
              for (let u = 0.15; u <= 1; u += 0.05) {
                const q = boughAt(b, u)
                const dist = Math.hypot(q.x - p.x, q.y - p.y)
                const crossed = Math.hypot(q.x - (ox + p.x) / 2, q.y - (oy + p.y) / 2) < 2
                if (dist < 2 || crossed) {
                  const h = Math.round(((GROUND - q.y) / GROUND) * 100)
                  s.mine.push({ b: bi, u, h })
                  tied.push({ b: bi, u, c: s.color })
                  s.score += h
                  s.best = Math.max(s.best, h)
                  s.message = h > 70 ? 'High in the tree. A good wish.' : 'Caught.'
                  sound.play('leaf', { volume: 0.3 })
                  sound.chime(note(Math.floor(h / 15) + 2), { volume: 0.05 })
                  s.pebble = null
                  break
                }
              }
              if (!s.pebble) break
            }
          }
          if (s.pebble && (p.y > GROUND || p.x < -10 || p.x > W + 10)) {
            s.pebble = null
            s.message = 'It fell back to the ground.'
          }
          if (!s.pebble && s.throws >= THROWS) end()
          return
        }
        if (s.throws >= THROWS) return end()
        s.angle = clamp(s.angle + ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * 0.8 * dt, 0.5, 1.45)
        if (input.held) {
          s.charging = true
          s.power = Math.min(1, s.power + dt * 0.8)
        } else if (s.charging) {
          s.charging = false
          const v = 70 + s.power * 95
          s.pebble = { x: FROM.x, y: FROM.y, vx: Math.cos(s.angle) * v, vy: -Math.sin(s.angle) * v, trail: [] }
          s.power = 0
          s.throws += 1
          s.message = ''
          sound.play('throw', { volume: 0.3 })
        }
      },

      draw(g) {
        g.drawImage(back, 0, 0)
        for (const b of boughs) {
          for (let u = 0; u <= 1; u += 0.03) {
            const q = boughAt(b, u)
            px(g, q.x, q.y, '#3a2c20', 2, u < 0.5 ? 2 : 1)
          }
        }
        for (const r of tied) {
          const e = ribbonEnd(r)
          for (let j = 0; j <= 6; j += 1) px(g, e.p.x + ((e.x - e.p.x) * j) / 6, e.p.y + j, r.old ? 'rgba(200,190,170,0.55)' : COLORS[r.c])
        }
        // you, and your aim
        px(g, FROM.x - 1, FROM.y - 8, '#d8d0c4', 3, 8)
        px(g, FROM.x - 1, FROM.y - 9, '#ece6da', 2, 1)
        if (!s.pebble && s.throws < THROWS) {
          for (let k = 2; k < 8; k += 1) px(g, FROM.x + Math.cos(s.angle) * k * 3, FROM.y - 8 - Math.sin(s.angle) * k * 3, 'rgba(232,224,200,0.5)')
          px(g, 4, 4, '#1a1410', 30, 3)
          px(g, 4, 4, COLORS[s.color], Math.round(30 * s.power), 3)
        }
        if (s.pebble) {
          const p = s.pebble
          const tail = p.trail.slice(-6)
          tail.forEach(([x, y]) => px(g, x, y, COLORS[s.color]))
          px(g, p.x - 1, p.y - 1, '#8a8a90', 2, 2)
        }
        for (let k = 0; k < THROWS; k += 1) px(g, W - 8 - k * 5, 4, k < s.throws ? '#3a3a40' : COLORS[s.color], 3, 3)
      },

      status: () => ({ score: s.score, over: s.over, message: s.message || `${THROWS - s.throws} ribbons left` }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: your ribbon's colour, and how high it reached. */
  drawKeepsake(g, { color = 0, height = 0 }, w, h) {
    g.fillStyle = '#3a2c20'
    g.fillRect(w / 2, 2, 2, h - 4)
    g.fillStyle = COLORS[color] ?? COLORS[0]
    const y = h - 4 - (height / 100) * (h - 8)
    g.fillRect(w / 2 + 2, y, 6, 2)
    g.fillRect(w / 2 + 6, y + 2, 2, 6)
  },
}
