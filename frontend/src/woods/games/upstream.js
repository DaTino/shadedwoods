/**
 * Upstream (Hemlock Falls). You're a brook trout at the foot of the falls. Leap up the cascade,
 * ledge by ledge: hold to gather strength, let go to leap. Too weak and you fall back a ledge; too
 * strong and you overshoot into the rocks. The water pours faster the higher you go, and the ledges
 * shift as the flow changes. Three knocks and the falls carry you back down.
 *
 * The haunting: a pale trout leaps beside you, always one ledge ahead.
 */
import { banded, clamp, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const LEDGES = 12
const STRENGTH = 3
const ledgeY = (k) => 108 - k * 8.6
const ledgeX = (k) => 54 + ((k * 37) % 5) * 12

function backdrop() {
  return paint(W, H, (x, y) => {
    // the hemlocks either side, the falls between
    const left = 36 + Math.sin(y * 0.09) * 4
    const right = 124 + Math.sin(y * 0.07 + 1) * 4
    if (x < left || x > right) return banded([[0, '#0a1410'], [1, '#14221a']], ((x * 3 + y) % 13) / 13, x, y, { spread: 0.1 })
    return banded([[0, '#24384a'], [1, '#3a5a6e']], ((y * 2 + x) % 9) / 9, x, y, { spread: 0.15 })
  })
}

export const UPSTREAM = {
  id: 'upstream',
  title: 'Upstream',
  size: [W, H],
  help: 'Hold Space to gather strength, let go to leap to the next ledge · the gauge shows how much it needs',
  fieldNote: 'Brook trout need cold water, and the hemlocks’ deep shade keeps a stream cool.',
  sounds: ['splash', 'lapping', 'strike'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('lapping', { volume: 0.35 })

    function reset() {
      const r = seeded(day, 'upstream')
      s = {
        t: 0,
        k: 0,
        need: Array.from({ length: LEDGES }, () => 0.3 + r() * 0.5),
        phase: Array.from({ length: LEDGES }, () => r() * 6),
        power: 0,
        holding: false,
        leap: null,
        strength: STRENGTH,
        over: false,
        won: false,
        message: '',
        ghost: rng() < 0.5,
        ghostLeap: 0,
      }
    }
    reset()

    const margin = () => Math.max(0.055, 0.13 - s.k * 0.006)
    const needNow = (k = s.k) => clamp(s.need[k] + Math.sin(s.t * (0.5 + k * 0.06) + s.phase[k]) * (0.04 + k * 0.006), 0.2, 0.95)

    function end(won) {
      s.over = true
      s.won = won
      const score = s.k * 100 + (won ? 500 + s.strength * 150 : 0)
      finish({ score, keepsake: { height: s.k, of: LEDGES }, message: won ? 'Into the still pool above the falls.' : `The falls carried you back down from ledge ${s.k}.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.ghostLeap = Math.max(0, s.ghostLeap - dt)
        if (s.leap) {
          s.leap.t += dt
          if (s.leap.t >= s.leap.dur) {
            const { result } = s.leap
            s.leap = null
            if (result === 'land') {
              s.k += 1
              sound.play('splash', { volume: 0.3, rate: 1.5 })
              sound.chime(note(s.k + 2), { volume: 0.05, duration: 0.4 })
              if (s.k >= LEDGES) return end(true)
            } else {
              s.strength -= 1
              if (result === 'short') s.k = Math.max(0, s.k - 1)
              s.message = result === 'short' ? 'Too weak: back down a ledge.' : 'Too strong: into the rocks.'
              sound.play(result === 'short' ? 'splash' : 'strike', { volume: 0.4 })
              if (s.strength <= 0) return end(false)
            }
          }
          return
        }
        if (input.held) {
          s.holding = true
          s.power = Math.min(1, s.power + dt * 0.85)
        } else if (s.holding) {
          s.holding = false
          const d = s.power - needNow()
          const result = Math.abs(d) <= margin() ? 'land' : d < 0 ? 'short' : 'over'
          s.leap = { t: 0, dur: 0.55, result, power: s.power }
          s.power = 0
          s.message = ''
          if (s.ghost) s.ghostLeap = 0.55
          sound.play('splash', { volume: 0.2, rate: 1.9 })
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the water pouring down, faster higher up
        for (let k = 0; k < 40; k += 1) {
          const x = 40 + ((k * 31) % 84)
          const speed = 30 + (k % 5) * 8
          const y = (time * speed + k * 17) % H
          px(g, x, y, 'rgba(220,235,245,0.4)', 1, 3)
        }
        for (let k = 0; k <= LEDGES; k += 1) {
          const y = Math.round(ledgeY(k))
          px(g, ledgeX(k) - 10, y, '#2a2a2e', 22, 2)
          px(g, ledgeX(k) - 10, y - 1, 'rgba(230,240,250,0.5)', 22, 1)
        }
        px(g, 40, Math.round(ledgeY(LEDGES)) - 6, '#1a3040', 84, 5) // the still pool above
        const fish = (k, alpha, up = 0) => {
          const x = ledgeX(k)
          const y = ledgeY(k) - 3 - up
          g.globalAlpha = alpha
          px(g, x - 3, y, '#5a6a4a', 6, 2)
          px(g, x - 3, y + 1, '#c8603a', 6, 1)
          px(g, x - 5, y - 1, '#5a6a4a', 2, 1)
          px(g, x - 5, y + 2, '#5a6a4a', 2, 1)
          px(g, x + 2, y, '#e8e0c0')
          g.globalAlpha = 1
        }
        if (s.leap) {
          const u = s.leap.t / s.leap.dur
          const to = s.leap.result === 'land' ? s.k + 1 : s.leap.result === 'over' ? s.k + 1.6 : s.k + 0.5
          const k = s.k + (to - s.k) * u
          const y = ledgeY(k) - Math.sin(u * Math.PI) * 10 - 3
          const x = ledgeX(s.k) + (ledgeX(Math.min(LEDGES, s.k + 1)) - ledgeX(s.k)) * u
          px(g, x - 3, y, '#5a6a4a', 6, 2)
          px(g, x - 3, y + 1, '#c8603a', 6, 1)
        } else fish(s.k, 1)
        // the haunting: a pale trout, one ledge ahead
        if (s.ghost && s.k + 1 <= LEDGES && !s.over) fish(s.k + 1, 0.35, s.ghostLeap > 0 ? Math.sin((1 - s.ghostLeap / 0.55) * Math.PI) * 8 : 0)
        // the gauge: how much this leap needs, and how much you've gathered
        const gx = 140
        px(g, gx, 20, '#1a1410', 6, 80)
        const need = needNow()
        const wv = margin()
        px(g, gx, 20 + Math.round((1 - need - wv) * 80), 'rgba(140,200,140,0.6)', 6, Math.max(1, Math.round(wv * 160)))
        px(g, gx + 1, 20 + Math.round((1 - s.power) * 80), '#e8d8b0', 4, Math.round(s.power * 80))
        for (let k = 0; k < STRENGTH; k += 1) px(g, 4 + k * 5, 4, k < s.strength ? '#c8603a' : '#3a2a22', 3, 3)
        glow(g, 80, ledgeY(LEDGES) - 4, 20, [200, 220, 255], s.won ? 0.4 : 0.08)
      },

      status: () => ({ score: s.k * 100, over: s.over, message: s.message || `Ledge ${s.k} of ${LEDGES}` }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: the highest you climbed, marked on a sketch of the falls. */
  drawKeepsake(g, { height = 0, of = LEDGES }, w, h) {
    g.fillStyle = '#3a5a6e'
    g.fillRect(w / 2 - 8, 3, 16, h - 6)
    g.fillStyle = '#2a2a2e'
    for (let k = 0; k <= of; k += 1) g.fillRect(w / 2 - 10, h - 4 - (k / of) * (h - 8), 20, 1)
    g.fillStyle = '#c8603a'
    g.fillRect(w / 2 - 3, h - 6 - (height / of) * (h - 8), 6, 2)
  },
}
