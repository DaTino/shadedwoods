/**
 * The Wishing Well (The Old Well). Looking down the shaft: the bucket hangs far below, swinging and
 * bobbing on its rope. Toss acorns down into it: aim, judge how it's swinging, and let go (the acorn
 * takes a moment to fall). Every fourth is a coin from your pocket, and counts double. The bucket
 * swings wider as you go. Ten throws.
 *
 * Together: tonight's acorns, all in the bucket, as a tally on the well's rim.
 * The haunting: something tosses an acorn back up.
 */
import { banded, clamp, glow, note, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
const C = { x: 80, y: 60 }
const RIM = 54
const FALL = 1.1
const THROWS = 10

function backdrop() {
  return paint(W, H, (x, y) => {
    const d = Math.hypot(x - C.x, y - C.y)
    if (d > RIM + 6) return banded([[0, '#1a1a1e'], [1, '#0c0c10']], ((x * 5 + y * 3) % 9) / 9, x, y) // the ground round the well
    if (d > RIM) return (Math.floor(Math.atan2(y - C.y, x - C.x) * 8) + Math.floor(d)) % 3 ? [86, 84, 80] : [64, 62, 60] // the rim stones
    // the shaft, darker toward the water far below
    return banded([[0, '#05080c'], [0.6, '#0e1418'], [1, '#22262a']], d / RIM, x, y, { spread: 0.1 })
  })
}

export const WISHING_WELL = {
  id: 'wishingwell',
  title: 'The Wishing Well',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → aim (or tap where) · Space to let go · it takes a moment to fall, so lead the swinging bucket',
  fieldNote: 'A well has to reach below the water table, where the ground stays wet all year.',
  sounds: ['splash', 'knock', 'strike', 'throw'],

  create({ sound, finish, place = 'well', traces = null, rng = Math.random }) {
    const back = backdrop()
    let tally = null
    traces?.tally('wishingwell', place).then((n) => (tally = n ?? 0))
    let s

    function reset() {
      s = { t: 0, aim: { x: C.x, y: C.y }, throws: 0, falling: [], hits: 0, coins: 0, streak: 0, score: 0, best: null, swing: 10, back: null, haunt: rng() < 0.35, over: false, message: '' }
    }
    reset()

    const bucket = (t = s.t) => ({
      x: C.x + Math.sin(t * 1.1) * s.swing,
      y: C.y + Math.sin(t * 1.43 + 1) * s.swing * 0.7,
      r: 7 + Math.sin(t * 2.3) * 0.8, // bobbing, so it looks a little nearer and further
    })

    function end() {
      s.over = true
      if (s.hits) traces?.addTally('wishingwell', place, s.hits).then((n) => n != null && (tally = n))
      finish({ score: s.score, keepsake: { hits: s.hits, of: THROWS, best: s.best }, message: `${s.hits} of ${THROWS} in the bucket${s.coins ? `, ${s.coins} of them coins` : ''}.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        const a = s.aim
        a.x = clamp(a.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 50 * dt, C.x - RIM + 4, C.x + RIM - 4)
        a.y = clamp(a.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 50 * dt, C.y - RIM + 4, C.y + RIM - 4)
        const tapped = input.pressed && input.pointer && !input.taps.has('button')
        if (tapped) {
          a.x = input.pointer.x
          a.y = input.pointer.y
        }
        if (input.pressed && s.throws < THROWS && s.falling.length === 0) {
          s.throws += 1
          s.falling.push({ x: a.x, y: a.y, t: 0, coin: s.throws % 4 === 0 })
          sound.play('throw', { volume: 0.2, rate: 1.4 })
        }
        for (const f of s.falling) {
          f.t += dt
          if (f.t < FALL) continue
          f.done = true
          const b = bucket()
          const d = Math.hypot(f.x - b.x, f.y - b.y)
          if (d < b.r) {
            s.hits += 1
            s.streak += 1
            if (f.coin) s.coins += 1
            const pts = (f.coin ? 20 : 10) + s.streak * 2
            s.score += pts
            if (!s.best || d < s.best.d) s.best = { d: Math.round(d * 10) / 10, dx: Math.round(f.x - C.x), dy: Math.round(f.y - C.y) }
            s.message = f.coin ? 'A coin, in the bucket.' : 'In.'
            sound.play('knock', { volume: 0.4, rate: 1.6 })
            sound.chime(note(s.streak + 2), { volume: 0.05 })
            if (s.haunt && s.hits >= 2) {
              s.back = { t: 0 } // something tosses one back up
              s.haunt = false
            }
          } else {
            s.streak = 0
            s.message = d < b.r + 4 ? 'Off the rim of the bucket.' : 'Into the water.'
            sound.play(d < b.r + 4 ? 'strike' : 'splash', { volume: 0.3, rate: d < b.r + 4 ? 1.8 : 1.4 })
          }
          s.swing = Math.min(34, s.swing + 2.4)
        }
        s.falling = s.falling.filter((f) => !f.done)
        if (s.back && (s.back.t += dt) > 1.6) s.back = null
        if (s.throws >= THROWS && !s.falling.length && !s.back) end()
      },

      draw(g) {
        g.drawImage(back, 0, 0)
        // the moon on the water, far down
        glow(g, C.x + 10, C.y - 8, 6, [220, 225, 240], 0.3)
        const b = bucket()
        // the rope, from the windlass above down to the bucket
        for (let k = 0; k < 12; k += 1) px(g, C.x - 30 + ((b.x - (C.x - 30)) * k) / 12, C.y - RIM + 2 + ((b.y - (C.y - RIM + 2)) * k) / 12, 'rgba(150,130,100,0.6)')
        for (let a = 0; a < TAU; a += 0.2) px(g, b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, '#6a4a2a')
        px(g, b.x - b.r + 2, b.y - 1, '#14100c', b.r * 2 - 3, 3)
        for (const f of s.falling) {
          const u = f.t / FALL
          const size = Math.max(1, Math.round(3 - u * 2))
          const x = f.x + (C.x - f.x) * u * 0.05
          const y = f.y - (1 - u) * 6
          px(g, x - 1, y - 1, f.coin ? '#e8d070' : '#8a5a2a', size, size)
        }
        if (s.back) {
          const u = s.back.t / 1.6
          const size = Math.round(1 + u * 4)
          px(g, C.x - 2 + u * 50, C.y - u * 70, '#8a5a2a', size, size)
        }
        // the aim
        const a = s.aim
        px(g, a.x - 3, a.y, '#e8e0c8', 2, 1)
        px(g, a.x + 2, a.y, '#e8e0c8', 2, 1)
        px(g, a.x, a.y - 3, '#e8e0c8', 1, 2)
        px(g, a.x, a.y + 2, '#e8e0c8', 1, 2)
        // throws left, and the coin to come
        for (let k = 0; k < THROWS; k += 1) px(g, 4 + k * 5, H - 6, k < s.throws ? '#3a3a3e' : (k + 1) % 4 === 0 ? '#e8d070' : '#8a5a2a', 3, 3)
        if (tally) for (let k = 0; k < Math.min(40, tally); k += 1) px(g, C.x + Math.cos((k / 40) * TAU - 1.57) * (RIM + 3), C.y + Math.sin((k / 40) * TAU - 1.57) * (RIM + 3), '#c8a060')
      },

      status: () => ({ score: s.score, over: s.over, message: s.message || (tally ? `Tonight: ${tally} acorns in the bucket` : `${THROWS - s.throws} throws left`) }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: your best throw, down the well. */
  drawKeepsake(g, { hits = 0, of = THROWS, best = null }, w, h) {
    const cx = w / 2
    const cy = h / 2
    g.fillStyle = '#56544f'
    for (let a = 0; a < TAU; a += 0.15) g.fillRect(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 1, 1)
    g.fillStyle = '#6a4a2a'
    for (let a = 0; a < TAU; a += 0.4) g.fillRect(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 1, 1)
    if (best) {
      g.fillStyle = '#8a5a2a'
      for (let k = 0; k < 6; k += 1) g.fillRect(cx + (best.dx / 54) * 18 * (1 - k / 6), cy + (best.dy / 54) * 18 * (1 - k / 6), 1, 1)
    }
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(`${hits}/${of}`, 3, h - 3)
  },
}
