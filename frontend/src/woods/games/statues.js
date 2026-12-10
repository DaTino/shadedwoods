/**
 * Statues (The Nameless Stones). Leave a flower on each of the three stones. A wisp circles them
 * slowly with its light. Move while it's turned away, and freeze when it turns back: move in its
 * light and you're sent back to the start. Bushes hide you. Each stone is harder to reach than the
 * last: the wisp looks round sooner, and for longer.
 *
 * The haunting: when you freeze, you can hear something behind you that doesn't.
 */
import { banded, clamp, deviceCount, disc, glow, paint, px, seeded, TAU } from './kit.js'

const W = 160
const H = 120
const START = { x: 80, y: 112 }
const STONES = [
  { x: 34, y: 44 },
  { x: 126, y: 40 },
  { x: 80, y: 22 },
]
const ORBIT = { x: 80, y: 36, r: 50 }
const SPEED = 14
const LIMIT = 180

function bushesFor(day) {
  const rand = seeded(day, 'statues')
  const out = []
  while (out.length < 7) {
    const b = { x: 14 + rand() * 132, y: 50 + rand() * 50, r: 4 + rand() * 3 }
    if (Math.hypot(b.x - START.x, b.y - START.y) < 14) continue
    if (out.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 6)) continue
    out.push(b)
  }
  return out
}

function backdrop(bushes) {
  return paint(W, H, (x, y) => {
    for (const b of bushes) {
      const d = Math.hypot(x - b.x, (y - b.y) * 1.2)
      if (d < b.r) return banded([[0, '#3a4c2c'], [1, '#18221a']], d / b.r, x, y, { spread: 0.4 })
    }
    const moss = Math.sin(x * 0.21) * Math.cos(y * 0.17) > 0.3
    return banded([[0, moss ? '#1c2a1a' : '#161e16'], [1, '#0c100c']], Math.hypot(x - 80, y - 40) / 110, x, y, { spread: 0.3 })
  })
}

/** Does the segment a→b pass through any bush? */
function hidden(a, b, bushes) {
  for (const c of bushes) {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy || 1
    const t = clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / len2, 0, 1)
    if (Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) < c.r * 0.9) return true
  }
  return false
}

export const STATUES = {
  id: 'statues',
  title: 'Statues',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows (or hold the mouse) to creep · freeze when the wisp looks · bushes hide you · a flower on each stone',
  fieldNote: "Moss grows on the shady side of a stone, which isn't always the north.",
  sounds: ['leaf', 'night'],

  create({ sound, finish, day = 'today', storage, rng = Math.random }) {
    const bushes = bushesFor(day)
    const back = backdrop(bushes)
    let s
    sound.loop('night', { volume: 0.3 })

    function reset() {
      s = {
        t: 0,
        you: { ...START },
        target: 0,
        flowers: [],
        sentBack: 0,
        wisp: { a: Math.PI / 2, state: 'away', timer: 3, beam: 0 },
        moved: 0,
        caught: 0,
        steps: 0,
        over: false,
        started: false,
        message: '',
      }
    }
    reset()

    const wispAt = () => ({ x: ORBIT.x + Math.cos(s.wisp.a) * ORBIT.r, y: ORBIT.y + Math.sin(s.wisp.a) * ORBIT.r * 0.55 })
    const hard = () => s.target // 0, 1, 2

    function nextState() {
      const w = s.wisp
      if (w.state === 'away') {
        w.state = 'turning'
        w.timer = 0.6 - hard() * 0.1
      } else if (w.state === 'turning') {
        w.state = 'looking'
        w.timer = 1.4 + rng() * (1 + hard() * 0.6)
        const me = wispAt()
        w.beam = Math.atan2(s.you.y - me.y, s.you.x - me.x)
        w.grace = 0.15
      } else {
        w.state = 'away'
        w.timer = Math.max(0.9, 2 + rng() * 2.2 - hard() * 0.5)
      }
    }

    function seen() {
      const me = wispAt()
      const d = Math.hypot(s.you.x - me.x, s.you.y - me.y)
      const da = Math.abs(((Math.atan2(s.you.y - me.y, s.you.x - me.x) - s.wisp.beam + Math.PI * 3) % TAU) - Math.PI)
      return d < 150 && da < 0.42 + hard() * 0.06 && !hidden(me, s.you, bushes)
    }

    function end(done) {
      s.over = true
      const time = Math.max(0, Math.round((LIMIT - s.t) * 3))
      const score = s.flowers.length * 200 + (done ? time : 0) - s.sentBack * 25
      const nights = deviceCount('statues-nights', done ? 1 : 0, storage)
      s.message = done ? `A flower on every stone${s.sentBack ? `, sent back ${s.sentBack} time${s.sentBack === 1 ? '' : 's'}` : ', unseen'}.` : 'The night ran out.'
      finish({ score: Math.max(0, score), keepsake: { nights }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let my = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (input.held && input.pointer) {
          const dx = input.pointer.x - s.you.x
          const dy = input.pointer.y - s.you.y
          const len = Math.hypot(dx, dy)
          if (len > 2) [mx, my] = [dx / len, dy / len]
        }
        if (!s.started) {
          if (mx || my) s.started = true
          else return
        }
        s.t += dt
        const len = Math.hypot(mx, my)
        const before = { ...s.you }
        if (len > 0) {
          s.you.x = clamp(s.you.x + (mx / len) * SPEED * dt, 3, W - 3)
          s.you.y = clamp(s.you.y + (my / len) * SPEED * dt, 6, H - 3)
          if ((s.steps += dt) > 0.35) {
            s.steps = 0
            sound.play('leaf', { volume: 0.08, rate: 1.6 + rng() * 0.3 })
          }
        }
        const moving = Math.hypot(s.you.x - before.x, s.you.y - before.y) > 0.01
        const w = s.wisp
        w.a += dt * (0.18 + hard() * 0.06)
        if ((w.timer -= dt) <= 0) nextState()
        if (w.state === 'looking') {
          w.grace = Math.max(0, w.grace - dt)
          if (moving && w.grace <= 0 && seen()) {
            s.sentBack += 1
            s.caught = 1.2
            s.you = { ...START }
            sound.chime(147, { volume: 0.07, duration: 1.2 })
            nextState()
          } else if (!moving && seen()) {
            // the haunting: something behind you keeps walking
            s.haunt = (s.haunt || 0) + dt
            if (s.haunt > 0.5) {
              s.haunt = 0
              sound.play('leaf', { volume: 0.05, rate: 1.1 + rng() * 0.2, pan: rng() < 0.5 ? -0.7 : 0.7 })
            }
          }
        }
        s.caught = Math.max(0, s.caught - dt)
        const stone = STONES[s.target]
        if (Math.hypot(s.you.x - stone.x, s.you.y - (stone.y + 6)) < 6) {
          s.flowers.push({ x: stone.x + (rng() - 0.5) * 4, y: stone.y + 7 })
          sound.chime([523, 659, 784][s.target], { volume: 0.07, duration: 0.9 })
          s.target += 1
          if (s.target >= STONES.length) return end(true)
        }
        if (s.t >= LIMIT) end(false)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const me = wispAt()
        const w = s.wisp
        // the beam, when it looks
        if (w.state === 'looking') {
          for (let r = 6; r < 150; r += 2) {
            const spread = Math.tan(0.42 + hard() * 0.06) * r
            for (let k = -spread; k <= spread; k += 2) {
              const x = me.x + Math.cos(w.beam) * r - Math.sin(w.beam) * k
              const y = me.y + Math.sin(w.beam) * r + Math.cos(w.beam) * k
              if (x < 0 || y < 0 || x >= W || y >= H) continue
              if (hidden(me, { x, y }, bushes)) continue
              if (((Math.round(x) + Math.round(y)) & 1) === 0) px(g, x, y, `rgba(190,210,255,${(0.45 * (1 - r / 150)).toFixed(2)})`)
            }
          }
        }
        // the three stones, leaning, their names worn away
        STONES.forEach((st, i) => {
          const lean = [-1, 1, 0][i]
          for (let row = 0; row < 12; row += 1) px(g, st.x - 3 + Math.round((lean * row) / 6), st.y - 6 + row, row < 2 ? '#8a8f88' : '#5c625c', 7 - (row < 1 ? 2 : 0), 1)
          px(g, st.x - 3, st.y - 1, '#2f4a2a', 2, 5) // moss on the shady side
          if (i === s.target && !s.over) disc(g, st.x, st.y + 8, 1, Math.floor(time * 2) % 2 ? '#e8e0f0' : '#6a6070')
        })
        for (const f of s.flowers) {
          px(g, f.x - 1, f.y, '#e8e0f0', 3, 1)
          px(g, f.x, f.y - 1, '#e8e0f0', 1, 3)
          px(g, f.x, f.y, '#f0d070')
        }
        // the wisp: brightening as it turns
        const bright = w.state === 'turning' ? 0.6 + 0.4 * Math.abs(Math.sin(time * 20)) : w.state === 'looking' ? 1 : 0.45
        glow(g, me.x, me.y, 6 + bright * 4, [170, 200, 255], bright)
        px(g, me.x - 1, me.y - 1, '#e8f0ff', 2, 2)
        // you
        if (!(s.caught > 0 && Math.floor(time * 10) % 2)) {
          px(g, s.you.x - 1, s.you.y - 3, '#cfc6b4', 3, 4)
          px(g, s.you.x - 1, s.you.y - 4, '#e8dfcc', 2, 1)
          px(g, s.you.x - 1, s.you.y + 1, '#6a6258', 1, 1)
          px(g, s.you.x + 1, s.you.y + 1, '#6a6258', 1, 1)
        }
      },

      status: () => ({
        score: s.flowers.length * 200,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? 'Creep toward the stones. Freeze when it looks.'
            : s.wisp.state === 'looking'
              ? 'Freeze.'
              : s.wisp.state === 'turning'
                ? 'It’s turning…'
                : `Stone ${s.target + 1} of 3`,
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

  /** The keepsake: a pressed flower for each night you've finished. */
  drawKeepsake(g, { nights = 0 }) {
    const n = Math.min(nights, 12)
    for (let i = 0; i < n; i += 1) {
      const cx = 7 + (i % 6) * 11
      const cy = 12 + Math.floor(i / 6) * 22
      g.fillStyle = '#5a6a3a'
      g.fillRect(cx, cy + 3, 1, 9)
      g.fillRect(cx + 1, cy + 7, 2, 1)
      g.fillStyle = i % 2 ? '#b8a8d0' : '#e0d8e8'
      for (const [dx, dy] of [[0, -3], [-3, 0], [3, 0], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) g.fillRect(cx + dx, cy + dy, 1, 1)
      g.fillStyle = '#e0b84a'
      g.fillRect(cx, cy, 1, 1)
    }
  },
}
