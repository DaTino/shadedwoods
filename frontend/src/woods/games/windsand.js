/**
 * What the Wind Uncovers (Ghost Forest). The wind sweeps across the dune, and for a moment things
 * show through: Petoskey stones, old glass worn smooth, the silver roots of buried trees. Dig each
 * one before the sand blows back. Dig where a buried branch is and it snaps (three, and the round is
 * over). Gusts come faster as you go, until the wind dies down.
 *
 * The haunting: once, the wind uncovers a line of footprints going into the dune, and fills them in.
 */
import { banded, clamp, glow, note, paint, px, seeded, TAU } from './kit.js'

const W = 160
const H = 120
const ROUND = 100
const SNAPS = 3
const KINDS = {
  petoskey: { points: 30, color: '#8a8478', w: 4 },
  glass: { points: 20, color: '#6ab0a0', w: 3 },
  root: { points: 10, color: '#c8ccd0', w: 6 },
  branch: { points: 0, color: '#5a4a38', w: 9 },
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const ripple = Math.sin(x * 0.35 + Math.sin(y * 0.18) * 2.2 + y * 0.12)
    return banded([[0, '#b8a07a'], [0.5, '#9a845e'], [1, '#7a6648']], 0.5 + ripple * 0.3 + y / 400, x, y, { spread: 0.1 })
  })
}

export const WIND_UNCOVERS = {
  id: 'windsand',
  title: 'What the Wind Uncovers',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap (or move with the arrows and press Space) to dig what the wind shows · not the buried branches',
  fieldNote: 'Petoskey stones are fossil coral from a warm sea that covered Michigan about 350 million years ago.',
  sounds: ['leaf', 'knock', 'lapping'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('lapping', { volume: 0.15 })

    function bury() {
      const items = []
      for (let k = 0; k < 26; k += 1) {
        const u = rng()
        const kind = u < 0.2 ? 'petoskey' : u < 0.42 ? 'glass' : u < 0.72 ? 'root' : 'branch'
        items.push({ kind, x: 8 + rng() * (W - 16), y: 14 + rng() * (H - 24), shown: 0, dug: false })
      }
      return items
    }

    function reset() {
      s = { t: 0, items: bury(), gusts: [], next: 1, cursor: { x: 80, y: 60 }, score: 0, snaps: 0, found: { petoskey: 0, glass: 0, root: 0 }, puffs: [], over: false, prints: rng() < 0.6 ? { at: 20 + rng() * 40, t: -1 } : null }
    }
    reset()

    function end(why) {
      s.over = true
      finish({ score: s.score, keepsake: { score: s.score, petoskey: s.found.petoskey }, message: `${why} ${s.found.petoskey} Petoskey stones, ${s.found.glass} bits of glass, ${s.found.root} roots.` })
    }

    function dig(x, y) {
      s.puffs.push({ x, y, t: 0 })
      let best = null
      for (const it of s.items) {
        if (it.dug || it.shown <= 0) continue
        const d = Math.hypot(it.x - x, it.y - y)
        if (d < KINDS[it.kind].w + 3 && (!best || d < best.d)) best = { it, d }
      }
      if (!best) return
      const it = best.it
      it.dug = true
      if (it.kind === 'branch') {
        s.snaps += 1
        sound.play('knock', { volume: 0.5, rate: 1.3 })
        if (s.snaps >= SNAPS) end('Too many branches snapped.')
        return
      }
      s.score += KINDS[it.kind].points
      s.found[it.kind] += 1
      sound.play('leaf', { volume: 0.25, rate: 1.3 })
      sound.chime(note(it.kind === 'petoskey' ? 6 : it.kind === 'glass' ? 4 : 2), { volume: 0.05, duration: 0.4 })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.t > ROUND) return end('The wind died down.')
        const c = s.cursor
        c.x = clamp(c.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 95 * dt, 2, W - 2)
        c.y = clamp(c.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 95 * dt, 2, H - 2)
        if (input.pressed) {
          if (input.pointer && !input.taps.has('button')) {
            c.x = input.pointer.x
            c.y = input.pointer.y
          }
          dig(c.x, c.y)
        }
        // gusts: a band of wind sweeping across, uncovering what it passes
        if ((s.next -= dt) <= 0) {
          const ltr = rng() < 0.5
          s.gusts.push({ x: ltr ? -20 : W + 20, v: (ltr ? 1 : -1) * (120 + s.t), w: 16 + rng() * 14 })
          s.next = Math.max(0.7, 2.6 - s.t / 45) * (0.6 + rng() * 0.8)
        }
        const show = Math.max(0.75, 1.7 - s.t / 90)
        for (const gst of s.gusts) {
          gst.x += gst.v * dt
          for (const it of s.items) if (!it.dug && Math.abs(it.x - gst.x) < gst.w / 2) it.shown = show
        }
        s.gusts = s.gusts.filter((gst) => gst.x > -40 && gst.x < W + 40)
        for (const it of s.items) it.shown = Math.max(0, it.shown - dt)
        // the dune lays down new things as old ones are taken
        if (s.items.filter((it) => !it.dug).length < 18) s.items.push(...bury().slice(0, 4))
        s.items = s.items.filter((it) => !it.dug || it.shown > 0)
        s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.4)
        if (s.prints && s.prints.t < 0 && s.t > s.prints.at) s.prints.t = 0
        if (s.prints && s.prints.t >= 0) s.prints.t += dt
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        for (const it of s.items) {
          if (it.shown <= 0 || it.dug) continue
          const k = KINDS[it.kind]
          const a = clamp(it.shown * 2, 0, 1)
          g.globalAlpha = a
          if (it.kind === 'petoskey') {
            px(g, it.x - 2, it.y - 1, k.color, 5, 3)
            px(g, it.x - 1, it.y, '#5a5650')
            px(g, it.x + 1, it.y - 1, '#5a5650')
          } else if (it.kind === 'glass') {
            px(g, it.x - 1, it.y - 1, k.color, 3, 2)
            px(g, it.x, it.y - 1, '#c8f0e8')
          } else if (it.kind === 'root') {
            for (let d = -3; d <= 3; d += 1) px(g, it.x + d, it.y + Math.round(Math.sin(d * 0.9)), k.color)
          } else {
            for (let d = -4; d <= 4; d += 1) px(g, it.x + d, it.y + Math.round(d * 0.3), k.color)
            px(g, it.x + 2, it.y - 2, k.color, 1, 2)
          }
          g.globalAlpha = 1
          if (it.kind !== 'branch') glow(g, it.x, it.y, 4, [255, 240, 210], 0.15 * a)
        }
        // the haunting: footprints going into the dune, then filled in
        if (s.prints && s.prints.t >= 0 && s.prints.t < 3) {
          g.globalAlpha = s.prints.t < 2 ? 0.8 : 0.8 * (3 - s.prints.t)
          for (let k = 0; k < 7; k += 1) px(g, 18 + k * 9, 100 - k * 9 + (k % 2) * 2, '#5a4a32', 2, 3)
          g.globalAlpha = 1
        }
        for (const gst of s.gusts) {
          for (let y = 0; y < H; y += 3) {
            const x = gst.x + Math.sin(y * 0.3 + time * 8) * 3
            px(g, x - gst.w / 2 + ((y * 7) % gst.w), y, 'rgba(240,225,190,0.35)', 3, 1)
          }
        }
        for (const p of s.puffs) for (let k = 0; k < 6; k += 1) px(g, p.x + Math.cos((k / 6) * TAU) * p.t * 14, p.y + Math.sin((k / 6) * TAU) * p.t * 8, 'rgba(210,190,150,0.7)')
        const c = s.cursor
        px(g, c.x - 4, c.y, '#f0e8d8', 3, 1)
        px(g, c.x + 2, c.y, '#f0e8d8', 3, 1)
        px(g, c.x, c.y - 4, '#f0e8d8', 1, 3)
        px(g, c.x, c.y + 2, '#f0e8d8', 1, 3)
        for (let k = 0; k < SNAPS; k += 1) px(g, 4 + k * 5, 4, k < s.snaps ? '#3a2a1a' : '#7a6648', 3, 3)
        px(g, W - 44, 4, '#5a4a32', 40, 2)
        px(g, W - 44, 4, '#f0e8d8', Math.round(40 * (1 - s.t / ROUND)), 2)
      },

      status: () => ({ score: s.score, over: s.over, message: `${s.found.petoskey} Petoskey · ${s.found.glass} glass · ${s.found.root} roots` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: a Petoskey stone, its six-sided pattern drawn from your score. */
  drawKeepsake(g, { score = 0 }, w, h) {
    const r = seeded('petoskey', score)
    const cx = w / 2
    const cy = h / 2
    const off = Math.floor(r() * 6) // each score its own stone
    for (let y = -16; y <= 16; y += 1) {
      for (let x = -24; x <= 24; x += 1) {
        if ((x / 24) ** 2 + (y / 16) ** 2 > 1) continue
        // hexagonal cells, each with a dark eye
        const xx = x + off
        const q = Math.round(xx / 6)
        const rr = Math.round((y - (q % 2) * 3) / 6)
        const ex = xx - q * 6
        const ey = y - (q % 2) * 3 - rr * 6
        const d = Math.hypot(ex, ey)
        g.fillStyle = d < 1.2 ? '#3a3630' : d > 2.6 ? '#6a6458' : '#9a9282'
        g.fillRect(cx + x, cy + y, 1, 1)
      }
    }
  },
}
