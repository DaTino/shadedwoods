/**
 * Fiddleheads (Fern Hollow). New fronds come up among the roots as tight curls and unfurl, one after
 * another, then several at once, in rings and runs round the hollow. Touch each the moment it's fully
 * open to shake its spores loose. Too early and it curls back up; too late and it withers. Five
 * withered and the round is over.
 *
 * The haunting: once, a fiddlehead unfurls into a small pale hand, waves, and is a frond again.
 */
import { banded, clamp, glow, note, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
const SPOTS = 8
const CX = 80
const CY = 68
const RX = 56
const RY = 32
const MISSES = 5

const spotXY = (i) => {
  const a = (i / SPOTS) * TAU - Math.PI / 2
  return { x: Math.round(CX + Math.cos(a) * RX), y: Math.round(CY + Math.sin(a) * RY) }
}

function backdrop() {
  return paint(W, H, (x, y) => {
    const dx = (x - CX) / (RX + 22)
    const dy = (y - CY) / (RY + 20)
    const d = Math.hypot(dx, dy)
    // roots crossing the hollow's rim
    const root = Math.abs(Math.sin(x * 0.11 + y * 0.05) * 18 - (y - 30)) < 1.2 || Math.abs(Math.sin(x * 0.07 - 1) * 14 - (y - 100)) < 1
    if (root && d > 0.75) return [58, 44, 32]
    if (d > 1) return banded([[0, '#16120e'], [1, '#0c0a08']], Math.min(1, (d - 1) * 2), x, y)
    return banded([[0, '#26301e'], [1, '#1a2214']], d, x, y, { spread: 0.12 })
  })
}

/** A frond, drawn at its spot: open (0 a curl, 1 fully open), and its colour. */
function drawFrond(g, x, y, open, color, lean = 0) {
  const tall = Math.round(3 + open * 10)
  for (let k = 0; k < tall; k += 1) px(g, x + Math.round(lean * k * 0.15), y - k, color)
  const top = { x: x + Math.round(lean * tall * 0.15), y: y - tall }
  if (open < 0.95) {
    // the curl at the top: tighter the less it's open
    const r = Math.max(1, Math.round(2.5 - open * 1.5))
    for (let a = 0; a < TAU * (1.4 - open); a += 0.5) px(g, top.x + Math.round(Math.cos(a) * r * (1 - a / 12)), top.y + Math.round(Math.sin(a) * r * (1 - a / 12)), color)
  }
  // the pinnae, opening out along the stem
  const pairs = Math.floor(open * 5)
  for (let k = 0; k < pairs; k += 1) {
    const yy = y - 3 - k * 2
    const len = Math.max(1, Math.round((5 - k) * open * 0.9))
    px(g, x - len + Math.round(lean * (y - yy) * 0.15), yy, color, len, 1)
    px(g, x + 1 + Math.round(lean * (y - yy) * 0.15), yy, color, len, 1)
  }
}

export const FIDDLEHEADS = {
  id: 'fiddleheads',
  title: 'Fiddleheads',
  size: [W, H],
  controls: 'dirs',
  help: '← → move round the hollow, Space to touch (or tap a frond) · touch each the moment it opens',
  fieldNote: 'Ferns never flower. They spread by spores, from the undersides of their fronds.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.2 })

    function reset() {
      s = {
        t: 0,
        spots: Array.from({ length: SPOTS }, () => ({ state: 'idle', t: 0, dur: 0 })),
        cursor: 0,
        next: 1.2,
        score: 0,
        combo: 0,
        misses: 0,
        caught: 0,
        clouds: [],
        hand: rng() < 0.4 ? 20 + rng() * 40 : Infinity, // when the haunting comes, if it does
        over: false,
        flash: null,
      }
    }
    reset()

    const level = () => Math.min(14, Math.floor(s.caught / 6))
    const openFor = () => Math.max(0.3, 0.75 - level() * 0.03)
    const unfurlFor = () => Math.max(0.55, 1.2 - level() * 0.045)

    function sprout(i, delay = 0) {
      const sp = s.spots[i]
      if (sp.state !== 'idle') return false
      Object.assign(sp, { state: 'curl', t: -delay, dur: 0.5 + rng() * 0.6 })
      return true
    }

    function spawn() {
      const free = s.spots.map((sp, i) => (sp.state === 'idle' ? i : -1)).filter((i) => i >= 0)
      if (!free.length) return
      const kind = level() < 2 ? 0 : rng()
      if (kind < 0.55) sprout(free[Math.floor(rng() * free.length)])
      else if (kind < 0.8) {
        // a ring: one after another round the hollow
        const start = Math.floor(rng() * SPOTS)
        const dir = rng() < 0.5 ? 1 : -1
        for (let k = 0; k < 3 + Math.floor(level() / 4); k += 1) sprout((start + dir * k + SPOTS * 4) % SPOTS, k * 0.28)
      } else {
        // a run: several at once
        for (let k = 0; k < 2 + (level() > 8 ? 1 : 0); k += 1) sprout(free[Math.floor(rng() * free.length)])
      }
    }

    function touch(i) {
      const sp = s.spots[i]
      const { x, y } = spotXY(i)
      if (sp.state === 'open') {
        s.combo = Math.min(10, s.combo + 1)
        s.score += 10 + s.combo * 2
        s.caught += 1
        sp.state = 'idle'
        s.clouds.push({ x, y: y - 12, t: 0 })
        sound.play('leaf', { volume: 0.3, rate: 1.4 })
        sound.chime(note(s.combo + 2), { volume: 0.06, duration: 0.5 })
      } else if (sp.state === 'unfurl' || sp.state === 'curl') {
        // too early: it curls back up
        Object.assign(sp, { state: 'back', t: 0, dur: 0.4 })
        s.combo = 0
        s.flash = { i, t: 0.3, color: '#c8a060' }
      }
    }

    function miss(i) {
      s.misses += 1
      s.combo = 0
      s.flash = { i, t: 0.4, color: '#8a5a3a' }
      sound.play('leaf', { volume: 0.15, rate: 0.6 })
      if (s.misses >= MISSES) {
        s.over = true
        finish({ score: s.score, keepsake: { spores: s.caught }, message: `${s.caught} fronds shook their spores loose.` })
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        if (input.taps.has('left')) s.cursor = (s.cursor + SPOTS - 1) % SPOTS
        if (input.taps.has('right')) s.cursor = (s.cursor + 1) % SPOTS
        if (input.pressed) {
          let i = s.cursor
          if (input.pointer && !input.taps.has('button')) {
            // a tap on the hollow: the frond nearest it
            let best = 18
            for (let k = 0; k < SPOTS; k += 1) {
              const p = spotXY(k)
              const d = Math.hypot(p.x - input.pointer.x, p.y - 6 - input.pointer.y)
              if (d < best) {
                best = d
                i = k
              }
            }
            s.cursor = i
          }
          touch(i)
        }
        if ((s.next -= dt) <= 0) {
          spawn()
          s.next = Math.max(0.45, 1.5 - level() * 0.07) * (0.7 + rng() * 0.6)
        }
        if (s.t > s.hand) {
          const free = s.spots.findIndex((sp) => sp.state === 'idle')
          if (free >= 0) Object.assign(s.spots[free], { state: 'hand', t: 0, dur: 1.8 })
          s.hand = Infinity
        }
        s.spots.forEach((sp, i) => {
          sp.t += dt
          if (sp.t < 0) return
          if (sp.state === 'curl' && sp.t > sp.dur) Object.assign(sp, { state: 'unfurl', t: 0, dur: unfurlFor() })
          else if (sp.state === 'unfurl' && sp.t > sp.dur) Object.assign(sp, { state: 'open', t: 0, dur: openFor() })
          else if (sp.state === 'open' && sp.t > sp.dur) {
            Object.assign(sp, { state: 'wither', t: 0, dur: 0.8 })
            miss(i)
          } else if ((sp.state === 'wither' || sp.state === 'back' || sp.state === 'hand') && sp.t > sp.dur) sp.state = 'idle'
        })
        s.clouds = s.clouds.filter((c) => (c.t += dt) < 1)
        if (s.flash && (s.flash.t -= dt) <= 0) s.flash = null
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        s.spots.forEach((sp, i) => {
          const { x, y } = spotXY(i)
          px(g, x - 2, y + 1, '#120e0a', 5, 1) // a dark spot in the moss
          if (sp.t < 0 || sp.state === 'idle') return
          const u = clamp(sp.t / sp.dur, 0, 1)
          if (sp.state === 'curl') drawFrond(g, x, y, u * 0.1, '#5a8a3a')
          else if (sp.state === 'unfurl') drawFrond(g, x, y, 0.1 + u * 0.8, '#7aaa48')
          else if (sp.state === 'open') {
            glow(g, x, y - 8, 9, [190, 255, 150], 0.35 * (1 - u * 0.5))
            drawFrond(g, x, y, 1, u > 0.6 && Math.floor(time * 16) % 2 ? '#c8e890' : '#a8dc70')
          } else if (sp.state === 'wither') drawFrond(g, x, y + Math.round(u * 3), 1 - u * 0.4, '#7a5a30', 3)
          else if (sp.state === 'back') drawFrond(g, x, y, 0.5 * (1 - u), '#6a8a40')
          else if (sp.state === 'hand') {
            // the haunting: a small pale hand, waving, then a frond again
            px(g, x, y - 8, '#d8dcd0', 1, 8)
            const wave = Math.round(Math.sin(sp.t * 9) * 1)
            px(g, x - 2 + wave, y - 12, '#e8ece0', 5, 3)
            for (let f = 0; f < 4; f += 1) px(g, x - 2 + f + wave + (f > 1 ? 0 : 0), y - 14 - (f % 3 === 0 ? 0 : 1), '#e8ece0')
            px(g, x - 3 + wave, y - 11, '#e8ece0')
          }
        })
        for (const c of s.clouds) {
          for (let k = 0; k < 10; k += 1) {
            const a = (k / 10) * TAU
            const r = 2 + c.t * 12
            px(g, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.7 - c.t * 6, `rgba(230,240,170,${(1 - c.t).toFixed(2)})`)
          }
        }
        // where you'd touch
        const p = spotXY(s.cursor)
        const c = s.flash?.i === s.cursor ? s.flash.color : '#e8e0c0'
        px(g, p.x - 5, p.y + 3, c, 3, 1)
        px(g, p.x + 3, p.y + 3, c, 3, 1)
        // misses, as withered leaves in the corner
        for (let k = 0; k < MISSES; k += 1) px(g, 4 + k * 5, 4, k < s.misses ? '#7a5a30' : '#3a4a2a', 3, 3)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.combo >= 3 ? `${s.combo} in a row` : `${MISSES - s.misses} left before the hollow withers`,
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

  /** The keepsake: a pressed frond, spotted with spores along its underside. */
  drawKeepsake(g, { spores = 0 }, w, h) {
    g.fillStyle = '#4a6a2a'
    const x0 = 8
    const y = Math.floor(h / 2)
    g.fillRect(x0, y, w - 16, 1)
    for (let k = 0; k < 9; k += 1) {
      const x = x0 + 4 + k * 6
      const len = 9 - Math.abs(k - 3)
      g.fillRect(x, y - len, 1, len)
      g.fillRect(x, y + 1, 1, len)
    }
    g.fillStyle = '#8a5a2a'
    for (let k = 0; k < Math.min(60, spores); k += 1) g.fillRect(x0 + 5 + ((k * 7) % 52), y + 2 + ((k * 3) % 6), 1, 1)
  },
}
