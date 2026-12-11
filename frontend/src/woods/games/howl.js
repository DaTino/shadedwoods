/**
 * Call and Answer (Howling Ridge, at night). A howl comes from the next ridge: it rises, falls and
 * holds. Howl it back: hold the button to howl, and move up and down to follow its shape. The closer
 * you match it, the more ridges answer. Five howls, longer and more winding each time.
 *
 * Together: shades who start in the same minute hear the same howls.
 * The haunting: after your truest howl, an answer comes from out over the lake, where there's no
 * ridge at all.
 */
import { banded, clamp, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const HOWLS = 5
const GX = 22
const GW = 116
const GY = 22
const GH = 50
const freq = (y) => 180 + y * 300

/** A howl's shape: pitch (0 low … 1 high) through its length. */
export function howlShape(rand, round) {
  const length = Math.min(4.2, 1.6 + round * 0.6)
  const n = 3 + Math.min(4, round)
  const points = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? 0.3 + rand() * 0.2 : 0.15 + rand() * 0.75))
  const at = (t) => {
    const u = clamp(t / length, 0, 1) * n
    const i = Math.min(n - 1, Math.floor(u))
    const f = (1 - Math.cos((u - i) * Math.PI)) / 2
    return points[i] + (points[i + 1] - points[i]) * f
  }
  return { length, at }
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const near = 96 + Math.sin(x * 0.04) * 6
    const far = 84 + Math.sin(x * 0.07 + 2) * 5 - (x > 110 ? (x - 110) * 0.2 : 0)
    if (y > near) return [10, 10, 12]
    if (y > far && x > 40) return [20, 22, 28]
    if (y > 90 && x <= 40) return banded([[0, '#101828'], [1, '#0a0e18']], (y - 90) / 30, x, y) // the lake, off to the west
    return banded([[0, '#05070e'], [1, '#141a2c']], y / 100, x, y)
  })
}

export const CALL_AND_ANSWER = {
  id: 'howl',
  title: 'Call and Answer',
  size: [W, H],
  controls: 'dirs',
  help: 'Listen · then hold Space to howl, ↑ ↓ to follow its shape (or hold the pointer and move it)',
  fieldNote: 'A wolf’s howl can carry for miles on a still night.',
  sounds: ['night'],

  create({ sound, finish, day = 'today', place = 'clearing_22', now = () => Date.now(), rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.3 })

    function reset() {
      const minute = Math.floor(now() / 60000)
      s = { rand: seeded(day, place, 'howl', minute), round: 0, phase: 'wait', t: -1, shape: null, mine: [], y: 0.4, howling: false, sungAt: -1, scores: [], answers: 0, best: null, lake: null, lakeDone: false, over: false, message: 'Listen…' }
      nextHowl()
    }

    function nextHowl() {
      s.shape = howlShape(s.rand, s.round)
      s.phase = 'listen'
      s.t = -1
      s.mine = []
      s.message = 'Listen…'
      const f = Array.from({ length: 12 }, (_, i) => freq(s.shape.at((i / 11) * s.shape.length)))
      sound.glide?.(f, { duration: s.shape.length, volume: 0.07, delay: 1 })
    }
    reset()

    function judge() {
      const { length, at } = s.shape
      let err = 0
      for (let k = 0; k < 30; k += 1) {
        const t = (k / 29) * length
        const mine = s.mine.reduce((best, m) => (Math.abs(m.t - t) < Math.abs((best?.t ?? Infinity) - t) ? m : best), null)
        err += mine && Math.abs(mine.t - t) < 0.15 ? Math.abs(mine.y - at(t)) : 0.5
      }
      const match = clamp(1 - (err / 30) * 2.5, 0, 1)
      const points = Math.round(match * 100)
      s.scores.push(points)
      s.answers = Math.round(match * 5)
      s.message = match > 0.85 ? 'True. The ridges answer.' : match > 0.5 ? 'Close.' : 'The ridges stay quiet.'
      for (let k = 0; k < s.answers; k += 1) sound.glide?.([freq(0.3 + k * 0.08), freq(0.7 + k * 0.05), freq(0.5)], { duration: 1.2, volume: 0.03, delay: 0.2 + k * 0.25 })
      const truest = !s.best || points > s.best.points
      if (truest) s.best = { points, curve: s.mine.map((m) => Math.round(m.y * 100) / 100).filter((_, i) => i % 3 === 0).slice(0, 40) }
      if (truest && match > 0.8 && !s.lakeDone && rng() < 0.6) {
        s.lake = { t: 0 }
        s.lakeDone = true
        sound.glide?.([freq(0.4), freq(0.75), freq(0.6)], { duration: 1.6, volume: 0.025, delay: 1.4 })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (s.lake) s.lake.t += dt
        if (s.phase === 'listen') {
          if (s.t > s.shape.length + 0.5) {
            s.phase = 'howl'
            s.t = 0
            s.message = 'Now you: hold to howl'
          }
          return
        }
        if (s.phase === 'howl') {
          if (input.pointer?.active && input.held) s.y = clamp(1 - (input.pointer.y - GY) / GH, 0, 1)
          s.y = clamp(s.y + ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * 0.9 * dt, 0, 1)
          if (input.held) {
            if (!s.howling) {
              s.howling = true
              if (!s.mine.length) s.t = 0 // your howl starts when you do
            }
            s.mine.push({ t: s.t, y: s.y })
            if (s.t - s.sungAt > 0.16) {
              const prev = s.mine[Math.max(0, s.mine.length - 6)].y
              sound.glide?.([freq(prev), freq(s.y)], { duration: 0.22, volume: 0.035 })
              s.sungAt = s.t
            }
          } else if (s.howling) s.howling = false
          const done = (s.mine.length && !input.held && s.t > 0.3) || s.t > s.shape.length + 1.2
          if (done) {
            judge()
            s.phase = 'answer'
            s.t = 0
          }
          return
        }
        if (s.phase === 'answer' && s.t > 2) {
          s.round += 1
          if (s.round >= HOWLS) {
            s.over = true
            const total = s.scores.reduce((a, b) => a + b, 0)
            finish({ score: total, keepsake: { curve: s.best?.curve ?? [] }, message: `Five howls. ${s.scores.filter((p) => p > 85).length} true ones.` })
            return
          }
          nextHowl()
        }
      },

      draw(g) {
        g.drawImage(back, 0, 0)
        for (let k = 0; k < 24; k += 1) px(g, (k * 41) % W, (k * 23) % 70, '#c0c8e0')
        // the ridges that answer: shapes on the far ridge, heads up
        for (let k = 0; k < 5; k += 1) {
          const x = 52 + k * 20
          const y = 84 + Math.round(Math.sin(x * 0.07 + 2) * 5) - (x > 110 ? Math.round((x - 110) * 0.2) : 0)
          const up = s.phase === 'answer' && k < s.answers
          px(g, x, y - 3, up ? '#5a6070' : '#20232c', 4, 3)
          px(g, x + 3, y - (up ? 6 : 4), up ? '#5a6070' : '#20232c', 2, up ? 3 : 2)
        }
        // the graph of the howl: theirs, as it comes, and yours
        const { length, at } = s.shape
        const shown = s.phase === 'listen' ? clamp(s.t / length, 0, 1) : 1
        for (let k = 0; k <= GW * shown; k += 1) {
          const t = (k / GW) * length
          px(g, GX + k, GY + Math.round((1 - at(t)) * GH), s.phase === 'listen' ? '#a8b8e0' : 'rgba(168,184,224,0.4)')
        }
        for (const m of s.mine) px(g, GX + Math.round((m.t / length) * GW), GY + Math.round((1 - m.y) * GH), '#f0e0b0')
        if (s.phase === 'howl') {
          const x = GX + Math.round(clamp(s.t / length, 0, 1.1) * GW)
          px(g, Math.min(W - 2, x), GY + Math.round((1 - s.y) * GH) - 1, s.howling ? '#fff0c0' : '#8a8070', 2, 3)
        }
        // the haunting: an answer from out over the lake
        if (s.lake && s.lake.t > 1.4 && s.lake.t < 3.4) {
          g.globalAlpha = Math.sin(((s.lake.t - 1.4) / 2) * Math.PI) * 0.5
          px(g, 14, 92, '#a8b0c8', 4, 2)
          px(g, 17, 89, '#a8b0c8', 2, 3)
          g.globalAlpha = 1
        }
        for (let k = 0; k < HOWLS; k += 1) px(g, 4 + k * 5, 4, k < s.round ? '#f0e0b0' : '#2a2c34', 3, 3)
      },

      status: () => ({ score: s.scores.reduce((a, b) => a + b, 0), over: s.over, message: s.message }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your truest howl, drawn as a line. */
  drawKeepsake(g, { curve = [] }, w, h) {
    g.fillStyle = '#c8b890'
    curve.forEach((y, i) => g.fillRect(4 + (i / Math.max(1, curve.length - 1)) * (w - 8), 4 + (1 - y) * (h - 8), 2, 1))
  },
}
