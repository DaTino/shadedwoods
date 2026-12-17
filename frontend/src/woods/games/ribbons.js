/**
 * Ribbon Toss (The Wishing Tree). You stand under the old tree, looking up into its bare crown,
 * tied all over with faded ribbons. You've a ribbon of your own, a pebble knotted in its end. Press on
 * it, draw it back and flick it upward (or aim with the arrows and throw with Space): up it goes into
 * the branches, smaller as it rises, the ribbon fluttering behind. Pass close by a branch and it wraps
 * round and stays: the higher, the better the wish. An old ribbon in the way knocks it back down; the
 * wind sways the boughs. Five throws.
 *
 * Together: ribbons tied tonight stay on the tree, for anyone passing.
 * The haunting: when you look up, one of the old ribbons is hanging against the wind.
 */
import { banded, clamp, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const THROWS = 5
const COLORS = ['#c84a3a', '#e0b040', '#4a8ac8', '#8ac84a', '#c87ac8', '#e8e0d0', '#4ac8b0', '#c8783a']
export const GRAVITY = 9.8
export const CATCH = 0.45 // how close (on the screen, scaled by distance) to a branch the pebble must top out, to wrap round it
export const SLOW = 3.5 // it only wraps round as it tops out (or falls): rising fast, it flies on past
export const TOP = 12 // the crown's height
const START = [0, 1.3, 0.9] // the pebble, in your hand
const SEGMENTS = 10 // the ribbon, trailing
const LINK = 0.17

// ---- looking up: a camera at your eyes, tilted up into the crown ----

const EYE = [0, 1.5, 0]
const PITCH = (50 * Math.PI) / 180
const F = [0, Math.sin(PITCH), Math.cos(PITCH)]
const U = [0, Math.cos(PITCH), -Math.sin(PITCH)]
const FOCAL = H / 2 / Math.tan((35 * Math.PI) / 180)
/** Where a point in the tree (x across, y up, z ahead) falls on the screen: {x, y, z (depth)} or null if behind. */
export function project([x, y, z]) {
  const d = [x - EYE[0], y - EYE[1], z - EYE[2]]
  const depth = d[1] * F[1] + d[2] * F[2]
  if (depth < 0.15) return null
  return { x: W / 2 + (d[0] / depth) * FOCAL, y: H / 2 - ((d[1] * U[1] + d[2] * U[2]) / depth) * FOCAL, z: depth }
}

/**
 * Today's tree (the same for everyone, so tonight's ribbons hang where they were tied): a trunk, and
 * eight main branches round it at rising heights, each a few points from the trunk outward, with twigs.
 */
export function treeFor(day) {
  const r = seeded(day, 'wishing-tree')
  const trunk = [0, 0, TRUNK_Z]
  const branches = []
  for (let b = 0; b < 8; b += 1) {
    const h = 3 + b * 1.05 + r() * 0.5
    // round the trunk, but never straight at you or straight away
    const side = b % 2 ? 1 : -1
    const angle = side > 0 ? -0.7 + r() * 1.5 : Math.PI + 0.7 - r() * 1.5
    const len = 3.6 - b * 0.18 + r() * 0.8
    const pts = []
    for (let i = 0; i <= 5; i += 1) {
      const u = i / 5
      pts.push([trunk[0] + Math.cos(angle) * len * u, h + u * (0.8 + r() * 0.3) - u * u * 0.4, trunk[2] + Math.sin(angle) * len * u])
    }
    const twigs = Array.from({ length: 3 }, () => {
      const u = 0.35 + r() * 0.6
      return { u, dx: (r() - 0.5) * 0.9, dy: 0.4 + r() * 0.6, dz: (r() - 0.5) * 0.9 }
    })
    branches.push({ pts, h, twigs, phase: r() * 6 })
  }
  return { trunk, branches }
}

/** A point along a branch (u: 0 at the trunk … 1 at its tip), swaying in the wind (the higher, the more). */
export function along(branch, u, sway = 0) {
  const n = branch.pts.length - 1
  const k = Math.min(n - 1, Math.floor(u * n))
  const f = u * n - k
  const a = branch.pts[k]
  const b = branch.pts[k + 1]
  const lift = sway * u * (branch.h / TOP)
  return [a[0] + (b[0] - a[0]) * f + lift, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + lift * 0.4]
}

const TRUNK_Z = 4.2
/** Out toward the tree just enough that the throw is at its height (slowest, easiest to catch) at the tree's own depth. */
const forward = (lift) => ((TRUNK_Z - START[2]) * GRAVITY) / lift

/** How far apart two points look (on the screen, in pixels). */
function apart(a, b) {
  const p = project(a)
  const q = project(b)
  return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : Infinity
}
/** How near a point looks to a line between two others (on the screen, in pixels). */
function nearLine(pt, a, b) {
  const p = project(pt)
  const u = project(a)
  const v = project(b)
  if (!p || !u || !v) return Infinity
  const len = (v.x - u.x) ** 2 + (v.y - u.y) ** 2 || 1
  const k = clamp(((p.x - u.x) * (v.x - u.x) + (p.y - u.y) * (v.y - u.y)) / len, 0, 1)
  return Math.hypot(p.x - (u.x + (v.x - u.x) * k), p.y - (u.y + (v.y - u.y) * k))
}
/** How close, on the screen, counts as touching (at that distance from your eyes). */
const reach = (pt) => Math.max(2, (CATCH * FOCAL) / (project(pt)?.z ?? 1))

/** The throw from a flick (screen speeds, pixels a second, up negative): the pebble's starting velocity. */
export function fromFlick(vx, vy) {
  const up = -vy
  if (up < 60) return null // (not a throw: a twitch)
  const lift = clamp(up / 50, 5, 16)
  return [clamp(vx / 55, -5, 5), lift, forward(lift)]
}

/** The throw from the keys: aim (-1 … 1, left to right) and strength (0 … 1). */
export const fromKeys = (aim, strength) => [aim * 4, 5 + strength * 11, forward(5 + strength * 11)]

function sky() {
  const r = seeded('wishing-sky')
  const stars = Array.from({ length: 90 }, () => [Math.floor(r() * W), Math.floor(r() * H * 0.8), r()])
  return paint(W, H, (x, y) => {
    const s = stars.find(([sx, sy]) => sx === x && sy === y)
    if (s) return s[2] > 0.8 ? [210, 214, 236] : [110, 116, 150]
    return banded([[0, '#05070f'], [0.7, '#0e1020'], [1, '#1a1a26']], y / H, x, y, { spread: 0.08 })
  })
}

function line(g, a, b, color, width = 1) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)))
  for (let i = 0; i <= n; i += 1) px(g, a.x + ((b.x - a.x) * i) / n - (width - 1) / 2, a.y + ((b.y - a.y) * i) / n - (width - 1) / 2, color, width, width)
}

export const RIBBON_TOSS = {
  id: 'ribbons',
  title: 'Ribbon Toss',
  size: [W, H],
  controls: 'dirs',
  help: 'Press on your ribbon, draw it back and flick it up into the branches (or ← → aim, ↑ ↓ how hard, Space throws) · catch a branch high up · mind the old ribbons',
  fieldNote: 'Cloth that rots away is kindest to a wishing tree. A tight ribbon can strangle a branch as it grows.',
  sounds: ['throw', 'leaf', 'knock', 'night'],

  create({ sound, finish, day = 'today', place = 'ribbons', traces = null, rng = Math.random }) {
    const back = sky()
    const tree = treeFor(day)
    let tied = [] // the ribbons on the tree: [{b, u, c, old?, against?}]
    traces?.list('ribbons', place).then((list) => {
      tied = [...(list || []).map((t) => t.data).filter((d) => d && Number.isInteger(d.b) && d.b >= 0 && d.b < tree.branches.length).slice(-30), ...tied]
    })
    // old ribbons, faded; one of them (the haunting) hangs against the wind
    const haunted = Math.floor(rng() * 7)
    for (let k = 0; k < 7; k += 1) tied.push({ b: Math.floor(rng() * tree.branches.length), u: 0.3 + rng() * 0.6, c: Math.floor(rng() * COLORS.length), old: true, against: k === haunted })
    sound.loop('night', { volume: 0.18 })
    let s

    function reset() {
      s = { t: 0, aim: 0.375, strength: 0.5, grip: null, pebble: null, throws: 0, color: Math.floor(rng() * COLORS.length), score: 0, best: 0, mine: [], over: false, message: 'Draw your ribbon back, and flick it up into the tree.' }
    }
    reset()

    const wind = () => Math.sin(s.t * 0.6) * 0.7 + Math.sin(s.t * 1.7) * 0.3
    const swayOf = (b) => Math.sin(s.t * 1.3 + b.phase) * wind() * 0.35
    /** An old (or tonight's) ribbon: where it's tied, and where its end blows to. */
    const hanging = (r) => {
      const b = tree.branches[r.b]
      const top = along(b, r.u, swayOf(b))
      const lean = (r.against ? -1 : 1) * wind() * 0.5
      return { top, end: [top[0] + lean, top[1] - 1.1, top[2] + lean * 0.3] }
    }

    function throwWith(v) {
      s.pebble = { p: [...START], v, rope: Array.from({ length: SEGMENTS }, () => [...START]), prev: Array.from({ length: SEGMENTS }, () => [...START]), knocked: false }
      s.throws += 1
      s.message = ''
      sound.play('throw', { volume: 0.3 })
    }

    function end() {
      s.over = true
      const best = s.mine.reduce((a, m) => (m.h > (a?.h ?? -1) ? m : a), null)
      if (best) traces?.leave('ribbons', place, { b: best.b, u: Math.round(best.u * 100) / 100, c: s.color })
      finish({ score: s.score, keepsake: { color: s.color, height: s.best }, message: s.best ? `Your ribbon is tied ${s.best} high in the tree.` : 'None caught.' })
    }

    function fly(dt) {
      const pb = s.pebble
      const [p, v] = [pb.p, pb.v]
      v[1] -= GRAVITY * dt
      v[0] += wind() * 0.8 * dt
      for (let a = 0; a < 3; a += 1) p[a] += v[a] * dt
      // the ribbon follows the pebble, hanging and blowing
      pb.rope[0] = [...p]
      for (let i = 1; i < SEGMENTS; i += 1) {
        const q = pb.rope[i]
        const o = pb.prev[i]
        const next = [q[0] + (q[0] - o[0]) * 0.96 + wind() * 0.3 * dt * dt * 60, q[1] + (q[1] - o[1]) * 0.96 - GRAVITY * 0.4 * dt * dt, q[2] + (q[2] - o[2]) * 0.96]
        pb.prev[i] = q
        const prev = pb.rope[i - 1]
        const d = Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]) || 1
        pb.rope[i] = [prev[0] + ((next[0] - prev[0]) * LINK) / d, prev[1] + ((next[1] - prev[1]) * LINK) / d, prev[2] + ((next[2] - prev[2]) * LINK) / d]
      }
      const topping = v[1] < SLOW
      // an old ribbon, hanging where it tops out, knocks it back down
      if (!pb.knocked && topping) {
        for (const r of tied) {
          if (!r.old) continue
          const { top, end: e } = hanging(r)
          if (nearLine(p, top, e) < reach(p)) {
            pb.knocked = true
            v[0] *= -0.3
            v[2] *= -0.3
            v[1] = Math.min(v[1], 0) * 0.3
            sound.play('leaf', { volume: 0.2, rate: 1.6 })
            s.message = 'An old ribbon knocked it down.'
          }
        }
      }
      // the trunk: it strikes it, and falls
      const tr = tree.trunk
      if (!pb.knocked && p[1] < TOP && Math.abs(p[0] - tr[0]) < 0.5 && p[2] > tr[2] - 1.2 && p[2] < tr[2] + 0.5) {
        pb.knocked = true
        v[0] = (p[0] - tr[0]) * 2
        v[2] = -Math.abs(v[2]) * 0.3
        v[1] = Math.min(v[1], 0)
        sound.play('knock', { volume: 0.2, rate: 1.4 })
        s.message = 'It struck the trunk, and fell.'
      }
      // a branch (out from the trunk): as it tops out over one, it wraps round and stays
      if (!pb.knocked && topping) {
        const near = reach(p)
        for (const [bi, b] of tree.branches.entries()) {
          for (let u = 0.22; u <= 1; u += 0.04) {
            const q = along(b, u, swayOf(b))
            if (apart(q, p) < near) {
              const h = Math.round((q[1] / TOP) * 100)
              s.mine.push({ b: bi, u, h })
              tied.push({ b: bi, u, c: s.color })
              s.score += h
              s.best = Math.max(s.best, h)
              s.message = h > 70 ? 'High in the tree. A good wish.' : 'Caught.'
              sound.play('leaf', { volume: 0.3 })
              sound.chime(note(Math.floor(h / 15) + 2), { volume: 0.05 })
              s.pebble = null
              return
            }
          }
        }
      }
      if (p[1] < 0.4 && v[1] < 0) {
        s.pebble = null
        if (!pb.knocked) s.message = 'It fell back down.'
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.pebble) {
          // (in small steps, so a fast pebble can't pass a branch between frames)
          for (let i = 0; i < 3 && s.pebble; i += 1) fly(dt / 3)
          if (!s.pebble && s.throws >= THROWS) end()
          return
        }
        if (s.throws >= THROWS) return end()
        // the keys: which way, how hard (a faint arc shows where), Space to throw
        if (input.taps.has('left')) s.aim = clamp(s.aim - 0.125, -1, 1)
        if (input.taps.has('right')) s.aim = clamp(s.aim + 0.125, -1, 1)
        if (input.taps.has('up')) s.strength = clamp(s.strength + 0.1, 0, 1)
        if (input.taps.has('down')) s.strength = clamp(s.strength - 0.1, 0, 1)
        if (input.left || input.right || input.taps.size) s.keyed = true
        if (input.taps.has('button')) return throwWith(fromKeys(s.aim, s.strength))
        // the flick: press on your ribbon, draw it back, flick it up
        const p = input.pointer
        if (input.touching && p) {
          if (!s.grip && input.pressed && !input.taps.has('button') && p.y > H * 0.55) s.grip = { marks: [] }
          if (s.grip) {
            s.grip.marks.push({ x: p.x, y: p.y, t: s.t })
            s.grip.marks = s.grip.marks.filter((m) => s.t - m.t < 0.25)
          }
        } else if (s.grip) {
          // let go: how fast, and which way, the hand was going
          const marks = s.grip.marks.filter((m) => s.t - m.t < 0.12)
          s.grip = null
          if (marks.length >= 2) {
            const a = marks[0]
            const b = marks[marks.length - 1]
            const dt2 = Math.max(0.016, b.t - a.t)
            const v = fromFlick((b.x - a.x) / dt2, (b.y - a.y) / dt2)
            if (v) {
              s.keyed = false
              return throwWith(v)
            }
          }
          s.message = 'Flick it up, quick, as you let go.'
        }
      },

      draw(g) {
        g.drawImage(back, 0, 0)
        // the trunk, rising into the crown
        const trunk = tree.trunk
        for (let y = 0; y < TOP; y += 0.5) {
          const a = project([trunk[0], y, trunk[2]])
          const b = project([trunk[0], y + 0.5, trunk[2]])
          if (a && b) line(g, a, b, '#2a2018', Math.max(1, Math.round((0.55 - y * 0.03) * (FOCAL / a.z))))
        }
        // the branches (farthest first), their twigs
        const order = tree.branches.map((b, i) => [i, project(along(b, 0.6))?.z ?? 0]).sort((x, y) => y[1] - x[1])
        for (const [bi] of order) {
          const b = tree.branches[bi]
          const sway = swayOf(b)
          for (let i = 0; i < 10; i += 1) {
            const a = project(along(b, i / 10, sway))
            const c = project(along(b, (i + 1) / 10, sway))
            if (a && c) line(g, a, c, i < 4 ? '#30241a' : '#3a2c20', Math.max(1, Math.round((0.16 - i * 0.012) * (FOCAL / a.z))))
          }
          for (const tw of b.twigs) {
            const base = along(b, tw.u, sway)
            const a = project(base)
            const c = project([base[0] + tw.dx, base[1] + tw.dy, base[2] + tw.dz])
            if (a && c) line(g, a, c, '#3a2c20')
          }
        }
        // the ribbons tied there
        for (const r of tied) {
          const { top, end: e } = hanging(r)
          const a = project(top)
          const c = project(e)
          if (a && c) line(g, a, c, r.old ? 'rgba(200,190,170,0.6)' : COLORS[r.c], Math.max(1, Math.round(0.06 * (FOCAL / a.z))))
        }
        // yours, in the air
        const pb = s.pebble
        if (pb) {
          for (let i = 1; i < SEGMENTS; i += 1) {
            const a = project(pb.rope[i - 1])
            const c = project(pb.rope[i])
            if (a && c) line(g, a, c, COLORS[s.color], Math.max(1, Math.round(0.05 * (FOCAL / a.z))))
          }
          const q = project(pb.p)
          if (q) px(g, q.x - 1, q.y - 1, '#9a9aa2', Math.max(2, Math.round(0.12 * (FOCAL / q.z))), Math.max(2, Math.round(0.12 * (FOCAL / q.z))))
        } else if (s.throws < THROWS) {
          // the arc it'll take, when you're aiming with the keys
          if (s.keyed) {
            const v = fromKeys(s.aim, s.strength)
            const p = [...START]
            for (let i = 0; i < 60; i += 1) {
              v[1] -= GRAVITY * 0.05
              for (let a = 0; a < 3; a += 1) p[a] += v[a] * 0.05
              if (p[1] < 0.5) break
              const q = project(p)
              if (q && i % 2 === 0) px(g, q.x, q.y, 'rgba(232,224,200,0.45)')
            }
          }
          // your hand, holding the ribbon and its pebble (drawn back, while you're gripping)
          const grip = s.grip?.marks[s.grip.marks.length - 1]
          const hx = grip ? clamp(grip.x, 20, W - 20) : W / 2 + 10
          const hy = grip ? clamp(grip.y, H * 0.6, H - 4) : H - 14
          px(g, hx - 4, hy, '#d8d0c4', 8, 6)
          px(g, hx - 5, hy + 1, '#ece6da', 2, 4)
          for (let k = 0; k < 7; k += 1) px(g, hx + 1 + Math.sin(s.t * 3 + k) * 0.6, hy - 1 - k * 1.5, COLORS[s.color], 1, 2)
          px(g, hx, hy - 13, '#9a9aa2', 3, 3)
        }
        for (let k = 0; k < THROWS; k += 1) px(g, W - 8 - k * 5, 4, k < s.throws ? '#3a3a40' : COLORS[s.color], 3, 3)
        if (s.keyed && !pb) {
          px(g, 4, H - 6, '#1a1410', 24, 2)
          px(g, 4, H - 6, COLORS[s.color], Math.round(24 * s.strength), 2)
        }
      },

      status: () => ({ score: s.score, over: s.over, message: s.message || `${THROWS - s.throws} ribbons left` }),
      restart: reset,
      get debug() {
        return Object.assign(s, { tree, tied })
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
