/**
 * Under the Log (The Fallen Oak). Roll the log, and everything under it scatters: beetles, a
 * centipede, a red eft, slugs, a salamander. Catch each before it gets away into the leaves, gently:
 * a tap is a cupped hand; a hold is a grab, and it scares the rest. Then roll the log back. Each
 * time, more come out, faster. Five get away and the round is over.
 *
 * The haunting: under the log is a small carved figure. When you roll it again, it's gone.
 */
import { banded, clamp, note, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
const LOG = { x: 40, y: 52, w: 80, h: 14 }
const ESCAPES = 5
export const CREATURES = {
  beetle: { speed: 34, points: 10, color: '#2a2a34', w: 2, h: 2 },
  centipede: { speed: 30, points: 15, color: '#8a4a2a', w: 6, h: 1 },
  eft: { speed: 14, points: 20, color: '#e0582a', w: 5, h: 2 },
  slug: { speed: 6, points: 5, color: '#8a7a5a', w: 4, h: 2 },
  salamander: { speed: 20, points: 25, color: '#2a2a3a', w: 6, h: 2, spots: '#e8c840' },
}
const KINDS = Object.keys(CREATURES)

function backdrop() {
  return paint(W, H, (x, y) => {
    const leaf = (x * 11 + y * 7) % 17 < 4
    return banded([[0, '#3a2a18'], [1, '#22180e']], ((x * 3 + y * 5) % 19) / 19, x, y, { spread: 0.1 }).map((v, i) => (leaf ? v + [26, 14, 0][i] : v))
  })
}

export const UNDER_THE_LOG = {
  id: 'underlog',
  title: 'Under the Log',
  size: [W, H],
  controls: 'dirs',
  help: 'Space to roll the log · tap a creature (or move with the arrows, tap Space) to catch it gently · don’t hold: a grab scares the rest',
  fieldNote: 'A rotting log can be home to hundreds of kinds of living things.',
  sounds: ['leaf', 'knock'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s

    function reset() {
      s = { round: 0, rolled: false, roll: 0, critters: [], hand: { x: 80, y: 90 }, holdT: 0, scared: false, caught: 0, escaped: 0, score: 0, kinds: new Set(), figure: null, figureRound: rng() < 0.45 ? 2 + Math.floor(rng() * 2) : -1, over: false, message: 'Space (or tap the log) to roll it over.' }
    }
    reset()

    function roll() {
      s.rolled = true
      s.roll = 0.5
      s.round += 1
      s.scared = false
      sound.play('knock', { volume: 0.4, rate: 0.6 })
      const n = 2 + s.round
      const fast = 1 + s.round * 0.08
      s.critters = Array.from({ length: n }, () => {
        const kind = KINDS[Math.floor(rng() * KINDS.length)]
        const a = rng() * TAU
        return { kind, x: LOG.x + 8 + rng() * (LOG.w - 16), y: LOG.y + LOG.h / 2 + (rng() - 0.5) * 6, a, speed: CREATURES[kind].speed * fast * (0.8 + rng() * 0.4), wiggle: rng() * 6, gone: false }
      })
      s.figure = s.round === s.figureRound ? { x: LOG.x + LOG.w / 2, y: LOG.y + 6 } : null
      s.message = ''
    }

    function catchAt(x, y) {
      let best = null
      for (const c of s.critters) {
        if (c.gone) continue
        const d = Math.hypot(c.x - x, c.y - y)
        if (d < 7 && (!best || d < best.d)) best = { c, d }
      }
      if (!best) return
      const c = best.c
      c.gone = true
      s.caught += 1
      s.kinds.add(c.kind)
      s.score += CREATURES[c.kind].points
      sound.chime(note(KINDS.indexOf(c.kind) + 2), { volume: 0.05, duration: 0.4 })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.roll = Math.max(0, s.roll - dt)
        const hand = s.hand
        hand.x = clamp(hand.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 110 * dt, 0, W)
        hand.y = clamp(hand.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 110 * dt, 0, H)
        if (input.pointer) {
          hand.x = input.pointer.x
          hand.y = input.pointer.y
        }
        if (!s.rolled) {
          if (input.pressed) roll()
          return
        }
        // a tap is a cupped hand; a hold is a grab, and scares the rest
        if (input.pressed) catchAt(hand.x, hand.y)
        s.holdT = input.held ? s.holdT + dt : 0
        if (s.holdT > 0.35 && !s.scared) {
          s.scared = true
          s.message = 'Too rough: the rest bolt.'
        }
        for (const c of s.critters) {
          if (c.gone) continue
          c.wiggle += dt * 6
          const v = c.speed * (s.scared ? 1.8 : 1)
          c.a += Math.sin(c.wiggle) * dt * 1.5
          c.x += Math.cos(c.a) * v * dt
          c.y += Math.sin(c.a) * v * dt
          if (c.x < -4 || c.x > W + 4 || c.y < -4 || c.y > H + 4) {
            c.gone = true
            s.escaped += 1
            sound.play('leaf', { volume: 0.12, rate: 1.6 })
          }
        }
        if (s.escaped >= ESCAPES) {
          s.over = true
          finish({ score: s.score, keepsake: { kinds: [...s.kinds] }, message: `${s.caught} caught and let go again; ${s.escaped} slipped into the leaves.` })
          return
        }
        if (s.critters.every((c) => c.gone)) {
          // roll it back, and wait to roll it again
          s.rolled = false
          s.figure = null
          s.message = 'Roll it back, and over again.'
          sound.play('knock', { volume: 0.3, rate: 0.7 })
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the log, and the damp patch where it lay
        const off = s.rolled ? -14 : 0
        if (s.rolled) px(g, LOG.x, LOG.y, '#1a120a', LOG.w, LOG.h)
        if (s.figure) {
          // the haunting: a small carved figure
          px(g, s.figure.x - 1, s.figure.y - 4, '#c8b088', 3, 6)
          px(g, s.figure.x - 1, s.figure.y - 6, '#d8c098', 2, 2)
        }
        px(g, LOG.x, LOG.y + off, '#5a3e24', LOG.w, LOG.h)
        px(g, LOG.x, LOG.y + off, '#7a5634', LOG.w, 2)
        for (let k = 0; k < 9; k += 1) px(g, LOG.x + 4 + k * 9, LOG.y + off + 5 + (k % 3), '#4a6a34', 4, 2) // moss
        px(g, LOG.x - 3, LOG.y + off + 2, '#8a6a44', 3, LOG.h - 4)
        for (const c of s.critters) {
          if (c.gone) continue
          const k = CREATURES[c.kind]
          const horiz = Math.abs(Math.cos(c.a)) > Math.abs(Math.sin(c.a))
          px(g, c.x - k.w / 2, c.y - k.h / 2, k.color, horiz ? k.w : k.h, horiz ? k.h : k.w)
          if (k.spots && Math.floor(time * 4) % 2) px(g, c.x, c.y, k.spots)
        }
        // your hand
        const h = s.hand
        const grab = s.holdT > 0.35
        px(g, h.x - 3, h.y - 1, grab ? '#e8a090' : '#ece6da', 6, grab ? 4 : 2)
        if (!grab) {
          px(g, h.x - 4, h.y - 3, '#ece6da', 1, 3)
          px(g, h.x + 3, h.y - 3, '#ece6da', 1, 3)
        }
        for (let k = 0; k < ESCAPES; k += 1) px(g, 4 + k * 5, 4, k < s.escaped ? '#3a2a1a' : '#8a7a5a', 3, 3)
      },

      status: () => ({ score: s.score, over: s.over, message: s.message || `${s.caught} caught · roll ${s.round}` }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: a field-guide page of everything you've found. */
  drawKeepsake(g, { kinds = [] }) {
    KINDS.forEach((kind, i) => {
      const k = CREATURES[kind]
      const x = 6 + (i % 3) * 22
      const y = 10 + Math.floor(i / 3) * 18
      g.fillStyle = kinds.includes(kind) ? k.color : 'rgba(58,36,20,0.2)'
      g.fillRect(x, y, k.w * 2, k.h * 2)
    })
  },
}
