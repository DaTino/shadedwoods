/**
 * The Way Out (Cedar Tangle). You're a wisp of smoke from the hearth, rising through the tangle.
 * Lean left and right to drift through the gaps between the crooked branches, and hold to rise
 * faster (though you thin out faster too). Draughts push you about, and every brush with a branch
 * thins you more. Get out to the open sky.
 *
 * The haunting: when the smoke gets out, for a moment it takes a shape against the sky, and is gone.
 */
import { banded, clamp, glow, note, paint, px, seeded, TAU } from './kit.js'

const W = 160
const H = 120
const TALL = 720
const BAND = 46

/** The tangle: crooked branches from either side, with a gap to get through, and draughts. */
export function tangle(day, round) {
  const r = seeded(day, 'wayout', round)
  const branches = []
  const draughts = []
  for (let y = TALL - 90; y > 60; y -= BAND * (0.8 + r() * 0.4)) {
    const gap = 30 - Math.min(10, (TALL - y) / 70) + r() * 10
    const at = 24 + r() * (W - 48 - gap)
    const wiggle = () => Array.from({ length: 12 }, () => Math.round((r() - 0.5) * 5))
    branches.push({ y: Math.round(y), from: 0, to: Math.round(at), bumps: wiggle() })
    branches.push({ y: Math.round(y + (r() - 0.5) * 10), from: Math.round(at + gap), to: W, bumps: wiggle() })
    if (r() < 0.5) draughts.push({ y: Math.round(y - BAND / 2), push: (r() < 0.5 ? -1 : 1) * (14 + r() * 16) })
  }
  return { branches, draughts }
}

const branchY = (b, x) => b.y + b.bumps[Math.floor(((x - b.from) / Math.max(1, b.to - b.from)) * 11.99)]

function sky() {
  return paint(W, TALL, (x, y) => {
    if (y < 50) return banded([[0, '#0a0e1c'], [1, '#1c2238']], y / 50, x, y)
    return banded([[0, '#14120e'], [1, '#22160e']], (y - 50) / (TALL - 50), x, y, { spread: 0.1 })
  })
}

export const THE_WAY_OUT = {
  id: 'wayout',
  title: 'The Way Out',
  size: [W, H],
  help: '← → lean the smoke through the gaps · hold Space to rise faster (you thin out faster too)',
  fieldNote: 'Some white cedars on the cliffs of the Niagara Escarpment are more than a thousand years old.',
  sounds: ['fire', 'leaf'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const art = sky()
    let s
    let round = 0
    sound.loop('fire', { volume: 0.18 })

    function reset() {
      round += 1
      s = { t: 0, x: 80, y: TALL - 30, vx: 0, thick: 1, map: tangle(day, round), brush: 0, path: [], pathT: 0, over: false, out: false, shape: rng() < 0.6 ? Math.floor(rng() * 3) : -1, shapeT: 0 }
    }
    reset()

    function end(out) {
      s.over = true
      s.out = out
      const score = out ? Math.round(1000 + s.thick * 1000 + Math.max(0, 60 - s.t) * 5) : Math.round((TALL - 30 - s.y) * 1.2)
      if (out) [0, 2, 4, 7].forEach((k, i) => sound.chime(note(k + 2), { volume: 0.05, delay: i * 0.12 }))
      finish({ score: Math.min(2400, score), keepsake: { path: s.path, out }, message: out ? 'Out, into the open sky.' : 'The smoke thinned to nothing in the branches.' })
    }

    return {
      update(dt, input) {
        if (s.over) {
          s.shapeT += dt
          return
        }
        s.t += dt
        let lean = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (input.pointer?.active) lean = clamp((input.pointer.x - s.x) / 12, -1, 1)
        s.vx += lean * 90 * dt
        for (const d of s.map.draughts) if (Math.abs(s.y - d.y) < 12) s.vx += d.push * dt * 2
        s.vx *= 1 - 2.4 * dt
        s.x = clamp(s.x + s.vx * dt, 3, W - 3)
        const fast = input.held
        s.y -= (fast ? 42 : 20) * dt
        s.thick -= (fast ? 0.016 : 0.007) * dt * (1 + s.t / 60)
        s.brush = Math.max(0, s.brush - dt)
        for (const b of s.map.branches) {
          if (s.x < b.from - 2 || s.x > b.to + 2) continue
          if (Math.abs(s.y - branchY(b, s.x)) < 3 && s.brush <= 0) {
            s.thick -= 0.13
            s.brush = 0.5
            s.vx = b.from === 0 ? 20 : -20 // pushed off it, toward the gap
            sound.play('leaf', { volume: 0.25, rate: 1.5 })
          }
        }
        if ((s.pathT += dt) > 0.5) {
          s.pathT = 0
          s.path.push(Math.round(s.x))
          if (s.path.length > 60) s.path.shift()
        }
        if (s.thick <= 0) return end(false)
        if (s.y <= 40) end(true)
      },

      draw(g, time) {
        const cam = Math.round(clamp(s.y - 70, 0, TALL - H))
        g.drawImage(art, 0, -cam)
        // stars, once you're near the top
        if (cam < 60) for (let k = 0; k < 14; k += 1) px(g, (k * 47) % W, ((k * 29) % 44) - cam, '#c8d0e8')
        for (const d of s.map.draughts) {
          const y = d.y - cam
          if (y < -4 || y > H + 4) continue
          for (let k = 0; k < 5; k += 1) px(g, ((k * 37 + time * d.push * 2) % (W + 20)) - 10, y + (k % 3) * 2, 'rgba(200,190,170,0.25)', 6, 1)
        }
        for (const b of s.map.branches) {
          const y0 = b.y - cam
          if (y0 < -10 || y0 > H + 10) continue
          for (let x = b.from; x < b.to; x += 1) {
            const y = branchY(b, x) - cam
            px(g, x, y, '#3a2c1e', 1, 2)
            if ((x + b.y) % 7 === 0) px(g, x, y - 2, '#2a4a34', 2, 2) // cedar sprays
          }
        }
        // the smoke: a thinning plume, and its trail
        const sy = s.y - cam
        const a = clamp(s.thick, 0.15, 1)
        for (let k = 0; k < 7; k += 1) px(g, s.x + Math.sin(time * 3 + k) * (1 + k * 0.5), sy + k * 3, `rgba(200,200,205,${(a * (1 - k / 8) * 0.7).toFixed(2)})`, 3, 2)
        glow(g, s.x, sy, 5, [220, 220, 230], 0.35 * a)
        // the haunting: the shape it makes against the sky
        if (s.out && s.shape >= 0 && s.shapeT < 2) {
          g.globalAlpha = Math.min(1, (2 - s.shapeT) * 1.2) * 0.6
          const cx = s.x
          const cy = sy - 18
          if (s.shape === 0) for (let k = 0; k < 20; k += 1) px(g, cx + Math.cos((k / 20) * TAU) * 7, cy + Math.sin((k / 20) * TAU) * 9, '#d8dce8') // a face, turned away
          else if (s.shape === 1) for (let k = -8; k <= 8; k += 1) px(g, cx + k, cy - Math.abs(k) * 0.6 + (Math.abs(k) > 6 ? 2 : 0), '#d8dce8') // a bird
          else for (let k = 0; k < 5; k += 1) px(g, cx - 4 + k * 2, cy - 6 - (k % 4 ? 2 : 0), '#d8dce8', 1, 6) // a hand
          g.globalAlpha = 1
        }
        px(g, 4, H - 6, '#1a1410', 40, 3)
        px(g, 4, H - 6, '#d8d8e0', Math.round(40 * clamp(s.thick, 0, 1)), 3)
      },

      status: () => ({ score: Math.round((TALL - 30 - s.y) * 1.2), over: s.over, message: s.over ? (s.out ? 'Out.' : 'Thinned away.') : `${Math.round(((TALL - 30 - s.y) / (TALL - 70)) * 100)}% of the way up` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('fire')
      },
    }
  },

  /** The keepsake: the shape the smoke made on its way up. */
  drawKeepsake(g, { path = [], out = false }, w, h) {
    g.fillStyle = out ? '#9aa0b0' : '#6a6a70'
    path.forEach((x, i) => g.fillRect(4 + (x / W) * (w - 8), h - 4 - (i / Math.max(1, path.length)) * (h - 8), 2, 2))
  },
}
