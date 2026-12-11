/**
 * The Bell Rope (The Bell Oak). Climb the bell rope by ringing on the beat: each pull right on the
 * beat takes you up a hand's length, and a miss lets you slide. The beat quickens as you climb. Reach
 * the bough, and ring the bell from up there.
 *
 * The haunting: after you stop, the bell rings once more.
 */
import { banded, clamp, glow, note, paint, px, shadeFigure } from './kit.js'

const W = 160
const H = 120
const TOP = 20 // hand's lengths to the bough
const WINDOW = 0.13
const TIME = 70

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y < 22 && x > 20 && x < 150 && Math.abs(y - 14 - Math.sin(x * 0.05) * 3) < 3) return [42, 32, 24] // the bough
    if (x > 136 && x < 148) return banded([[0, '#2a2018'], [1, '#1a140e']], y / H, x, y) // the oak's trunk
    return banded([[0, '#0a0c14'], [1, '#1a1c22']], y / H, x, y, { spread: 0.08 })
  })
}

export const THE_BELL_ROPE = {
  id: 'bellrope',
  title: 'The Bell Rope',
  size: [W, H],
  help: 'Space (or tap) on the beat to pull yourself up the rope · off the beat, or missing one, and you slide',
  fieldNote: 'Sound carries further on cool, still nights, when the air near the ground is colder than the air above.',
  sounds: ['leaf', 'night'],

  create({ sound, finish }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    function reset() {
      s = { t: 0, beatAt: 1.2, gap: 0.95, height: 0, shown: 0, pulled: false, hits: 0, misses: 0, ring: 0, over: false, won: false, message: 'Pull on the beat.' }
    }
    reset()

    const bell = (volume = 0.08, delay = 0) => [0, 4, 7].forEach((k, i) => sound.chime(note(k, 196), { volume: volume / (i + 1), duration: 2.4, delay }))

    function end(won) {
      s.over = true
      s.won = won
      if (won) bell(0.12)
      bell(0.05, won ? 3 : 2.2) // after you stop, the bell rings once more
      const score = Math.round(s.height * 20 + (won ? 300 + Math.max(0, TIME - s.t) * 3 : 0) + s.hits * 2)
      finish({ score: Math.min(1000, score), keepsake: { height: Math.round(s.height), won }, message: won ? 'You reached the bough, and rang the bell.' : `You climbed ${Math.round(s.height)} hand's lengths.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.ring = Math.max(0, s.ring - dt)
        if (s.t > TIME) return end(false)
        const off = s.t - s.beatAt
        if (input.pressed) {
          if (Math.abs(off) <= WINDOW && !s.pulled) {
            s.pulled = true
            s.height += 1
            s.hits += 1
            s.ring = 0.3
            sound.chime(note(Math.floor(s.height / 2), 196), { volume: 0.05, duration: 0.6 })
            if (s.height >= TOP) return end(true)
          } else if (Math.abs(off) > WINDOW) {
            s.height = Math.max(0, s.height - 1)
            s.misses += 1
            s.message = 'Off the beat.'
            sound.play('leaf', { volume: 0.2, rate: 0.6 })
          }
        }
        if (off > WINDOW) {
          if (!s.pulled && s.height > 0) {
            s.height = Math.max(0, s.height - 1) // missed it: you slide
            s.message = 'You slid.'
          }
          s.pulled = false
          s.beatAt += s.gap
          s.gap = Math.max(0.45, s.gap - 0.012)
          sound.chime(note(0, 98), { volume: 0.03, duration: 0.15 }) // the beat: a soft knock in the bell's hum
        }
        s.shown += (s.height - s.shown) * Math.min(1, dt * 8)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the bell, swaying when rung
        const sway = Math.sin(time * 6) * s.ring * 6
        px(g, 79, 14, '#3a3028', 2, 4)
        px(g, 74 + sway, 18, '#8a7a4a', 12, 8)
        px(g, 72 + sway, 26, '#9a8a5a', 16, 2)
        if (s.ring > 0 || s.won) glow(g, 80 + sway, 22, 16, [255, 230, 160], 0.4)
        // the beat, as a ring round the bell
        const off = s.t - s.beatAt
        const near = clamp(1 - Math.abs(off) / 0.4, 0, 1)
        if (near > 0) for (let a = 0; a < 6.28; a += 0.25) px(g, 80 + Math.cos(a) * (12 + (1 - near) * 10), 22 + Math.sin(a) * (8 + (1 - near) * 6), `rgba(255,230,160,${(near * 0.6).toFixed(2)})`)
        // the rope, and you on it
        px(g, 80, 28, '#9a8a6a', 1, H - 28)
        const y = H - 4 - (s.shown / TOP) * (H - 40)
        shadeFigure(g, 80, Math.round(y))
        px(g, 78, Math.round(y) - 11, '#ece6da', 1, 2)
        px(g, 81, Math.round(y) - 11, '#ece6da', 1, 2)
        // how high
        for (let k = 0; k < TOP; k += 1) px(g, 6, H - 6 - k * 5, k < s.height ? '#e8d8a0' : '#2a2a30', 3, 3)
        px(g, 4, 4, '#1a1a20', 40, 2)
        px(g, 4, 4, '#a8b4d0', Math.round(40 * (1 - s.t / TIME)), 2)
      },

      status: () => ({ score: Math.round(s.height * 20), over: s.over, message: s.over ? (s.won ? 'The bell rings out.' : '') : s.message }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: how high you climbed. */
  drawKeepsake(g, { height = 0, won = false }, w, h) {
    g.fillStyle = '#9a8a6a'
    g.fillRect(w / 2, 4, 1, h - 8)
    g.fillStyle = won ? '#c8b070' : '#8a7a4a'
    g.fillRect(w / 2 - 4, 2, 9, 5)
    g.fillStyle = '#3a2414'
    g.fillRect(w / 2 - 2, h - 6 - (height / TOP) * (h - 14), 5, 2)
  },
}
