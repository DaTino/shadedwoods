/**
 * Firefly Jar (Mossy Clearing, at night). Real fireflies court by call and answer, and here you
 * answer. A firefly drifts out over the pool and flashes its code; answer from the grass with the
 * same code, a tap for a short flash and a hold for a long one, before it gives up waiting. Answer
 * well and it comes down into your jar. Each kind has its own colour and code, the same for everyone
 * tonight. As the night goes on more kinds come out, with longer codes; they wait less, and later
 * two call at once. Miss one, or answer wrongly, and the night is over.
 *
 * Some pairs of lights in the dark aren't fireflies but eyes, and sometimes they blink a code too.
 * Leave those alone.
 *
 * Together: tonight's codes are the same for everyone, and every jar filled tonight warms the pool's
 * light a little, for everyone.
 * The haunting: the eyes. Answer them and your jar glows cold blue for the rest of the night (on this
 * device, for you alone). And now and then, after you answer, a pale light far off in the dark
 * answers you, in your own code, a beat late. It never comes closer.
 */
import { banded, clamp, deviceCount, disc, glow, note, paint, px, rgb, seeded } from './kit.js'

const W = 160
const H = 120
const POOL = { x: 80, y: 66, rx: 52, ry: 24 }
const YOU = { x: 80, y: 103 }
const JAR = { x: 142, y: 92 }
const SHORT = 0.25 // seconds lit, early in the night
const LONG = 0.75
const GAP = 0.35
const ARRIVE = 1.2 // a firefly drifts into view, glowing faintly, this long before it calls
const EMBER = 0.32 // how brightly it glows between flashes
const LONG_PRESS = 0.32 // a press held this long is a long flash
const TRAIL_OFF = 1.2 // stop this long partway through an answer, and that's all you had to say
const HELD_TOO_LONG = 2.4

/** The colours of the kinds, in the order they come out. Their codes change with the day. */
const COLORS = ['#e6ff9e', '#ffd27a', '#9effd8', '#fff2a6', '#c6ff7e', '#ffb47a', '#eefff0']
const LENGTHS = [1, 1, 2, 2, 3, 3, 4]

/** Every code of a length, as strings of S (short) and L (long). */
const codesOf = (len) => Array.from({ length: 1 << len }, (_, m) => Array.from({ length: len }, (_, i) => ((m >> i) & 1 ? 'L' : 'S')).join(''))

/** Tonight's kinds, each its colour and its own code: the same for everyone today. */
export function kindsFor(day) {
  const rand = seeded(day, 'fireflyjar')
  const used = new Set()
  return LENGTHS.map((len, i) => {
    const free = codesOf(len).filter((c) => !used.has(c))
    const code = free[Math.floor(rand() * free.length)]
    used.add(code)
    return { color: COLORS[i], code }
  })
}

/** How the night goes once you've answered n fireflies. */
export function paceOf(n) {
  return {
    kinds: Math.min(LENGTHS.length, 2 + Math.floor(n / 4)), // a new kind every fourth answer
    tempo: Math.max(0.8, 1 - 0.008 * n), // flashes shorten a little, never below 0.2 s
    wait: Math.max(1.1, 2.6 - 0.05 * n), // how long it waits for your answer to begin
    rest: Math.max(0.5, 2 - 0.05 * n), // between one call settled and the next firefly arriving
    drifters: Math.min(6, 1 + Math.floor(n / 5)), // others, blinking idly about the hollow
    eyes: n >= 6 ? Math.min(0.16, 0.05 + 0.01 * (n - 6)) : 0,
    overlap: n >= 15 ? Math.min(0.4, 0.1 + 0.02 * (n - 15)) : 0, // a second calls while you answer
  }
}

/** A code's flashes, in seconds from the start of the call. */
export function flashesOf(code, tempo = 1) {
  const out = []
  let t = 0
  for (const c of code) {
    const on = (c === 'L' ? LONG : SHORT) * tempo
    out.push({ a: t, b: t + on, c })
    t += on + GAP * tempo
  }
  return out
}

/** A flash's light: up quickly, down softly. */
function envelope(u, a, b) {
  if (u < a || u > b + 0.15) return 0
  if (u < a + 0.06) return (u - a) / 0.06
  if (u <= b) return 1
  return 1 - (u - b) / 0.15
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const dx = (x - POOL.x) / POOL.rx
    const dy = (y - POOL.y) / POOL.ry
    const d = Math.hypot(dx, dy)
    if (d < 1) {
      // the pool: black water holding a little sky
      const sky = y < POOL.y - 8 && (x * 7 + y * 13) % 97 === 0
      if (sky) return [170, 180, 200]
      return banded([[0, '#0b1a1d'], [0.8, '#081214'], [1, '#132a24']], d, x, y)
    }
    if (d < 1.25) return banded([[0, '#1d3a22'], [1, '#2c4a26']], (d - 1) / 0.25, x, y, { spread: 0.5 })
    // moss rising to the dark rim of the hollow
    const rim = y < 18 || y > 108 || x < 8 || x > 152
    if (rim) return banded([[0, '#0b130d'], [1, '#050806']], Math.min(1, Math.abs(d - 1.25)), x, y)
    return banded([[0, '#1a2c18'], [0.5, '#122014'], [1, '#0a120c']], clamp((d - 1.25) / 0.8, 0, 1), x, y, { spread: 0.3 })
  })
}

const rgba = (hex, a) => {
  const [r, g, b] = rgb(hex)
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(2)})`
}

/** A small light: a glow that grows with it, and a bright point at its heart. */
function light(g, x, y, color, level, size = 1) {
  if (level <= 0.01) return
  glow(g, x, y, 1.5 + 3.5 * level * size, rgb(color), Math.min(1, level * 0.9))
  // a bright heart while it's lit
  if (level > 0.45) disc(g, x, y, 1, rgba(color, (level - 0.45) * 2))
  px(g, x, y, level > 0.8 ? '#fffff4' : rgba(color, 0.3 + level))
}

/** A code written in light: a dot for a short flash, a dash for a long one. */
function marks(g, list, cx, y, colorOf) {
  if (!list.length) return
  const widths = list.map((m) => (m.c === 'L' ? 4 : 1))
  let x = Math.round(cx - (widths.reduce((a, b) => a + b, 0) + 2 * (list.length - 1)) / 2)
  list.forEach((m, i) => {
    px(g, x, y, colorOf(m), widths[i], 1)
    x += widths[i] + 2
  })
}

export const FIREFLY_JAR = {
  id: 'fireflyjar',
  title: 'Firefly Jar',
  size: [W, H],
  help: 'When a firefly flashes its code, answer it: Space, or press anywhere · a tap is a short flash, a hold a long one · leave the eyes alone',
  fieldNote: 'Every kind of firefly flashes its own code, and the one waiting in the grass answers it.',
  sounds: ['night'],

  create({ sound, finish, day = 'today', place = 'clearing_1', traces = null, storage, rng = Math.random }) {
    const back = backdrop()
    const kinds = kindsFor(day)
    let tally = 0
    traces?.tally('fireflyjar', place).then((n) => (tally = n ?? 0))
    const coldKey = `fireflyjar-cold-${day}`
    let cold = deviceCount(coldKey, 0, storage) > 0
    let s
    sound.loop('night', { volume: 0.4 })

    function reset() {
      s = {
        t: 0,
        score: 0,
        count: 0,
        jar: kinds.map(() => 0),
        callers: [],
        drifters: [],
        introduced: new Set(),
        nextAt: Infinity,
        held: false,
        press: null,
        hush: 0,
        mine: [], // your answer, in marks
        mineUntil: 0,
        echo: null,
        ending: null,
        why: '',
        over: false,
        started: false,
        message: '',
      }
    }
    reset()

    const unresolved = () => s.callers.filter((c) => c.state !== 'answered' && c.state !== 'gone')
    const turn = () => s.callers.find((c) => c.state === 'waiting' || c.state === 'answering')

    function posOf(c, t) {
      if (c.state === 'answered') {
        const k = clamp((t - c.doneAt) / 1, 0, 1)
        const e = k * k * (3 - 2 * k)
        return { x: c.from.x + (JAR.x - c.from.x) * e, y: c.from.y + (JAR.y - 6 - c.from.y) * e - Math.sin(k * Math.PI) * 8 }
      }
      if (c.eyes) return { x: c.x, y: c.y }
      const k = clamp((t - c.born) / ARRIVE, 0, 1)
      const drift = (1 - k) * (1 - k)
      return { x: c.x + c.dx * drift + Math.sin(t * 1.1 + c.wob) * 1.5, y: c.y - 6 * drift + Math.cos(t * 0.8 + c.wob) }
    }

    function levelOf(c, t) {
      if (c.state === 'gone') return c.fadeFrom * clamp(1 - (t - c.goneAt), 0, 1)
      if (c.state === 'answered') return 0.55 + 0.25 * Math.sin(t * 9)
      // eyes open faintly and stay open; a firefly glows faintly between its flashes
      let level = (c.eyes ? 0.3 : EMBER) * clamp((t - c.born) / (c.callAt - c.born), 0, 1)
      if (c.state === 'waiting' || c.state === 'answering') level *= 0.8 + 0.2 * Math.sin(t * 4)
      for (const f of c.flashes) level = Math.max(level, envelope(t - c.callAt, f.a, f.b))
      return level
    }

    function spawn(pace) {
      const t = s.t
      s.nextAt = Infinity
      if (rng() < pace.eyes) {
        // eyes, low in the dark round the rim; they blink a code like anything else that calls
        const side = rng() < 0.5 ? -1 : 1
        const code = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => (rng() < 0.5 ? 'S' : 'L')).join('')
        s.callers.push({ eyes: true, x: 80 + side * (62 + rng() * 8), y: 34 + rng() * 56, born: t, callAt: t + 0.6, code, flashes: flashesOf(code, pace.tempo), state: 'arriving' })
      } else {
        // a firefly; a kind just come out shows itself first
        const newest = pace.kinds - 1
        const kind = s.introduced.has(newest) ? Math.floor(rng() * pace.kinds) : newest
        s.introduced.add(kind)
        let x = 0
        let y = 0
        for (let tries = 0; tries < 12; tries += 1) {
          x = 44 + rng() * 72
          y = 30 + rng() * 20
          if (!unresolved().some((o) => Math.hypot(o.x - x, o.y - y) < 26)) break
        }
        const code = kinds[kind].code
        s.callers.push({ kind, x, y, dx: (rng() - 0.5) * 30, wob: rng() * 6, born: t, callAt: t + ARRIVE, code, flashes: flashesOf(code, pace.tempo), state: 'arriving' })
      }
      const c = s.callers[s.callers.length - 1]
      c.codeEnd = c.callAt + c.flashes[c.flashes.length - 1].b
    }

    /** One call settled: when nothing else is calling, the next comes after a rest. */
    function settled(extra = 0) {
      if (!unresolved().length) s.nextAt = Math.min(s.nextAt, s.t + paceOf(s.count).rest + extra)
    }

    function answered(c) {
      const t = s.t
      c.from = posOf(c, t)
      c.state = 'answered'
      c.doneAt = t
      s.count += 1
      s.jar[c.kind] += 1
      s.score += c.code.length
      s.mineUntil = t + 0.8
      sound.chime(note(c.kind + c.code.length, 392), { volume: 0.07, duration: 0.5 })
      // the haunting: now and then, something far off answers you back
      if (s.count >= 4 && !s.echo && rng() < 0.07) {
        const a0 = c.answer[0].a
        s.echo = { x: 16 + rng() * 128, y: 8 + rng() * 7, at: t + 0.9, flashes: c.answer.map((f) => ({ a: f.a - a0, b: f.b - a0 })) }
      }
      settled()
    }

    function slip(c, why) {
      const t = s.t
      c.fadeFrom = Math.max(EMBER, levelOf(c, t))
      c.state = 'gone'
      c.goneAt = t
      s.press = null
      s.why = why
      s.ending = t + 1.4
      s.mineUntil = s.ending
    }

    function answerEyes(c) {
      c.fadeFrom = 1
      c.state = 'gone'
      c.goneAt = s.t
      s.hush = s.t + 0.6
      if (!cold) {
        cold = true
        deviceCount(coldKey, 1, storage)
      }
      sound.chime(110, { volume: 0.08, duration: 1.4 })
      settled(0.6)
    }

    function flashEnded(c, a, b) {
      const sign = b - a >= LONG_PRESS ? 'L' : 'S'
      c.answer.push({ a, b, c: sign })
      const ok = sign === c.code[c.answer.length - 1]
      s.mine.push({ c: sign, ok })
      if (!ok) return slip(c, 'wrong')
      if (c.answer.length === c.code.length) return answered(c)
      c.lastEnd = b
    }

    function end() {
      s.over = true
      const why = s.why === 'silent' ? 'It waited, then went out.' : 'It didn’t know your light.'
      const n = s.count
      s.message = `${why} ${n ? `${n} firefl${n === 1 ? 'y' : 'ies'} in the jar.` : 'The jar stayed dark.'}`
      if (n) traces?.addTally('fireflyjar', place, n).then((v) => v != null && (tally = v))
      finish({ score: s.score, keepsake: { jar: s.jar, cold }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        const held = !!input.held
        if (!s.started) {
          if (!held) return
          s.started = true
          s.held = true
          s.nextAt = 1
          return
        }
        s.t += dt
        const t = s.t
        const pace = paceOf(s.count)

        // the others, blinking idly about the hollow
        while (s.drifters.length < pace.drifters) {
          s.drifters.push({ x: 20 + rng() * 120, y: 16 + rng() * 70, vx: (rng() - 0.5) * 6, vy: (rng() - 0.5) * 3, born: t, next: t + 1 + rng() * 3, at: -9, color: COLORS[Math.floor(rng() * 3)] })
        }
        for (const d of s.drifters) {
          d.x += d.vx * dt
          d.y += d.vy * dt
          if (d.x < 14 || d.x > 146) d.vx = -d.vx
          if (d.y < 14 || d.y > 90) d.vy = -d.vy
          if (t >= d.next) {
            d.at = t
            d.next = t + 1.6 + rng() * 3
          }
        }

        if (s.ending != null) {
          s.held = held
          if (t >= s.ending) end()
          return
        }

        if (t >= s.nextAt) spawn(pace)
        for (const c of s.callers) {
          if (c.state === 'arriving' && t >= c.callAt) {
            c.state = 'calling'
            // later in the night, another starts calling while you're still answering this one
            if (!c.eyes && unresolved().length === 1 && rng() < pace.overlap) s.nextAt = c.codeEnd + 0.6 + rng() * 0.6 - ARRIVE
          }
          if (c.state === 'calling' && t >= c.codeEnd + 0.15) c.state = 'ready'
        }

        // whose turn it is to be answered: one at a time, in the order they called
        let now = turn()
        if (!now && t >= s.hush) {
          now = s.callers.find((c) => c.state === 'ready')
          if (now) {
            now.state = 'waiting'
            now.until = t + (now.eyes ? 1.4 : pace.wait)
            now.answer = []
            s.mine = []
          }
        }

        // your light
        if (held && !s.held) {
          s.press = { at: t, for: null }
          if (now && t >= s.hush) {
            if (now.eyes) answerEyes(now)
            else {
              s.press.for = now
              now.state = 'answering'
            }
          }
        } else if (!held && s.held && s.press) {
          const p = s.press
          s.press = null
          if (p.for?.state === 'answering') flashEnded(p.for, p.at, t)
        }
        s.held = held
        if (s.press?.for && t - s.press.at > HELD_TOO_LONG) slip(s.press.for, 'wrong')

        // waiting too long, or trailing off partway
        now = turn()
        if (now?.state === 'waiting' && t > now.until) {
          if (now.eyes) {
            now.fadeFrom = 0
            now.state = 'gone'
            now.goneAt = t
            settled()
          } else slip(now, 'silent')
        } else if (now?.state === 'answering' && !held && now.lastEnd != null && t - now.lastEnd > TRAIL_OFF) slip(now, 'wrong')

        s.callers = s.callers.filter((c) => !(c.state === 'answered' && t - c.doneAt > 1.1) && !(c.state === 'gone' && t - c.goneAt > 1.2))
        if (s.echo && t > s.echo.at + s.echo.flashes[s.echo.flashes.length - 1].b + 0.5) s.echo = null
        if (s.mine.length && s.mineUntil && t > s.mineUntil && !turn()) {
          s.mine = []
          s.mineUntil = 0
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const t = s.t
        // tonight's jars warm the pool's light
        const warmth = clamp(tally / 300, 0, 1)
        glow(g, POOL.x, POOL.y, 30, [Math.round(120 + 135 * warmth), Math.round(200 - 10 * warmth), Math.round(140 - 60 * warmth)], 0.35)

        for (const d of s.drifters) {
          const fade = clamp((t - d.born) / 1.5, 0, 1)
          const level = Math.max(0.08 * fade, 0.6 * envelope(t - d.at, 0, 0.22)) * fade
          light(g, d.x, d.y, d.color, level, 0.6)
        }

        for (const c of s.callers) {
          const p = posOf(c, t)
          const level = levelOf(c, t)
          if (c.eyes) {
            if (level > 0.05) {
              px(g, p.x - 2, p.y, rgba('#e8f0a0', level))
              px(g, p.x + 2, p.y, rgba('#e8f0a0', level))
            }
            continue
          }
          const color = kinds[c.kind].color
          light(g, p.x, p.y, color, level, 1.4)
          // and its light on the water below
          if (level > 0.3 && Math.hypot((p.x - POOL.x) / POOL.rx, (p.y + 8 - POOL.y) / POOL.ry) < 1) px(g, p.x, p.y + 8, rgba(color, 0.4 * level))
          // its code, hanging a moment in the air as it flashes
          if (c.state !== 'answered') {
            const shown = c.flashes.filter((f) => t - c.callAt >= f.a)
            const fade = c.state === 'gone' ? clamp(1 - (t - c.goneAt), 0, 1) : 1
            marks(g, shown, p.x, p.y + 6, () => rgba(color, 0.8 * fade))
          }
        }

        // the haunting: a pale light, far off among the trees, answering you
        if (s.echo) {
          let level = 0
          for (const f of s.echo.flashes) level = Math.max(level, envelope(t - s.echo.at, f.a, f.b))
          light(g, s.echo.x, s.echo.y, '#dfe6ee', level * 0.55, 0.5)
        }

        // you, in the grass, and your answer
        const lit = s.held && s.started && s.ending == null
        light(g, YOU.x, YOU.y, '#fff0c0', lit ? 1 : 0.3, 1.2)
        // the grass you're waiting in
        for (const [dx, h] of [[-4, 3], [-2, 4], [3, 3], [5, 2]]) px(g, YOU.x + dx, YOU.y + 2 - h, '#2c4a26', 1, h)
        const live = lit && s.press?.for ? [{ c: t - s.press.at >= LONG_PRESS ? 'L' : 'S', live: true }] : []
        marks(g, [...s.mine, ...live], YOU.x, YOU.y - 7, (m) => (m.live ? 'rgba(255,240,192,0.8)' : m.ok ? 'rgba(255,240,192,0.6)' : 'rgba(150,140,130,0.7)'))
        if (!s.started) disc(g, YOU.x, YOU.y, 1, Math.floor(time * 2) % 2 ? '#fff0c0' : '#4a4430')

        // the jar, filling with light (cold blue, if the eyes saw you)
        const { x: jx, y: jy } = JAR
        px(g, jx - 7, jy - 16, '#8a8f88', 14, 1)
        px(g, jx - 6, jy - 15, '#3a4440', 12, 1)
        px(g, jx - 7, jy - 14, '#5a6560', 1, 18)
        px(g, jx + 6, jy - 14, '#5a6560', 1, 18)
        px(g, jx - 7, jy + 4, '#5a6560', 14, 1)
        const fill = clamp(s.count / 30, 0, 1)
        const hue = cold ? [120, 170, 255] : [230, 255, 150]
        if (s.count) glow(g, jx, jy - 4, 8 + fill * 8, hue, 0.3 + fill * 0.6)
        let i = 0
        s.jar.forEach((n, kind) => {
          for (let k = 0; k < n && i < 40; k += 1, i += 1) {
            const r = (i * 7919) % 97
            const on = Math.sin(time * 3 + r) > -0.2
            px(g, jx - 5 + (r % 11), jy + 2 - Math.floor((i / 40) * 16) - (r % 3), on ? (cold ? '#9ec4ff' : COLORS[kind]) : '#2a3428')
          }
        })
      },

      status: () => {
        const now = turn()
        const calling = s.callers.some((c) => !c.eyes && c.state === 'calling')
        return {
          score: s.score,
          over: s.over,
          message: s.over
            ? s.message
            : !s.started
              ? 'Answer their light. Press to begin.'
              : s.ending != null
                ? ''
                : now && !now.eyes
                  ? 'It waits for your answer.'
                  : calling
                    ? 'Watch its light.'
                    : s.count
                      ? `${s.count} in the jar`
                      : 'Wait for one to call.',
        }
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

  /** The keepsake: your brightest jar, its lights in the colours you caught. */
  drawKeepsake(g, { jar = [0, 0, 0], cold = false }, w, h) {
    const cx = Math.floor(w / 2)
    const total = jar.reduce((a, b) => a + b, 0)
    g.fillStyle = '#5a6560'
    g.fillRect(cx - 9, 8, 18, 1)
    g.fillRect(cx - 10, 9, 1, 34)
    g.fillRect(cx + 9, 9, 1, 34)
    g.fillRect(cx - 10, 43, 20, 1)
    g.fillStyle = '#8a8f88'
    g.fillRect(cx - 7, 5, 14, 3)
    if (cold) glow(g, cx, 28, 16, [120, 170, 255], 0.6)
    else if (total) glow(g, cx, 28, 16, [230, 255, 150], 0.4)
    let i = 0
    jar.forEach((n, kind) => {
      for (let k = 0; k < n && i < 60; k += 1, i += 1) {
        const r = (i * 7919 + 13) % 251
        g.fillStyle = cold ? '#9ec4ff' : COLORS[kind] || COLORS[0]
        g.fillRect(cx - 8 + (r % 17), 41 - Math.floor((i / 60) * 30) - (r % 3), 1, 1)
      }
    })
  },
}
