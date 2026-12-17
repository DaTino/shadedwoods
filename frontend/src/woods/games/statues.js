/**
 * Statues (The Nameless Stones). Creep up to the stones and leave a flower, while a wisp drifts among
 * them. A small cone of its light always shows which way it faces: move while it's turned away, and
 * freeze when it turns to you. Move in its light and it has seen you, and you're back at the start.
 * Each flower is a level. Between them the bushes thin out, and the wisp turns faster and looks for
 * longer; later it starts to fake, stopping partway round, or glancing back just after it turned
 * away. Seen three times, and the night is over.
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
const REACH = 150
export const LEVELS = 10
export const SIGHTINGS = 3

/**
 * How the wisp behaves at level n (1–10): plenty of cover and slow, honest turns at first; then less
 * cover, quicker turns and longer looks, and from level 4 its tricks.
 */
export function levelOf(n) {
  const f = (n - 1) / (LEVELS - 1)
  return {
    n,
    bushes: Math.round(10 - (8 * (n - 1)) / 9),
    drift: 0.14 + 0.1 * f, // round the stones, radians a second
    turn: 1.3 + 1.9 * f, // how fast it turns its gaze, radians a second
    away: [3.2 - 1.6 * f, 1.8 + 0.6 * f], // seconds turned away: at least, and up to this much more
    look: [1.2 + 0.6 * f, 0.5 + 1.2 * f], // seconds looking: the same
    width: 0.36 + 0.1 * f, // half the angle of its light
    grace: 0.3 - 0.15 * f, // a moment to freeze once it's looking
    feint: n >= 4 ? 0.12 + 0.04 * (n - 4) : 0, // stops partway round, then turns back or carries on
    glance: n >= 6 ? 0.12 + 0.05 * (n - 6) : 0, // looks back just after turning away
    snap: n >= 8 ? 0.15 + 0.08 * (n - 8) : 0, // turns much faster than it should
  }
}

/** Where the bushes are at level n: the same for everyone today, and fewer at each level. */
export function bushesFor(day, n = 1) {
  const rand = seeded(day, 'statues', n)
  const want = levelOf(n).bushes
  const out = []
  for (let tries = 0; out.length < want && tries < 4000; tries += 1) {
    const b = { x: 20 + rand() * 120, y: 50 + rand() * 50, r: 4.5 + rand() * 3 }
    if (Math.hypot(b.x - START.x, b.y - START.y) < 14) continue
    const gap = tries < 2000 ? 6 : 1
    if (out.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + gap)) continue
    out.push(b)
  }
  return out
}

/** The signed turn from angle a to angle b, in [-π, π). */
export const turnFrom = (a, b) => ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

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
  help: 'Arrows (or hold the mouse) to creep · its light shows where it faces · freeze when it turns to you · bushes hide you',
  fieldNote: "Moss grows on the shady side of a stone, which isn't always the north.",
  sounds: ['leaf', 'night'],

  create({ sound, finish, day = 'today', storage, rng = Math.random }) {
    let s
    let back
    sound.loop('night', { volume: 0.3 })

    const wispAt = () => ({ x: ORBIT.x + Math.cos(s.wisp.a) * ORBIT.r, y: ORBIT.y + Math.sin(s.wisp.a) * ORBIT.r * 0.55 })
    const toYou = () => {
      const me = wispAt()
      return Math.atan2(s.you.y - me.y, s.you.x - me.x)
    }
    const between = ([least, more]) => least + rng() * more

    function setLevel(n) {
      s.level = n
      s.L = levelOf(n)
      s.bushes = bushesFor(day, n)
      back = backdrop(s.bushes)
      s.you = { ...START }
      s.seenHere = false
      s.shift = n > 1 ? 2.5 : 0 // the clearing dims, and the bushes aren't where they were
      turnAway(1) // a breather
    }

    function reset() {
      s = {
        t: 0,
        you: { ...START },
        flowers: [],
        score: 0,
        sightings: 0,
        wisp: { a: Math.PI / 2, face: -Math.PI / 2, state: 'away', timer: 3, beam: 0, speed: 1, grace: 0 },
        caught: 0,
        steps: 0,
        haunt: 0,
        over: false,
        started: false,
        message: '',
      }
      setLevel(1)
    }

    // The wisp: away → turning (→ pause, a feint) → looking → away.
    function turnAway(extra = 0) {
      const w = s.wisp
      w.state = 'away'
      w.trick = null
      if (extra === 0 && rng() < s.L.glance) {
        w.timer = 0.55 + rng() * 0.35
        w.trick = 'glance'
      } else w.timer = between(s.L.away) + extra
    }

    function turnToYou() {
      const w = s.wisp
      w.state = 'turning'
      w.speed = s.L.turn
      w.stopAt = null
      if (w.trick === 'glance') w.speed *= 1.2
      else {
        const r = rng()
        if (r < s.L.snap) w.speed *= 2
        else if (r < s.L.snap + s.L.feint) w.stopAt = 0.35 + rng() * 0.3
      }
      w.trick = null
      w.from = Math.abs(turnFrom(w.face, toYou())) || 0.01
    }

    function look() {
      const w = s.wisp
      w.state = 'looking'
      w.timer = between(s.L.look)
      w.beam = w.face
      w.grace = s.L.grace
    }

    /** Turn the wisp's gaze toward an angle; true once it's there. */
    function turnGaze(target, speed, dt) {
      const w = s.wisp
      const d = turnFrom(w.face, target)
      if (Math.abs(d) <= speed * dt) {
        w.face = target
        return true
      }
      w.face += Math.sign(d) * speed * dt
      return false
    }

    function updateWisp(dt) {
      const w = s.wisp
      w.a += dt * s.L.drift
      if (w.state === 'away') {
        turnGaze(toYou() + Math.PI + Math.sin(s.t * 0.6) * 0.8, s.L.turn, dt)
        if ((w.timer -= dt) <= 0) turnToYou()
      } else if (w.state === 'turning') {
        const target = toYou()
        if (turnGaze(target, w.speed, dt)) return look()
        if (w.stopAt != null && 1 - Math.abs(turnFrom(w.face, target)) / w.from >= w.stopAt) {
          w.state = 'pause'
          w.timer = 0.3 + rng() * 0.35
          w.carryOn = rng() < 0.5
        }
      } else if (w.state === 'pause') {
        if ((w.timer -= dt) <= 0) {
          if (w.carryOn) {
            w.state = 'turning'
            w.speed = s.L.turn
            w.stopAt = null
          } else turnAway()
        }
      } else {
        w.grace = Math.max(0, w.grace - dt)
        if ((w.timer -= dt) <= 0) turnAway()
      }
    }

    function seen() {
      const me = wispAt()
      const d = Math.hypot(s.you.x - me.x, s.you.y - me.y)
      const off = Math.abs(turnFrom(s.wisp.beam, Math.atan2(s.you.y - me.y, s.you.x - me.x)))
      return d < REACH && off < s.L.width && !hidden(me, s.you, s.bushes)
    }

    function caught() {
      s.sightings += 1
      s.seenHere = true
      s.caught = 1.2
      s.you = { ...START }
      sound.chime(147, { volume: 0.07, duration: 1.2 })
      if (s.sightings >= SIGHTINGS) return end(false)
      turnAway(0.5)
    }

    function layFlower() {
      const k = (s.level - 1) % STONES.length
      const st = STONES[k]
      const on = s.flowers.filter((f) => f.stone === k).length
      s.flowers.push({ stone: k, x: st.x + ((on % 4) - 1.5) * 2.5 + (rng() - 0.5), y: st.y + 7 + Math.floor(on / 4) })
      s.score += 100 + (s.seenHere ? 0 : 50)
      sound.chime([523, 659, 784][k], { volume: 0.07, duration: 0.9 })
      if (s.level >= LEVELS) return end(true)
      setLevel(s.level + 1)
    }

    function end(done) {
      s.over = true
      const nights = deviceCount('statues-nights', done ? 1 : 0, storage)
      const laid = s.flowers.length
      s.message = done
        ? s.sightings
          ? `Ten flowers on the stones. It saw you ${times(s.sightings)}.`
          : 'Ten flowers on the stones, and it never saw you.'
        : `It has seen you three times. ${laid ? `${laid} flower${laid === 1 ? '' : 's'} on the stones.` : 'No flowers on the stones.'}`
      finish({ score: s.score, keepsake: { flowers: laid, nights }, message: s.message })
    }

    /** The wisp's light: a short cone while it only faces somewhere, the long beam when it looks. */
    function light(g, from, dir, reach, strength) {
      const step = reach > 30 ? 2 : 1
      for (let r = 3; r < reach; r += step) {
        const spread = Math.tan(s.L.width) * r
        for (let k = -spread; k <= spread; k += step) {
          const x = from.x + Math.cos(dir) * r - Math.sin(dir) * k
          const y = from.y + Math.sin(dir) * r + Math.cos(dir) * k
          if (x < 0 || y < 0 || x >= W || y >= H) continue
          if (hidden(from, { x, y }, s.bushes)) continue
          if (((Math.round(x) + Math.round(y)) & 1) === 0) px(g, x, y, `rgba(190,210,255,${(strength * (1 - r / reach)).toFixed(2)})`)
        }
      }
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let my = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (input.touching && input.pointer) {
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
        s.shift = Math.max(0, s.shift - dt)
        s.caught = Math.max(0, s.caught - dt)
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
        updateWisp(dt)
        if (s.wisp.state === 'looking' && seen()) {
          if (moving && s.wisp.grace <= 0) return caught()
          if (!moving && (s.haunt += dt) > 0.5) {
            // the haunting: something behind you keeps walking
            s.haunt = 0
            sound.play('leaf', { volume: 0.05, rate: 1.1 + rng() * 0.2, pan: rng() < 0.5 ? -0.7 : 0.7 })
          }
        }
        const stone = STONES[(s.level - 1) % STONES.length]
        if (Math.hypot(s.you.x - stone.x, s.you.y - (stone.y + 6)) < 6) layFlower()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const me = wispAt()
        const w = s.wisp
        if (w.state === 'looking') light(g, me, w.beam, REACH, 0.45)
        else light(g, me, w.face, w.state === 'away' ? 18 : 26, 0.85)
        // the three stones, leaning, their names worn away
        const target = (s.level - 1) % STONES.length
        STONES.forEach((st, i) => {
          const lean = [-1, 1, 0][i]
          for (let row = 0; row < 12; row += 1) px(g, st.x - 3 + Math.round((lean * row) / 6), st.y - 6 + row, row < 2 ? '#8a8f88' : '#5c625c', 7 - (row < 1 ? 2 : 0), 1)
          px(g, st.x - 3, st.y - 1, '#2f4a2a', 2, 5) // moss on the shady side
          if (i === target && !s.over) disc(g, st.x, st.y + 8, 1, Math.floor(time * 2) % 2 ? '#e8e0f0' : '#6a6070')
        })
        for (const f of s.flowers) {
          px(g, f.x - 1, f.y, '#e8e0f0', 3, 1)
          px(g, f.x, f.y - 1, '#e8e0f0', 1, 3)
          px(g, f.x, f.y, '#f0d070')
        }
        // the wisp: brightening as it turns, its face the brighter side
        const bright = w.state === 'turning' ? 0.6 + 0.4 * Math.abs(Math.sin(time * 20)) : w.state === 'pause' ? 0.8 : w.state === 'looking' ? 1 : 0.45
        glow(g, me.x, me.y, 6 + bright * 4, [170, 200, 255], bright)
        px(g, me.x - 1, me.y - 1, '#e8f0ff', 2, 2)
        px(g, me.x + Math.cos(w.face) * 2 - 0.5, me.y + Math.sin(w.face) * 2 - 0.5, '#ffffff')
        // you
        if (!(s.caught > 0 && Math.floor(time * 10) % 2)) {
          px(g, s.you.x - 1, s.you.y - 3, '#cfc6b4', 3, 4)
          px(g, s.you.x - 1, s.you.y - 4, '#e8dfcc', 2, 1)
          px(g, s.you.x - 1, s.you.y + 1, '#6a6258', 1, 1)
          px(g, s.you.x + 1, s.you.y + 1, '#6a6258', 1, 1)
        }
        // between levels the clearing dims, and comes back changed
        if (s.shift > 1.5) {
          g.fillStyle = `rgba(4,6,4,${Math.min(1, s.shift - 1.5).toFixed(2)})`
          g.fillRect(0, 0, W, H)
        }
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? 'Creep toward the stones. Freeze when it looks.'
            : s.wisp.state === 'looking'
              ? 'Freeze.'
              : s.wisp.state === 'turning' || s.wisp.state === 'pause'
                ? 'It’s turning…'
                : s.shift > 0
                  ? 'The bushes aren’t where they were.'
                  : `Flower ${s.level} of ${LEVELS}${s.sightings ? ` · it has seen you ${times(s.sightings)}` : ''}`,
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

  /** The keepsake: the flowers you laid on your best night, pressed (older ones: one per night finished). */
  drawKeepsake(g, { flowers, nights = 0 }) {
    const n = Math.min(flowers ?? nights, 12)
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
