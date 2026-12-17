/**
 * The Carillon (The Bell Oak). Eight bells hang along the old oak's boughs, low and broad to high and
 * small, a scale from C to C, and below them the wooden levers of a carillon's keyboard. Play them
 * however you like. But tonight's tune is written in the stars: across the sky are eight faint lines,
 * one for each bell's note, and a few brighter stars sit on them. Read them left to right and play
 * them, and the stars light one by one as you get them right; play the whole tune and every bell in
 * the oak peals out, and the tune goes in your journal. The same tune for everyone, each night.
 *
 * The haunting: sometimes, after the peal, tonight's tune comes once more, faint, from far off in the
 * woods, played by no one.
 */
import { journalFor } from './journal.js'
import { banded, clamp, glow, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const BELLS = 8
const SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12] // a major scale, do to do
export const rateOf = (k) => 2 ** (SEMITONES[k] / 12)
const LINE = (k) => 54 - k * 6 // each bell's line across the sky (0 the lowest)
const BELL_X = (k) => 20 + k * 17
const KEYS_Y = 98
// the keys you can play them with, besides tapping: 1 to 8, or Z X C V B N M , (a row, like a keyboard)
export const KEY_CODES = [
  ['Digit1', 'KeyZ'],
  ['Digit2', 'KeyX'],
  ['Digit3', 'KeyC'],
  ['Digit4', 'KeyV'],
  ['Digit5', 'KeyB'],
  ['Digit6', 'KeyN'],
  ['Digit7', 'KeyM'],
  ['Digit8', 'Comma'],
]
// each bell its own metal: bronze low, silver high (the lines in the sky are marked in the same)
const METAL = ['#a0643a', '#a8703e', '#b07e48', '#b88c56', '#b49a6c', '#a8a284', '#a4a8a0', '#b4bcc4']

/**
 * Tonight's tune (the same for everyone on a given night): five to seven notes, bells 0 to 7, moving
 * mostly by step with the odd leap, beginning on a bell of the chord and coming home at the end.
 */
export function tuneFor(day) {
  const r = seeded(day, 'carillon')
  const pick = (k) => Math.floor(r() * k)
  const length = 5 + pick(3)
  const tune = [[0, 2, 4][pick(3)]]
  while (tune.length < length - 1) {
    const last = tune[tune.length - 1]
    const step = r() < 0.75 ? [-1, 1, -2, 2][pick(4)] : [-3, 3, -4, 4][pick(4)]
    const next = clamp(last + step, 0, BELLS - 1)
    if (next === last && r() < 0.7) continue
    tune.push(next)
  }
  tune.push([0, 4, 7].reduce((best, k) => (Math.abs(k - tune[tune.length - 1]) < Math.abs(best - tune[tune.length - 1]) ? k : best), 0))
  return tune
}

/** Where tonight's stars sit: one for each note, left to right, on its bell's line. */
export function starsFor(day, tune) {
  const r = seeded(day, 'carillon-stars')
  const left = 30
  const span = 112
  return tune.map((k, i) => ({ k, x: Math.round(left + (span * (i + 0.5)) / tune.length + (r() - 0.5) * 6), y: LINE(k) }))
}

function backdrop(day) {
  const r = seeded(day, 'carillon-sky')
  const dust = Array.from({ length: 70 }, () => [Math.floor(r() * W), Math.floor(r() * 58)])
  return paint(W, H, (x, y) => {
    if (y > 88) return banded([[0, '#1a1610'], [1, '#100c08']], (y - 88) / 32, x, y) // the ground, and the keyboard's frame
    if (dust.some(([dx, dy]) => dx === x && dy === y)) return [70, 76, 104] // far, faint stars (never quite on a line)
    return banded([[0, '#060814'], [0.6, '#0e1222'], [1, '#141828']], y / 88, x, y, { spread: 0.08 })
  })
}

export const THE_BELL_ROPE = {
  id: 'bellrope',
  title: 'The Carillon',
  size: [W, H],
  controls: 'dirs',
  keys: KEY_CODES.flat(),
  help: 'Play the bells: 1–8 (or Z to ,), tap the levers, or ← → and Space · tonight’s tune is in the stars: each bright star sits on its bell’s line, left to right',
  fieldNote: 'A carillon’s bells hang still: only their clappers move, pulled by wires from a keyboard of wooden levers.',
  sounds: ['bell', 'night'],
  showScore: (n) => `${Math.floor(n / 100)} tune${Math.floor(n / 100) === 1 ? '' : 's'} found`,
  keepsakeLines: ({ tunes = [] } = {}) => tunes.slice(-4).map((t) => `${t.day}: ${t.notes.length} notes`),

  create({ sound, finish, day = 'today', storage = globalThis.localStorage, rng = Math.random }) {
    const back = backdrop(day)
    const tune = tuneFor(day)
    const stars = starsFor(day, tune)
    let s
    sound.loop('night', { volume: 0.15 })

    function reset() {
      s = {
        t: 0,
        cursor: 3,
        heard: [], // the notes you've played, latest last
        lit: 0, // how many of tonight's stars are lit (the tune's beginning, played so far)
        swing: Array(BELLS).fill(0), // each bell's swing, as it rings
        flash: Array(BELLS).fill(0), // each line's glimmer, as its bell rings
        pressed: Array(BELLS).fill(0),
        played: 0,
        pealed: false,
        pealT: 0,
        far: null, // the haunting, when it comes
        over: false,
        message: 'Play what you like. Tonight’s tune is written in the stars.',
      }
    }
    reset()

    function ring(k, { volume = 0.5, delay = 0 } = {}) {
      sound.play('bell', { rate: rateOf(k), volume, delay })
    }

    function play(k) {
      ring(k)
      s.swing[k] = 1
      s.flash[k] = 1
      s.pressed[k] = 0.18
      s.played += 1
      s.heard.push(k)
      if (s.heard.length > 16) s.heard.shift()
      // how much of tonight's tune do the last notes make, from its beginning?
      let lit = 0
      for (let n = Math.min(tune.length, s.heard.length); n > 0; n -= 1) {
        if (s.heard.slice(-n).every((v, i) => v === tune[i])) {
          lit = n
          break
        }
      }
      s.lit = lit
      if (lit === tune.length) peal()
    }

    /** The whole tune: every bell in the oak rings out (rounds, high to low, twice, and home). */
    function peal() {
      s.pealed = true
      s.pealT = 0
      for (let round = 0; round < 2; round += 1) {
        for (let i = 0; i < BELLS; i += 1) ring(BELLS - 1 - i, { volume: 0.42, delay: 0.5 + round * 2.7 + i * 0.32 })
      }
      for (const [k, rate] of [[0, 0.5], [0, 1], [4, 1], [7, 1]]) sound.play('bell', { rate: rate * rateOf(k), volume: 0.5, delay: 6.1 })
      // the haunting: sometimes, after, the tune once more, faint, from far off in the woods
      if (rng() < 0.6) {
        s.far = { at: 12 + rng() * 4 }
        tune.forEach((k, i) => sound.play('bell', { rate: rateOf(k) * 0.98, volume: 0.07, delay: s.far.at + i * 0.62, pan: -0.6 }))
      }
      s.message = 'The whole oak rings out.'
    }

    function done() {
      s.over = true
      const before = journalFor('bellrope', day, storage).best?.keepsake?.tunes ?? []
      const tunes = [...before.filter((t) => t.day !== day), { day, notes: tune }].slice(-40)
      s.message = 'Tonight’s tune, found. It’s in your journal.'
      finish({ score: 100 * tunes.length, keepsake: { tunes }, message: s.message })
    }

    return {
      update(dt, input) {
        s.t += dt
        for (let k = 0; k < BELLS; k += 1) {
          s.swing[k] = Math.max(0, s.swing[k] - dt * 0.7)
          s.flash[k] = Math.max(0, s.flash[k] - dt * 1.5)
          s.pressed[k] = Math.max(0, s.pressed[k] - dt)
        }
        if (s.over) return
        if (s.pealed) {
          s.pealT += dt
          // the bells swing with the peal as it goes round
          for (let round = 0; round < 2; round += 1) {
            for (let i = 0; i < BELLS; i += 1) {
              const at = 0.5 + round * 2.7 + i * 0.32
              if (s.pealT - dt < at && s.pealT >= at) s.swing[BELLS - 1 - i] = 1
            }
          }
          if (s.pealT - dt < 6.1 && s.pealT >= 6.1) s.swing.fill(1)
          if (s.pealT > 8.5) done()
          return
        }
        // the levers: number keys, the bottom row, a tap, or ← → and Space
        KEY_CODES.forEach((codes, k) => codes.some((c) => input.keys?.has(c)) && play(k))
        if (input.taps.has('left')) s.cursor = clamp(s.cursor - 1, 0, BELLS - 1)
        if (input.taps.has('right')) s.cursor = clamp(s.cursor + 1, 0, BELLS - 1)
        if (input.taps.has('button')) play(s.cursor)
        if (input.pressed && input.pointer && !input.taps.has('button')) {
          const { x, y } = input.pointer
          if (y > KEYS_Y - 30) {
            const k = clamp(Math.round((x - 20) / 17), 0, BELLS - 1)
            s.cursor = k
            play(k)
          }
        }
        if (s.played > 0 && s.t > 50 && s.lit === 0) s.message = 'Each bright star sits on one bell’s line: read them left to right.'
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the lines across the sky, one for each bell, marked at the edge in its metal
        for (let k = 0; k < BELLS; k += 1) {
          const y = LINE(k)
          const a = 0.07 + s.flash[k] * 0.3
          for (let x = 8; x < W - 4; x += 3) px(g, x, y, `rgba(200,210,240,${a.toFixed(2)})`)
          px(g, 3, y - 1, METAL[k], 3, 3)
        }
        // tonight's stars: lit, as the tune's beginning is played
        stars.forEach((st, i) => {
          const lit = i < s.lit || s.pealed
          const tw = 0.75 + 0.25 * Math.sin(time * 2.3 + i * 1.7)
          if (lit) glow(g, st.x, st.y, 6, [255, 236, 170], 0.7)
          px(g, st.x, st.y, lit ? '#fff4c8' : `rgba(230,236,255,${tw.toFixed(2)})`)
          px(g, st.x - 1, st.y, lit ? '#fff0b0' : 'rgba(200,210,240,0.55)')
          px(g, st.x + 1, st.y, lit ? '#fff0b0' : 'rgba(200,210,240,0.55)')
          px(g, st.x, st.y - 1, lit ? '#fff0b0' : 'rgba(200,210,240,0.55)')
          px(g, st.x, st.y + 1, lit ? '#fff0b0' : 'rgba(200,210,240,0.55)')
        })
        if (s.pealed) {
          // the tune, joined up: a constellation
          for (let i = 1; i < stars.length; i += 1) {
            const a = stars[i - 1]
            const b = stars[i]
            for (let u = 0.15; u < 0.86; u += 0.1) px(g, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 'rgba(255,236,170,0.5)')
          }
        }
        // the oak's bough, and the bells hanging from it
        px(g, 0, 60, '#1e1610', W, 3)
        px(g, 0, 59, '#2a2016', W, 1)
        for (let k = 0; k < BELLS; k += 1) {
          const x = BELL_X(k)
          const size = 7 - k * 0.5 // low bells are bigger
          const sw = Math.sin(s.t * 9 + k) * s.swing[k] * 2
          px(g, x, 63, '#3a2c1e', 1, 3)
          const top = 66
          const tall = Math.round(size + 3)
          for (let row = 0; row < tall; row += 1) {
            // a bell's profile: a small crown, shoulders, sides widening, then the flared lip
            const u = row / (tall - 1)
            const half = row === 0 ? 1 : Math.round(1.6 + size * 0.42 * Math.sqrt(u) + (u > 0.85 ? (u - 0.85) * size * 2.2 : 0))
            const off = Math.round(sw * u)
            px(g, x - half + off, top + row, row === tall - 1 ? '#3a2c1e' : METAL[k], half * 2 + 1, 1)
            if (row > 1 && row < tall - 2) px(g, x - half + 1 + off, top + row, 'rgba(255,240,210,0.35)') // its shine
          }
          if (s.flash[k] > 0) glow(g, x, top + size / 2, 7, [255, 220, 160], s.flash[k] * 0.5)
          // its lever, below
          const down = s.pressed[k] > 0 ? 2 : 0
          px(g, x - 5, KEYS_Y + down, k === s.cursor ? '#9a7a52' : '#6e5638', 10, 16 - down)
          px(g, x - 5, KEYS_Y + down, '#a88a60', 10, 1)
          px(g, x - 1, KEYS_Y + 11, '#3a2c1e', 2, 2)
          px(g, x, KEYS_Y - 10, '#3a2c1e', 1, 10) // the wire up to the bell
        }
      },

      status: () => ({
        score: 0,
        over: s.over,
        message: s.over ? s.message : s.lit > 0 && !s.pealed ? `${s.lit} of ${tune.length} stars lit` : s.message,
      }),
      restart: reset,
      get debug() {
        return { ...s, tune, stars }
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the tunes you've found, written as stars on little staves. */
  drawKeepsake(g, { tunes = [], height = null }, w, h) {
    if (!tunes.length) {
      // (an older page: how high up the rope)
      g.fillStyle = '#3a2414'
      g.font = '8px Georgia, serif'
      if (height != null) g.fillText(`up the rope: ${height}`, 4, 12)
      return
    }
    g.fillStyle = '#0e1222'
    g.fillRect(0, 0, w, h)
    tunes.slice(-3).forEach((t, row) => {
      const y0 = 4 + row * 15
      g.fillStyle = 'rgba(200,210,240,0.18)'
      for (let k = 0; k < BELLS; k += 2) g.fillRect(4, y0 + 12 - k * 1.5, w - 8, 1)
      g.fillStyle = '#fff0b0'
      t.notes.forEach((k, i) => g.fillRect(6 + Math.round(((w - 12) * (i + 0.5)) / t.notes.length), Math.round(y0 + 12 - k * 1.5), 2, 2))
    })
  },
}
