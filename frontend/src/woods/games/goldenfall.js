/**
 * The Golden Fall (Elder Boughhall). The wind shakes the elder and its leaves spiral down: slide
 * your basket under the gold ones, let the crimson ones fall, and dodge the acorns, which knock
 * leaves out. Unbroken catches build a streak, and the basket glows brighter with it. A minute a
 * round, and the fall gets heavier as it goes.
 *
 * Together: the fall comes from the clock, so everyone under the elder at the same moment sees the
 * same leaves. Every gold leaf caught tonight counts toward the elder's lanterns, lit for everyone.
 * The haunting: now and then, one leaf falls up. Only you see it.
 */
import { banded, canvas, clamp, deviceCount, disc, glow, note, paint, px, seeded, sharedClock } from './kit.js'

const W = 160
const H = 120
const GROUND = 110
const ROUND = 60
const LANTERNS = 12
const PER_LANTERN = 100 // gold leaves caught tonight, by everyone, to light one more
const LANTERN_SPOTS = [
  [18, 20], [31, 14], [44, 22], [57, 12], [70, 19], [83, 11], [96, 18], [109, 12], [122, 21], [135, 14], [148, 22], [77, 26],
]

function backdrop() {
  return paint(W, H, (x, y) => {
    // dusk under the boughs: deep blue air, a canopy of gold overhead, gold litter underfoot
    if (y > GROUND + 2) return banded([[0, '#4a3a1a'], [1, '#1b140a']], (y - GROUND) / 10, x, y)
    const canopy = 14 + Math.sin(x * 0.11) * 4 + Math.sin(x * 0.37 + 1) * 2
    if (y < canopy) return banded([[0, '#2a2410'], [0.6, '#5c4a1c'], [1, '#8a6d22']], y / canopy, x, y, { spread: 0.4 })
    const trunk = Math.abs(x - 80) < 7 + (y < 40 ? 4 - y / 10 : 0) && y < GROUND
    if (trunk) return banded([[0, '#2a1d16'], [1, '#120c0a']], Math.abs(x - 80) / 9, x, y)
    return banded([[0, '#232a44'], [0.7, '#141a2e'], [1, '#0d1020']], y / GROUND, x, y)
  })
}

const leafSprite = (colors) =>
  [0, 1, 2, 3].map((frame) =>
    canvas(5, 5, (g) => {
      const [hi, lo] = colors
      if (frame === 0) {
        px(g, 1, 2, hi, 3, 1)
        px(g, 2, 1, hi)
        px(g, 2, 3, lo)
      } else if (frame === 1) {
        px(g, 1, 1, hi, 2, 1)
        px(g, 2, 2, hi, 2, 1)
        px(g, 3, 3, lo)
      } else if (frame === 2) {
        px(g, 2, 1, hi, 1, 3)
        px(g, 1, 2, lo)
      } else {
        px(g, 2, 1, hi, 2, 1)
        px(g, 1, 2, hi, 2, 1)
        px(g, 1, 3, lo)
      }
    }),
  )

export const GOLDEN_FALL = {
  id: 'goldenfall',
  title: 'The Golden Fall',
  size: [W, H],
  help: '← → or the mouse to move the basket · catch the gold, let the crimson fall, dodge the acorns',
  fieldNote: 'The gold was in the leaves all summer. It shows when the green fades.',
  sounds: ['leaf', 'knock'],

  create({ sound, finish, day = 'today', place = 'clearing_7', traces = null, storage, now = () => Date.now(), rng = Math.random }) {
    const back = backdrop()
    const sprites = { gold: leafSprite(['#e2b93f', '#8a6d22']), crimson: leafSprite(['#b2452c', '#5c2016']) }
    let tally = 0
    traces?.tally('goldenfall', place).then((n) => (tally = n ?? 0))
    let s
    let fall

    function reset() {
      fall = sharedClock({ day, place, game: 'goldenfall', period: 0.2, now })
      s = {
        t: 0,
        x: 80,
        score: 0,
        caught: 0,
        streak: 0,
        best: 0,
        items: [],
        puffs: [],
        over: false,
        started: false,
        haunt: rng() < 0.4 ? 18 + rng() * 30 : null, // when (if) a leaf falls up this round
        upLeaf: null,
        message: '',
      }
    }
    reset()

    const mult = () => Math.min(5, 1 + Math.floor(s.streak / 8))
    // the wind: shared too, so everyone's leaves drift alike
    const wind = (t) => {
      const slot = Math.floor(t / 9)
      const r = seeded(day, place, 'wind', slot)
      const strength = (r() - 0.5) * 2 * (r() < 0.6 ? 14 : 4)
      const k = (t / 9) % 1
      return strength * Math.sin(Math.PI * k)
    }

    function spawn({ rand, at }) {
      if (rand() > 0.85) return // a lull
      const u = rand()
      const type = u < 0.68 ? 'gold' : u < 0.88 ? 'crimson' : 'acorn'
      const keep = rand()
      const density = 0.45 + 0.5 * clamp(s.t / ROUND, 0, 1) // the fall gets heavier as your round goes
      if (keep > density) return
      const item = {
        type,
        x: 8 + rand() * 144,
        y: 18 + rand() * 8,
        vy: type === 'acorn' ? 38 + rand() * 14 : 14 + rand() * 10,
        sway: type === 'acorn' ? 0 : 3 + rand() * 6,
        phase: rand() * 6.28,
        freq: 1.5 + rand() * 1.5,
        age: 0,
      }
      advance(item, at)
      s.items.push(item)
    }

    function advance(item, dt) {
      item.age += dt
      item.y += item.vy * dt
      item.x += wind(now() / 1000) * dt * (item.type === 'acorn' ? 0.3 : 1)
    }

    const itemX = (item) => item.x + Math.sin(item.phase + item.age * item.freq) * item.sway

    function catchIt(item) {
      if (item.type === 'gold') {
        s.caught += 1
        s.streak += 1
        s.best = Math.max(s.best, s.streak)
        s.score += mult()
        sound.play('leaf', { volume: 0.22, rate: 1.3 + rng() * 0.4 })
        if (s.streak % 8 === 0) sound.chime(note(Math.min(12, s.streak / 8 + 4)), { volume: 0.07, duration: 0.6 })
      } else if (item.type === 'crimson') {
        s.streak = 0
        s.score = Math.max(0, s.score - 2)
        sound.play('leaf', { volume: 0.3, rate: 0.7 })
      } else {
        s.streak = 0
        const lost = Math.min(3, s.caught)
        s.caught -= lost
        s.score = Math.max(0, s.score - 3)
        sound.play('knock', { volume: 0.5, rate: 1.4 })
        for (let i = 0; i < lost; i += 1) s.puffs.push({ x: s.x + (i - 1) * 4, y: GROUND - 4, vx: (i - 1) * 18, vy: -30, t: 0 })
      }
      s.puffs.push({ x: itemX(item), y: GROUND - 2, t: 0, ring: item.type })
    }

    function end() {
      s.over = true
      s.message = s.caught ? `${s.caught} gold leaves, a best streak of ${s.best}.` : 'Not a leaf caught.'
      const total = deviceCount('goldenfall-leaves', s.caught, storage)
      if (s.caught) traces?.addTally('goldenfall', place, s.caught).then((n) => n != null && (tally = n))
      finish({ score: s.score, keepsake: { caught: s.caught, total }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (!s.started) {
          fall.poll() // the fall goes on without you
          if (input.pressed || input.left || input.right || input.pointer?.active) s.started = true
          return
        }
        s.t += dt
        if (input.pointer) s.x += clamp(input.pointer.x - s.x, -110 * dt, 110 * dt)
        s.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 95 * dt
        s.x = clamp(s.x, 8, W - 8)
        for (const slot of fall.poll()) spawn(slot)
        for (let i = s.items.length - 1; i >= 0; i -= 1) {
          const item = s.items[i]
          advance(item, dt)
          if (!item.done && item.y >= GROUND - 6 && item.y <= GROUND - 1 && Math.abs(itemX(item) - s.x) < 8) {
            item.done = true
            catchIt(item)
            s.items.splice(i, 1)
          } else if (item.y > GROUND + 2) {
            if (item.type === 'gold' && s.streak > 0) s.streak = 0 // a gold leaf missed
            s.items.splice(i, 1)
          }
        }
        if (s.haunt != null && s.t > s.haunt && !s.upLeaf) s.upLeaf = { x: 20 + rng() * 120, y: GROUND, age: 0 }
        if (s.upLeaf) {
          s.upLeaf.age += dt
          s.upLeaf.y -= 12 * dt
          if (s.upLeaf.y < 10) s.haunt = null
        }
        s.puffs = s.puffs.filter((p) => {
          p.t += dt
          if (p.vx !== undefined) {
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.vy += 80 * dt
          }
          return p.t < 0.8
        })
        if (s.t >= ROUND) end()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const lit = Math.min(LANTERNS, Math.floor(tally / PER_LANTERN))
        LANTERN_SPOTS.forEach(([x, y], i) => {
          px(g, x, y - 3, '#3a2a20', 1, 3)
          if (i < lit) {
            glow(g, x, y + 1, 6, [255, 200, 110], 0.8)
            px(g, x - 1, y, '#ffd99a', 3, 3)
            px(g, x, y + 1, Math.floor(time * 7 + i) % 3 ? '#fff3c4' : '#ffb35a')
          } else {
            px(g, x - 1, y, '#2e2830', 3, 3)
          }
        })
        for (const item of s.items) {
          const x = Math.round(itemX(item))
          const y = Math.round(item.y)
          if (item.type === 'acorn') {
            px(g, x - 1, y - 2, '#5a3d1f', 3, 1)
            px(g, x - 1, y - 1, '#a0703a', 3, 3)
            px(g, x, y + 2, '#6b4a26')
          } else {
            const frame = Math.floor(item.age * item.freq * 2 + item.phase) & 3
            g.drawImage(sprites[item.type][frame], x - 2, y - 2)
          }
        }
        if (s.upLeaf) {
          const a = s.upLeaf
          const frame = Math.floor(a.age * 3) & 3
          g.globalAlpha = 0.75
          g.drawImage(sprites.gold[frame], Math.round(a.x + Math.sin(a.age * 2) * 5) - 2, Math.round(a.y) - 2)
          g.globalAlpha = 1
        }
        // the basket, glowing with your streak
        const bx = Math.round(s.x)
        if (mult() > 1) glow(g, bx, GROUND - 3, 6 + mult() * 2, [255, 210, 120], 0.3 + mult() * 0.15)
        px(g, bx - 7, GROUND - 5, '#6b4a26', 14, 1)
        px(g, bx - 6, GROUND - 4, '#8a6236', 12, 3)
        px(g, bx - 5, GROUND - 1, '#6b4a26', 10, 1)
        for (let i = -5; i <= 5; i += 2) px(g, bx + i, GROUND - 4, '#5a3d1f', 1, 3)
        const heap = Math.min(4, Math.floor(s.caught / 10))
        if (heap) px(g, bx - 4, GROUND - 5 - Math.min(2, heap / 2), '#e2b93f', 8, Math.ceil(heap / 2))
        for (const p of s.puffs) {
          if (p.ring) {
            const d = Math.round(p.t * 10)
            const c = p.ring === 'gold' ? '#ffe7a8' : p.ring === 'crimson' ? '#b2452c' : '#a0703a'
            for (const [dx, dy] of [[d, 0], [-d, 0], [0, -d]]) px(g, p.x + dx, p.y + dy, c)
          } else {
            g.drawImage(sprites.gold[Math.floor(p.t * 8) & 3], Math.round(p.x) - 2, Math.round(p.y) - 2)
          }
        }
        // the round's time, as a thread of gold along the top
        const left = 1 - clamp(s.t / ROUND, 0, 1)
        px(g, 2, 2, '#3a2a14', W - 4, 1)
        px(g, 2, 2, '#e2b93f', Math.round((W - 4) * left), 1)
        if (!s.started) disc(g, 80, 70, 1, Math.floor(time * 2) % 2 ? '#ffe7a8' : '#8a6d22')
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? `Move to begin. Tonight the elder has ${Math.min(LANTERNS, Math.floor(tally / PER_LANTERN))} of ${LANTERNS} lanterns lit.`
            : mult() > 1
              ? `streak ${s.streak} · ×${mult()}`
              : `${Math.ceil(ROUND - s.t)}s`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {},
    }
  },

  /** The keepsake: a pressed gold leaf for every hundred you've ever caught. */
  drawKeepsake(g, { caught = 0, total = 0 }) {
    const n = clamp(Math.floor(total / 100), caught ? 1 : 0, 12)
    for (let i = 0; i < n; i += 1) {
      const cx = 8 + (i % 6) * 11
      const cy = 12 + Math.floor(i / 6) * 22
      const r = seeded('leaf', i)
      const tilt = (r() - 0.5) * 0.8
      for (let y = -7; y <= 7; y += 1) {
        const half = Math.round(Math.sin(((y + 7) / 14) * Math.PI) * 4)
        for (let x = -half; x <= half; x += 1) {
          const xx = Math.round(cx + x + y * tilt)
          g.fillStyle = x === 0 ? '#8a6d22' : (x + y) % 3 === 0 ? '#c9a03a' : '#e2b93f'
          g.fillRect(xx, cy + y, 1, 1)
        }
      }
      g.fillStyle = '#6b4a26'
      g.fillRect(Math.round(cx + 8 * tilt), cy + 8, 1, 2)
    }
  },
}
