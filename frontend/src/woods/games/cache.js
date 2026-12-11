/**
 * The Cache (The Hollow Oak). You're a squirrel. Acorns fall; carry each one off and bury it
 * somewhere round the oak. Then the light changes, a jay has been watching, and you have to dig them
 * up again from memory before it does. The more you remember, the more you keep.
 *
 * Together: acorns other shades forgot are still in the ground tonight, for anyone to find.
 * The haunting: you dig up an acorn you never buried. It has a tiny face carved in it.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const TRUNK = { x: 80, y: 60, r: 11 }
const GATHER = 30
const FIND = 40
const ACORNS = 8

function backdrop(dusk) {
  return paint(W, H, (x, y) => {
    const d = Math.hypot(x - TRUNK.x, y - TRUNK.y)
    if (d < TRUNK.r) return banded([[0, '#3a2a1c'], [1, '#22180e']], d / TRUNK.r, x, y)
    const leaf = (x * 7 + y * 11) % 13 < 2
    const t = clamp(d / 90, 0, 1)
    return dusk
      ? banded([[0, '#2a2018'], [1, '#14100c']], t, x, y, { spread: 0.1 }).map((v, i) => (leaf ? v + [14, 8, 0][i] : v))
      : banded([[0, '#5a4026'], [1, '#3a2a18']], t, x, y, { spread: 0.1 }).map((v, i) => (leaf ? v + [30, 18, 0][i] : v))
  })
}

export const THE_CACHE = {
  id: 'cache',
  title: 'The Cache',
  size: [W, H],
  controls: 'dirs',
  help: '↑ ↓ ← → scamper (or tap where to go) · Space: bury the acorn you carry · later, Space to dig where you remember',
  fieldNote: 'Squirrels forget many of the acorns they bury, and that’s how new oaks are planted.',
  sounds: ['leaf', 'flutter', 'knock'],

  create({ sound, finish, place = 'hollow', traces = null, rng = Math.random }) {
    const day = backdrop(false)
    const dusk = backdrop(true)
    let others = []
    traces?.list('cache', place).then((list) => {
      others = (list || []).flatMap((t) => (Array.isArray(t.data?.spots) ? t.data.spots : [])).slice(0, 12)
    })
    let s

    function reset() {
      s = {
        phase: 'gather',
        t: 0,
        me: { x: 60, y: 90 },
        target: null,
        falling: [],
        nextFall: 0.6,
        dropped: 0,
        carry: false,
        buried: [],
        found: 0,
        theirs: 0,
        carved: false,
        carvedAt: rng() < 0.35 ? { x: 30 + rng() * 100, y: 20 + rng() * 80 } : null,
        jay: null,
        nextJay: 5,
        holes: [],
        over: false,
        message: 'Gather the acorns and bury them round the oak.',
        claimed: new Set(),
      }
    }
    reset()

    const free = (x, y) => Math.hypot(x - TRUNK.x, y - TRUNK.y) > TRUNK.r + 4

    function end(why) {
      s.over = true
      const forgotten = s.buried.filter((a) => !a.found && !a.taken).map((a) => [Math.round(a.x), Math.round(a.y)])
      if (forgotten.length) traces?.leave('cache', place, { spots: forgotten.slice(0, 8) })
      finish({ score: s.found * 10 + s.theirs * 5, keepsake: { found: s.found, of: s.buried.length, carved: s.carved }, message: `${why} You found ${s.found} of your ${s.buried.length}${s.theirs ? `, and ${s.theirs} someone else forgot` : ''}.` })
    }

    function dig() {
      const { x, y } = s.me
      s.holes.push({ x, y, t: 0 })
      sound.play('leaf', { volume: 0.25, rate: 1.3 })
      const mine = s.buried.find((a) => !a.found && !a.taken && Math.hypot(a.x - x, a.y - y) < 7)
      if (mine) {
        mine.found = true
        s.found += 1
        sound.chime(note(s.found + 2), { volume: 0.05 })
        s.message = 'Found one.'
      } else if (s.carvedAt && !s.carved && Math.hypot(s.carvedAt.x - x, s.carvedAt.y - y) < 8) {
        s.carved = true
        s.message = 'An acorn you never buried. It has a tiny face carved in it.'
        sound.chime(note(0), { volume: 0.04, duration: 1.2 })
      } else {
        const k = others.findIndex(([ox, oy], i) => !s.claimed.has(i) && Math.hypot(ox - x, oy - y) < 7)
        if (k >= 0) {
          s.claimed.add(k)
          s.theirs += 1
          s.message = 'Someone else forgot this one.'
          sound.chime(note(5), { volume: 0.04 })
        }
      }
      if (s.buried.every((a) => a.found || a.taken) && s.buried.length) end('Every acorn accounted for.')
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        const me = s.me
        // Space, or a tap on yourself, buries or digs; a tap elsewhere is where to go
        const onMe = input.pointer && Math.hypot(input.pointer.x - me.x, input.pointer.y - me.y) < 7
        const act = input.taps.has('button') || (input.pressed && (!input.pointer || onMe))
        if (input.pressed && input.pointer && !input.taps.has('button') && !onMe) s.target = { x: input.pointer.x, y: input.pointer.y }
        let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (dx || dy) s.target = null
        else if (s.target) {
          const d = Math.hypot(s.target.x - me.x, s.target.y - me.y)
          if (d < 1.5) s.target = null
          else {
            dx = (s.target.x - me.x) / d
            dy = (s.target.y - me.y) / d
          }
        }
        const nx = clamp(me.x + dx * 58 * dt, 4, W - 4)
        const ny = clamp(me.y + dy * 58 * dt, 4, H - 4)
        if (free(nx, ny)) {
          me.x = nx
          me.y = ny
        }
        s.holes = s.holes.filter((h) => (h.t += dt) < 1.5)
        if (s.phase === 'gather') {
          if ((s.nextFall -= dt) <= 0 && s.dropped < ACORNS) {
            const a = rng() * Math.PI * 2
            const r = TRUNK.r + 8 + rng() * 34
            s.falling.push({ x: TRUNK.x + Math.cos(a) * r, y: TRUNK.y + Math.sin(a) * r, h: 20 })
            s.dropped += 1
            s.nextFall = 2.2 + rng() * 1.6
            sound.play('knock', { volume: 0.15, rate: 2 })
          }
          for (const f of s.falling) f.h = Math.max(0, f.h - dt * 40)
          if (!s.carry) {
            const k = s.falling.findIndex((f) => f.h === 0 && Math.hypot(f.x - me.x, f.y - me.y) < 5)
            if (k >= 0) {
              s.falling.splice(k, 1)
              s.carry = true
              sound.play('leaf', { volume: 0.15, rate: 1.6 })
            }
          }
          if (act) {
            if (s.carry && free(me.x, me.y) && !s.buried.some((a) => Math.hypot(a.x - me.x, a.y - me.y) < 8)) {
              s.buried.push({ x: me.x, y: me.y, found: false, taken: false })
              s.carry = false
              sound.play('leaf', { volume: 0.25 })
            }
          }
          const allDown = s.dropped >= ACORNS && !s.falling.length && !s.carry
          if (s.t > GATHER || allDown) {
            s.phase = 'turn'
            s.t = 0
            s.carry = false
            s.falling = []
            s.message = 'The light changes. A jay has been watching.'
            sound.play('flutter', { volume: 0.3 })
          }
          return
        }
        if (s.phase === 'turn') {
          if (s.t > 1.8) {
            s.phase = 'find'
            s.t = 0
            s.message = 'Dig them up again, before the jay does.'
            if (!s.buried.length) end('You buried nothing.')
          }
          return
        }
        // find them again, before the jay
        if (act) dig()
        if (s.over) return
        if (!s.jay && (s.nextJay -= dt) <= 0) {
          const left = s.buried.filter((a) => !a.found && !a.taken)
          if (left.length) {
            const a = left[Math.floor(rng() * left.length)]
            s.jay = { x: W + 10, y: 10, to: a, t: 0 }
            sound.play('flutter', { volume: 0.25 })
          }
          s.nextJay = Math.max(2.6, 5.5 - s.t / 12)
        }
        if (s.jay) {
          const j = s.jay
          const d = Math.hypot(j.to.x - j.x, j.to.y - j.y)
          if (d > 2) {
            j.x += ((j.to.x - j.x) / d) * 70 * dt
            j.y += ((j.to.y - j.y) / d) * 70 * dt
          } else if ((j.t += dt) > 0.8) {
            if (!j.to.found) {
              j.to.taken = true
              s.message = 'The jay took one.'
            }
            s.jay = null
            if (s.buried.every((a) => a.found || a.taken)) return end('Every acorn accounted for.')
          }
        }
        if (s.t > FIND) end('Night came down.')
      },

      draw(g, time) {
        g.drawImage(s.phase === 'gather' ? day : dusk, 0, 0)
        const acorn = (x, y, color = '#8a5a2a') => {
          px(g, x - 1, y, color, 3, 3)
          px(g, x - 1, y - 1, '#4a3a22', 3, 1)
        }
        for (const f of s.falling) acorn(f.x, f.y - f.h)
        if (s.phase === 'gather') for (const a of s.buried) px(g, a.x - 2, a.y, '#2a1c10', 5, 2) // fresh mounds
        for (const h of s.holes) px(g, h.x - 2, h.y, `rgba(20,14,8,${(1 - h.t / 1.5).toFixed(2)})`, 5, 3)
        for (const a of s.buried) if (a.found) acorn(a.x, a.y - 2, '#c8a060')
        if (s.carved) {
          acorn(s.carvedAt.x, s.carvedAt.y - 2, '#e8d8b0')
          px(g, s.carvedAt.x, s.carvedAt.y - 1, '#3a2a1a')
        }
        // the oak's canopy shadow, the jay
        glow(g, TRUNK.x, TRUNK.y, 50, [0, 0, 0], 0.15)
        if (s.jay) {
          const j = s.jay
          px(g, j.x - 3, j.y - 1, '#5a7ac8', 6, 3)
          px(g, j.x + 2, j.y - 2, '#e8e8f0', 2, 2)
          px(g, j.x - 5, j.y - 1 - (Math.floor(time * 10) % 2), '#3a5aa8', 3, 1)
        }
        // you: a squirrel, tail up
        const me = s.me
        px(g, me.x - 2, me.y - 2, '#9a6a3a', 4, 3)
        px(g, me.x - 4, me.y - 5, '#b07a42', 2, 4)
        px(g, me.x + 1, me.y - 3, '#9a6a3a', 2, 2)
        if (s.carry) acorn(me.x + 3, me.y - 2)
        // time left
        const left = s.phase === 'gather' ? 1 - s.t / GATHER : s.phase === 'find' ? 1 - s.t / FIND : 0
        px(g, 4, H - 4, '#1a1410', 40, 2)
        px(g, 4, H - 4, s.phase === 'gather' ? '#e8d8b0' : '#a8b4d0', Math.round(40 * clamp(left, 0, 1)), 2)
      },

      status: () => ({ score: s.found * 10 + s.theirs * 5, over: s.over, message: s.message || (s.phase === 'gather' ? `${s.buried.length} buried` : `${s.found} found`) }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: the acorns you found again. */
  drawKeepsake(g, { found = 0, of = 0, carved = false }, w, h) {
    for (let k = 0; k < of; k += 1) {
      const x = 4 + (k % 8) * 8
      const y = h / 2 - 4 + Math.floor(k / 8) * 9
      g.fillStyle = k < found ? '#8a5a2a' : 'rgba(58,36,20,0.25)'
      g.fillRect(x, y, 4, 4)
      g.fillStyle = k < found ? '#4a3a22' : 'rgba(58,36,20,0.25)'
      g.fillRect(x, y - 1, 4, 1)
    }
    if (carved) {
      g.fillStyle = '#e8d8b0'
      g.fillRect(w - 10, 4, 5, 5)
      g.fillStyle = '#3a2a1a'
      g.fillRect(w - 9, 6, 1, 1)
      g.fillRect(w - 7, 6, 1, 1)
    }
  },
}
