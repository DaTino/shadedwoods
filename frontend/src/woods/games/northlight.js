/**
 * By Northlight (Northlight Heath, at night). Bring the northern lights over the heath. Three dials
 * shape the sun's wind as it reaches the earth: its speed, how thick it is, and which way its
 * magnetic field leans, north or south. Only a wind whose field leans south gets a real hold on the
 * earth's own; the better the hold (and the faster the wind), the further south the ring of lights
 * spreads. Too little and the curtains sit low on the north horizon; too much and they slide past,
 * away to the south. Keep them overhead long enough before dawn and the night is yours.
 *
 * The wind doesn't hold still. It wanders; then a burst from the sun arrives (you're warned), its
 * field flips north for a while, clouds cross the heath (the lights don't count behind them), and
 * energy stored up in the earth's field lets go all at once. Later nights ask for colours too: the
 * faster the wind, the deeper it reaches into the air, and the colour depends on the depth (red high
 * up, green lower, violet at the hem). Each night is harder; the first night you miss ends the run.
 * On nights the aurora is out over the woods, the lights come a little more easily.
 *
 * The haunting: old stories say the lights are the dead, dancing. Once, when you hold them just
 * right, the curtains stoop low over the heath, as if looking for someone, and rise again.
 */
import { banded, clamp, glow, paint, px, seeded, shadeFigure } from './kit.js'

const W = 160
const H = 120
const HEATH = 80 // the ground's edge
const PANEL = 94 // the dials, below the heath
const OVER = 80 // overhead, on the screen
export const NIGHT = 45 // seconds from dusk to dawn
export const DIALS = ['speed', 'thickness', 'field']
const ENDS = { speed: ['SLOW', 'FAST'], thickness: ['THIN', 'THICK'], field: ['NORTH', 'SOUTH'] }
const LABELS = { speed: 'SPEED', thickness: 'THICK', field: 'FIELD' }
const BAR = { x: 48, w: 78 } // where the dials' bars run

/** A small pixel lettering, for the dials' words. */
const GLYPHS = {
  A: ['010', '101', '111', '101', '101'], C: ['011', '100', '100', '100', '011'], D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'], F: ['111', '100', '110', '100', '100'], H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'], K: ['101', '110', '100', '110', '101'], L: ['100', '100', '100', '100', '111'],
  N: ['110', '101', '101', '101', '101'], O: ['010', '101', '101', '101', '010'], P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'], S: ['011', '100', '010', '001', '110'], T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'], W: ['101', '101', '101', '111', '101'],
}
function letters(g, text, x, y, color) {
  for (const ch of text) {
    const rows = GLYPHS[ch]
    if (rows) rows.forEach((row, ry) => [...row].forEach((bit, rx) => bit === '1' && px(g, x + rx, y + ry, color)))
    x += 4
  }
}

/** How well the wind takes hold of the earth's field, 0–1: its speed, and above all its southward lean. */
export function coupling({ speed, thickness, field }) {
  const v = (0.5 + 0.5 * clamp(speed, 0, 1)) ** (4 / 3)
  const lean = Math.sin((clamp(field, 0, 1) * Math.PI) / 2) ** (8 / 3)
  return v * lean * (0.75 + 0.25 * clamp(thickness, 0, 1))
}

/** Where the curtains stand for a level of activity (0–9): north at the right, overhead at OVER, south to the left. */
export const curtainX = (activity, heath) => OVER - (activity - heath) * 16

/** The colours a wind of this speed lights the air in: red high up, green lower, violet at the hem. */
export function colours(speed) {
  const s = clamp(speed, 0, 1)
  return { red: clamp(1.2 - s * 1.8, 0.15, 1), green: clamp(1 - Math.abs(s - 0.55) * 1.6, 0.25, 1), violet: clamp((s - 0.55) * 2.4, 0, 1) }
}

/** Night n (1 the first): what it asks, and what the sun does. */
export function nightOf(n) {
  return {
    n,
    goal: Math.min(23, 9 + 1.2 * (n - 1)), // seconds overhead
    band: Math.max(6, 12 - 0.6 * (n - 1)), // how near overhead counts, px
    heath: 4.5, // the activity that brings the lights overhead here
    wander: Math.min(0.2, 0.04 + 0.018 * (n - 1)), // how far the wind drifts on its own
    burst: n >= 2, // a burst from the sun arrives, with warning
    flips: n >= 3, // its field turns north for a while
    clouds: n >= 4,
    letgo: n >= 6, // stored energy lets go at once
    colour: n >= 5 ? ['red', 'violet', 'green'][(n - 5) % 3] : null,
  }
}

function sky(day) {
  const r = seeded(day, 'northlight-stars')
  const stars = Array.from({ length: 40 }, () => [Math.floor(r() * W), Math.floor(r() * (HEATH - 6))])
  return paint(W, H, (x, y) => {
    if (y >= PANEL) return banded([[0, '#14120e'], [1, '#0c0a08']], (y - PANEL) / 26, x, y)
    if (y >= HEATH) {
      const tuft = Math.sin(x * 0.9) * Math.sin(x * 0.23) > 0.3 && y < HEATH + 3
      return tuft ? [40, 30, 44] : banded([[0, '#1c1a22'], [1, '#100e12']], (y - HEATH) / 14, x, y, { spread: 0.2 })
    }
    if (stars.some(([sx, sy]) => sx === x && sy === y)) return [200, 206, 220]
    return banded([[0, '#04060c'], [1, '#0e1420']], y / HEATH, x, y, { spread: 0.04 })
  })
}

export const BY_NORTHLIGHT = {
  id: 'northlight',
  title: 'By Northlight',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ choose a dial · ← → turn it (or drag a dial) · keep the lights overhead · the field must lean south to let the wind in',
  fieldNote: 'The northern lights are the sun’s wind meeting the upper air, sixty miles up and higher. They come south when the wind’s magnetic field points south, against the earth’s.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, aurora = false, day = 'today', rng = Math.random }) {
    const back = sky(day)
    let s
    sound.loop('night', { volume: 0.3 })

    function startNight(n) {
      const r = seeded(day, 'northlight', n)
      s.n = n
      s.night = nightOf(n)
      s.t = 0
      s.held = 0
      s.phase = [r() * 6, r() * 6, r() * 6, r() * 6, r() * 6, r() * 6]
      s.burst = s.night.burst ? { at: 14 + r() * 14, warned: false, t: -1 } : null
      s.flip = s.night.flips ? { next: 10 + r() * 8, t: 0 } : null
      s.clouds = s.night.clouds ? Array.from({ length: 2 + (n > 7 ? 1 : 0) }, (_, k) => ({ x: -40 - k * 90 - r() * 40, w: 26 + r() * 20, v: 5 + r() * 4 })) : []
      s.store = 0 // energy building up in the earth's field
      s.letgo = 0
      s.colourOk = 0
    }

    function reset() {
      s = { dials: { speed: 0.35, thickness: 0.5, field: 0.5 }, pick: 2, activity: 1, nights: 0, score: 0, over: false, message: '', said: '', saidT: 0, stoop: 0, stooped: false, haunt: rng() < 0.6, steady: 0 }
      startNight(1)
    }
    reset()

    const say = (text, t = 2.5) => {
      s.said = text
      s.saidT = t
    }

    /** The wind as it actually arrives: your dials, and what the sun does to them. */
    function wind() {
      const w = s.night.wander
      const p = s.phase
      const drift = (k) => w * (Math.sin(s.t * 0.31 + p[k]) * 0.6 + Math.sin(s.t * 0.73 + p[k + 3]) * 0.4)
      const out = { speed: s.dials.speed + drift(0), thickness: s.dials.thickness + drift(1), field: s.dials.field + drift(2) }
      if (s.burst && s.burst.t >= 0) {
        const k = Math.exp(-s.burst.t / 9)
        out.speed += 0.35 * k
        out.thickness += 0.4 * k
      }
      if (s.flip && s.flip.t > 0) out.field -= 0.45
      for (const key of DIALS) out[key] = clamp(out[key], 0, 1)
      return out
    }

    const overhead = () => Math.abs(curtainX(s.activity + s.letgo, s.night.heath) - OVER) <= s.night.band + (aurora ? 3 : 0)
    const bright = (w) => clamp(0.15 + 0.45 * w.thickness + 0.5 * coupling(w), 0, 1)
    const clouded = () => s.clouds.some((c) => Math.abs(c.x - OVER) < c.w / 2)

    function colourOk(w) {
      const want = s.night.colour
      if (!want) return true
      const c = colours(w.speed)
      return c[want] >= (want === 'red' ? 0.55 : 0.6) && (want !== 'green' || (c.red < 0.55 && c.violet < 0.4))
    }

    function endNight() {
      if (s.held >= s.night.goal) {
        s.nights += 1
        s.score += 100 * s.n
        say(`Dawn. The lights came over the heath. Night ${s.n + 1}…`, 3.5)
        startNight(s.n + 1)
        return
      }
      s.over = true
      const n = s.nights
      s.message = `Dawn came before the lights did. ${n} night${n === 1 ? '' : 's'} of northern lights.`
      finish({ score: s.score, keepsake: { nights: n }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        const night = s.night

        // the dials: ↑ ↓ choose, ← → turn; or drag one
        if (input.taps.has('up')) s.pick = (s.pick + 2) % 3
        if (input.taps.has('down')) s.pick = (s.pick + 1) % 3
        const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        const key = DIALS[s.pick]
        if (turn) s.dials[key] = clamp(s.dials[key] + turn * 0.55 * dt, 0, 1)
        if ((input.touching || (input.pressed && !input.taps.has('button'))) && input.pointer && input.pointer.y >= PANEL) {
          const row = clamp(Math.floor((input.pointer.y - PANEL) / 8.5), 0, 2)
          s.pick = row
          s.dials[DIALS[row]] = clamp((input.pointer.x - BAR.x) / BAR.w, 0, 1)
        }

        // the sun: a burst (with warning), the field flipping north, clouds
        if (s.burst) {
          if (!s.burst.warned && s.t > s.burst.at - 8) {
            s.burst.warned = true
            say('A burst from the sun is on its way.', 4)
          }
          if (s.burst.t < 0 && s.t >= s.burst.at) {
            s.burst.t = 0
            say('The burst arrives: the wind quickens.', 3)
          } else if (s.burst.t >= 0) s.burst.t += dt
        }
        if (s.flip) {
          if (s.flip.t > 0) {
            if ((s.flip.t -= dt) <= 0) say('The field leans back.', 2)
          } else if ((s.flip.next -= dt) <= 0) {
            s.flip.t = 4 + rng() * 2
            s.flip.next = 10 + rng() * 8
            say('The sun’s field has turned north.', 2.5)
          }
        }
        for (const c of s.clouds) {
          c.x += c.v * dt
          if (c.x - c.w > W + 10) c.x = -c.w - 20 - rng() * 60
        }

        // the earth's field answers, a little behind
        const w = wind()
        s.w = w // as it actually arrives
        const target = 9 * coupling(w)
        s.activity += (target - s.activity) * Math.min(1, dt / 1.8)
        if (night.letgo) {
          s.store += Math.max(0, coupling(w) - 0.4) * dt
          if (s.store > 1.6) {
            s.store = 0
            s.letgo = 1.6
            say('Stored energy lets go: the lights surge south.', 2.5)
          }
        }
        s.letgo = Math.max(0, s.letgo - dt * 0.4)

        // overhead, bright, clear, and the right colour: that counts
        const counts = overhead() && bright(w) > 0.4 && s.activity > 2 && !clouded() && colourOk(w)
        if (counts) s.held += dt
        s.steady = counts ? s.steady + dt : 0
        // the haunting: once, when you hold them just right, the curtains stoop low over the heath
        if (s.haunt && !s.stooped && s.steady > 4) {
          s.stooped = true
          s.stoop = 2.6
        }
        s.stoop = Math.max(0, s.stoop - dt)
        if (s.t >= NIGHT) endNight()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const w = wind()
        const cx = curtainX(s.activity + s.letgo, s.night.heath)
        const b = bright(w) * clamp((s.activity - 1) / 2, 0, 1)
        const c = colours(w.speed)
        // overhead: the faintest guide above you
        const band = s.night.band + (aurora ? 3 : 0)
        for (let y = 6; y < HEATH - 4; y += 6) {
          px(g, OVER - band, y, 'rgba(200,210,230,0.08)')
          px(g, OVER + band, y, 'rgba(200,210,230,0.08)')
        }
        // the curtains: red high up, green lower, violet at the hem (lower, the faster the wind)
        if (b > 0.05) {
          const hem = 58 + Math.round(clamp(w.speed, 0, 1) * 14) + Math.round((s.stoop > 0 ? Math.sin((1 - s.stoop / 2.6) * Math.PI) : 0) * 16)
          for (let x = Math.floor(cx - 16); x <= cx + 16; x += 1) {
            if (x < 0 || x >= W) continue
            const edge = 1 - Math.abs(x - cx) / 16
            const fold = Math.sin(x * 0.45 + time * 1.3) * 0.5 + 0.5
            const k = b * edge * (0.5 + 0.5 * fold)
            // a ragged top, the rays reaching up to different heights and fading out
            const top = 4 + Math.round(Math.abs(Math.sin(x * 0.37 + time * 0.4)) * 8 + Math.sin(x * 0.2 + time) * 2)
            for (let y = top; y < hem; y += 1) {
              const h = (y - top) / (hem - top) // 0 at the top, 1 at the hem
              const [r, gg, bb, a] = h < 0.3 ? [230, 70, 90, c.red] : h < 0.85 ? [80, 230, 140, c.green] : [170, 110, 235, Math.max(c.violet, 0.2)]
              // the red fades upward into the dark; the green blends into it
              const fade = h < 0.3 ? (h / 0.3) ** 1.5 : h < 0.4 ? 0.6 + (h - 0.3) * 4 : 1
              const alpha = k * a * (h < 0.3 ? 0.6 : 0.5) * fade
              if (alpha > 0.02) px(g, x, y, `rgba(${r},${gg},${bb},${alpha.toFixed(2)})`)
            }
          }
          glow(g, cx, HEATH - 2, 30, [80, 200, 140], 0.12 * b)
        }
        // clouds
        for (const cl of s.clouds) {
          for (let k = 0; k < 4; k += 1) glow(g, cl.x - cl.w / 2 + (k * cl.w) / 3, 24 + (k % 2) * 6, cl.w / 3, [24, 26, 34], 0.85)
        }
        // you, on the heath, looking up
        shadeFigure(g, OVER, HEATH + 4, { alpha: 0.6 + 0.4 * b })
        // the dials
        DIALS.forEach((key, row) => {
          const y = Math.round(PANEL + 2 + row * 8.5)
          const on = row === s.pick
          if (on) px(g, 0, y - 1, 'rgba(232,220,192,0.08)', W, 7)
          letters(g, LABELS[key], 2, y, on ? '#e8dcc0' : '#7a7060')
          const [lo, hi] = ENDS[key]
          letters(g, lo, BAR.x - 4 - lo.length * 4, y, 'rgba(200,190,170,0.5)')
          letters(g, hi, BAR.x + BAR.w + 4, y, 'rgba(200,190,170,0.5)')
          px(g, BAR.x, y + 2, '#2a2620', BAR.w, 1)
          // where you've set it, and (fainter) where the wind actually is
          px(g, BAR.x + Math.round(w[key] * (BAR.w - 1)), y, 'rgba(160,220,200,0.6)', 1, 5)
          px(g, BAR.x - 1 + Math.round(s.dials[key] * (BAR.w - 1)), y, on ? '#f0e4c4' : '#a09478', 3, 5)
        })
        // nights held; the night's progress toward its goal, and toward dawn
        for (let k = 0; k < Math.min(s.nights, 12); k += 1) px(g, 4 + k * 4, 3, '#7ae0a0', 2, 2)
        px(g, W - 44, 3, '#1a1c22', 40, 2)
        px(g, W - 44, 3, '#7ae0a0', Math.round(40 * clamp(s.held / s.night.goal, 0, 1)), 2)
        px(g, W - 44, 6, '#1a1c22', 40, 1)
        px(g, W - 44, 6, '#c8b898', Math.round(40 * clamp(s.t / NIGHT, 0, 1)), 1)
        if (s.night.colour) {
          const sw = { red: '#e0506a', green: '#60e090', violet: '#a870e8' }[s.night.colour]
          px(g, W / 2 - 6, 2, sw, 12, 3)
        }
      },

      status: () => {
        if (s.over) return { score: s.score, over: true, message: s.message }
        if (s.saidT) return { score: s.score, over: false, message: s.said }
        const w = wind()
        const cx = curtainX(s.activity + s.letgo, s.night.heath)
        const band = s.night.band + (aurora ? 3 : 0)
        const where =
          s.activity < 1.5
            ? 'No lights yet: the field must lean south.'
            : clouded()
              ? 'Clouds over the heath.'
              : cx > OVER + band
                ? 'The lights are low in the north.'
                : cx < OVER - band
                  ? 'The lights are sliding away south.'
                  : !colourOk(w)
                    ? `Overhead, but tonight wants ${s.night.colour}.`
                    : 'Overhead!'
        return { score: s.score, over: false, message: `Night ${s.n} · ${where}` }
      },
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: a strip of sky with a curtain for each night the lights came over (or, from before, your pail). */
  drawKeepsake(g, { nights, pail = 0 }, w, h) {
    if (nights == null) {
      const x = w / 2 - 10
      const y = h / 2 - 8
      g.fillStyle = '#8a8a92'
      g.fillRect(x, y, 20, 16)
      g.fillStyle = '#5a70d8'
      const full = Math.min(1, pail / 120)
      g.fillRect(x + 2, y + 2 + Math.round((1 - full) * 12), 16, Math.round(full * 12))
      return
    }
    g.fillStyle = '#0a1018'
    g.fillRect(2, 2, w - 4, h - 4)
    const n = Math.min(nights, 12)
    for (let k = 0; k < n; k += 1) {
      const x = 6 + k * ((w - 12) / Math.max(1, n))
      for (let y = 6; y < h - 8; y += 1) {
        g.fillStyle = y < 14 ? 'rgba(230,70,90,0.6)' : y < h - 14 ? 'rgba(80,230,140,0.7)' : 'rgba(170,110,235,0.6)'
        g.fillRect(x + Math.round(Math.sin(y * 0.4 + k) * 1.5), y, 2, 1)
      }
    }
    g.fillStyle = '#e8e0c8'
    g.font = '8px Georgia, serif'
    g.fillText(String(nights), w - 14, h - 4)
  },
}
