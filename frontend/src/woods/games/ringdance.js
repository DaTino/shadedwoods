/**
 * The Ring Dance (The Mushroom Ring, at night). Step into the ring and the caps glow in time to a
 * tune only the ring can hear. Press the direction of each cap as it flares, on the beat: then you
 * hear its note. Chains build a glow around you, and the tempo rises. Today's tune comes from the
 * day's seed.
 *
 * The haunting: miss too many and the ring won't let you go. You're spun round and round, the caps
 * blur into one glow, and you're set down at the ring's edge, dizzy. For a moment, the caps go on
 * dancing without you.
 */
import { banded, clamp, disc, glow, note, paint, px, seeded, TAU } from './kit.js'

const S = 120
const C = 60
const R = 38
const CAPS = [
  { dir: 'up', x: C, y: C - R },
  { dir: 'right', x: C + R, y: C },
  { dir: 'down', x: C, y: C + R },
  { dir: 'left', x: C - R, y: C },
]
const GOOD = 0.14
const PERFECT = 0.06
const SPIRIT = 5

function backdrop() {
  return paint(S, S, (x, y) => {
    const d = Math.hypot(x - C, y - C)
    const ring = Math.abs(d - R) < 7
    return banded([[0, ring ? '#24301c' : '#1a2414'], [0.7, '#0e140c'], [1, '#060806']], d / 80, x, y, { spread: 0.3 })
  })
}

export const RING_DANCE = {
  id: 'ringdance',
  title: 'The Ring Dance',
  size: [S, S],
  controls: 'dirs',
  help: 'Press the arrow (or tap the cap) as each cap flares, on the beat · keep the chain going',
  fieldNote: 'Fairy rings grow outward from a single start, and some are centuries old.',
  sounds: ['night'],

  create({ sound, finish, day = 'today' }) {
    const back = backdrop()
    const decor = Array.from({ length: 12 }, (_, i) => ({ a: (i / 12) * TAU + TAU / 24, r: R + (i % 2 ? 4 : -3) }))
    let s
    sound.loop('night', { volume: 0.25 })

    function reset() {
      const rand = seeded(day, 'ringdance')
      // today's tune: a walk round the pentatonic scale, and which cap flares on each step
      const tune = Array.from({ length: 64 }, () => ({ rest: rand() < 0.22, cap: Math.floor(rand() * 4), step: Math.floor(rand() * 8) }))
      s = {
        t: 0,
        beat: 0,
        nextBeat: 1.6,
        bpm: 84,
        tune,
        flares: [],
        score: 0,
        chain: 0,
        hits: 0,
        spirit: SPIRIT,
        dance: [],
        best: [],
        judge: null,
        phase: 'ready', // ready | dance | spun | dizzy | over
        phaseT: 0,
        over: false,
        message: '',
      }
    }
    reset()

    const interval = () => 60 / s.bpm

    function schedule() {
      const step = s.tune[s.beat % s.tune.length]
      s.beat += 1
      sound.chime(98, { volume: 0.025, duration: 0.12, delay: Math.max(0, s.nextBeat - s.t) }) // the ring's pulse, on the beat
      if (!step.rest) s.flares.push({ cap: step.cap, at: s.nextBeat, note: step.step + Math.floor(s.beat / 16) % 3, judged: false })
    }

    function press(dir) {
      const cap = CAPS.findIndex((c) => c.dir === dir)
      let best = null
      for (const f of s.flares) {
        if (f.judged || f.cap !== cap) continue
        const off = Math.abs(s.t - f.at)
        if (off <= GOOD && (!best || off < best.off)) best = { f, off }
      }
      if (!best) {
        s.chain = 0
        s.dance = []
        s.spirit = Math.max(0, s.spirit - 0.5)
        s.judge = { text: 'stray', t: 0, cap }
        return
      }
      const { f, off } = best
      f.judged = 'hit'
      const perfect = off <= PERFECT
      s.chain += 1
      s.hits += 1
      s.dance.push(cap)
      if (s.dance.length > s.best.length) s.best = s.dance.slice(0, 32)
      s.score += (perfect ? 15 : 10) * (1 + Math.floor(s.chain / 8))
      s.spirit = Math.min(SPIRIT, s.spirit + (perfect ? 0.25 : 0.1))
      if (s.hits % 8 === 0) s.bpm = Math.min(150, s.bpm + 4)
      s.judge = { text: perfect ? 'perfect' : 'good', t: 0, cap }
      sound.chime(note(f.note, 392), { volume: 0.08, duration: 0.5 })
    }

    function lose() {
      s.phase = 'spun'
      s.phaseT = 0
      s.message = s.best.length > 4 ? `The ring let you go after a chain of ${s.best.length}.` : 'The ring spun you out.'
      sound.chime(note(0, 130.8), { volume: 0.08, duration: 2.4 })
    }

    return {
      update(dt, input) {
        if (s.over) return
        const tap = input.pressed && input.pointer
        let dir = ['up', 'right', 'down', 'left'].find((d) => input.taps.has(d))
        if (!dir && tap) {
          const dx = tap.x - C
          const dy = tap.y - C
          dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
        }
        if (s.phase === 'ready') {
          if (dir) s.phase = 'dance'
          return
        }
        s.t += dt
        s.phaseT += dt
        if (s.phase === 'spun' && s.phaseT > 2.4) {
          s.phase = 'dizzy'
          s.phaseT = 0
        }
        if (s.phase === 'dizzy' && s.phaseT > 2.2) {
          s.over = true
          s.phase = 'over'
          finish({ score: s.score, keepsake: { dance: s.best }, message: s.message })
          return
        }
        while (s.t >= s.nextBeat - interval()) {
          schedule()
          s.nextBeat += interval()
        }
        if (s.phase === 'dance' && dir) press(dir)
        for (const f of s.flares) {
          if (!f.judged && s.t > f.at + GOOD) {
            f.judged = 'miss'
            if (s.phase === 'dance') {
              s.chain = 0
              s.dance = []
              s.spirit -= 1
              s.judge = { text: 'miss', t: 0, cap: f.cap }
              if (s.spirit <= 0) lose()
            }
          }
        }
        s.flares = s.flares.filter((f) => s.t < f.at + 0.6)
        if (s.judge) s.judge.t += dt
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const spin = s.phase === 'spun' ? s.phaseT ** 2 * 6 : 0
        const blur = s.phase === 'spun' ? clamp(s.phaseT / 1.2, 0, 1) : 0
        // your glow, growing with the chain
        const you = s.phase === 'dizzy' || s.phase === 'over' ? { x: C - 30, y: C + 44 } : { x: C, y: C }
        if (s.chain > 0 && s.phase === 'dance') glow(g, C, C, 8 + Math.min(24, s.chain), [200, 255, 210], 0.3 + Math.min(0.6, s.chain / 30))
        if (blur > 0) {
          for (let a = 0; a < TAU; a += 0.06) glow(g, C + Math.cos(a) * R, C + Math.sin(a) * R, 4, [210, 255, 220], 0.3 * blur)
        }
        for (const d of decor) {
          const a = d.a + spin
          const x = C + Math.cos(a) * d.r
          const y = C + Math.sin(a) * d.r
          px(g, x - 1, y - 1, '#c8c0a8', 3, 1)
          px(g, x, y, '#8a8470')
        }
        CAPS.forEach((cap, i) => {
          const a = Math.atan2(cap.y - C, cap.x - C) + spin
          const x = C + Math.cos(a) * R
          const y = C + Math.sin(a) * R
          let lit = 0
          for (const f of s.flares) {
            if (f.cap !== i || f.judged === 'miss') continue
            const until = f.at - s.t
            if (f.judged === 'hit') lit = Math.max(lit, clamp(1 - (s.t - f.at) / 0.3, 0, 1) * 1.2)
            else if (until > -GOOD && until < interval()) lit = Math.max(lit, 1 - clamp(until / interval(), 0, 1))
          }
          if (lit > 0) glow(g, x, y, 5 + lit * 7, [190, 255, 200], lit)
          px(g, x - 3, y - 2, lit > 0.9 ? '#f4fff0' : '#d8d0b8', 7, 2)
          px(g, x - 2, y - 3, lit > 0.9 ? '#f4fff0' : '#e8e0c8', 5, 1)
          px(g, x - 1, y, '#a8a090', 2, 3)
          // the cap's flare closing in on the beat
          for (const f of s.flares) {
            if (f.cap !== i || f.judged) continue
            const k = (f.at - s.t) / interval()
            if (k < 0 || k > 1) continue
            const r = 4 + k * 10
            for (let q = 0; q < TAU; q += 0.5) px(g, x + Math.cos(q) * r, y + Math.sin(q) * r, 'rgba(200,255,210,0.5)')
          }
        })
        // you
        const wob = s.phase === 'dizzy' ? Math.sin(time * 6) * 2 : 0
        px(g, you.x - 1 + wob, you.y - 4, '#e0d8c8', 3, 5)
        px(g, you.x - 1 + wob, you.y - 5, '#f0e8d8', 2, 1)
        if (s.judge && s.judge.t < 0.4) {
          const c = s.judge.text === 'perfect' ? '#f4fff0' : s.judge.text === 'good' ? '#a8e8b0' : '#6a5a5a'
          const cap = CAPS[s.judge.cap]
          disc(g, (cap.x + C) / 2, (cap.y + C) / 2, 1, c)
        }
        // spirit: how many more misses the ring will forgive
        for (let i = 0; i < SPIRIT; i += 1) px(g, 4 + i * 4, 4, i < Math.ceil(s.spirit) ? '#c8ffd0' : '#1a2418', 2, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message:
          s.phase === 'ready'
            ? 'Press any arrow to step into the ring.'
            : s.phase === 'spun'
              ? 'The ring won’t let you go…'
              : s.phase === 'dizzy' || s.over
                ? s.message
                : s.chain > 1
                  ? `chain ${s.chain} · ${s.bpm} beats a minute`
                  : `${s.bpm} beats a minute`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: your best chain, written as a dance of steps round the ring. */
  drawKeepsake(g, { dance = [] }, w, h) {
    const cx = w / 2
    const cy = h / 2
    const arrows = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    g.fillStyle = '#c8c0a8'
    for (let a = 0; a < TAU; a += 0.3) g.fillRect(Math.round(cx + Math.cos(a) * 20), Math.round(cy + Math.sin(a) * 20), 1, 1)
    dance.slice(0, 32).forEach((cap, i) => {
      const a = (i / 32) * TAU - Math.PI / 2
      const x = Math.round(cx + Math.cos(a) * 14)
      const y = Math.round(cy + Math.sin(a) * 14)
      const [dx, dy] = arrows[cap]
      g.fillStyle = '#3a2414'
      g.fillRect(x, y, 1, 1)
      g.fillRect(x + dx, y + dy, 1, 1)
    })
  },
}
