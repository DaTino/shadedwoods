/**
 * The Golden Fall (Elder Boughhall). The wind shakes the elder and its leaves spiral down: slide
 * your basket under the gold ones, let the crimson ones fall, and dodge the acorns. Unbroken catches
 * build a streak, and the basket glows brighter with it.
 *
 * It falls in levels. Each lets down so many gold leaves, and you need to catch enough of them to go
 * on. A crimson leaf in the basket spoils one gold, and an acorn knocks up to three out. Each level
 * the fall is heavier and more of it crimson, and from the fourth, acorns come down too. Clear all
 * ten and the elder is bare.
 *
 * Together: today's levels fall the same for everyone, and every gold leaf caught tonight counts
 * toward the elder's lanterns, lit for everyone.
 * The haunting: now and then, one leaf falls up. Only you see it.
 */
import { banded, canvas, clamp, deviceCount, disc, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const GROUND = 110
export const LEVELS = 10
const BREATH = 1.6 // a pause before each level's leaves begin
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

/** Level n (1-10): how many gold leaves fall, how many you need, and what else comes down with them. */
export function levelOf(n) {
  const gold = 14 + 2 * (n - 1)
  return {
    n,
    gold,
    need: Math.round(gold * (0.6 + 0.018 * (n - 1))),
    crimson: 0.12 + 0.04 * (n - 1), // shares of everything that falls
    acorns: n >= 4 ? 0.05 + 0.02 * (n - 4) : 0,
    every: 0.85 - 0.055 * (n - 1), // seconds from one thing falling to the next, on average
    speed: 1 + 0.07 * (n - 1),
    wind: 0.6 + 0.08 * (n - 1),
  }
}

/** Everything that falls in level n, and when: the same for everyone today. */
export function fallFor(day, n) {
  const level = levelOf(n)
  const rand = seeded(day, 'goldenfall', n)
  const total = Math.round(level.gold / (1 - level.crimson - level.acorns))
  const acorns = Math.round(total * level.acorns)
  const types = [...Array(level.gold).fill('gold'), ...Array(acorns).fill('acorn'), ...Array(total - level.gold - acorns).fill('crimson')]
  for (let i = types.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    ;[types[i], types[j]] = [types[j], types[i]]
  }
  let at = 0
  return types.map((type) => {
    at += level.every * (0.4 + rand() * 1.2)
    const acorn = type === 'acorn'
    return {
      type,
      at,
      x: 8 + rand() * 144,
      y: 18 + rand() * 8,
      vy: (acorn ? 38 + rand() * 14 : 14 + rand() * 10) * level.speed,
      sway: acorn ? 0 : 3 + rand() * 6,
      phase: rand() * 6.28,
      freq: 1.5 + rand() * 1.5,
    }
  })
}

export const GOLDEN_FALL = {
  id: 'goldenfall',
  title: 'The Golden Fall',
  size: [W, H],
  help: '← → or the mouse to move the basket · catch enough gold to clear each level · let the crimson fall, dodge the acorns',
  fieldNote: 'The gold was in the leaves all summer. It shows when the green fades.',
  sounds: ['leaf', 'knock'],

  create({ sound, finish, day = 'today', place = 'clearing_7', traces = null, storage, rng = Math.random }) {
    const back = backdrop()
    const sprites = { gold: leafSprite(['#e2b93f', '#8a6d22']), crimson: leafSprite(['#b2452c', '#5c2016']) }
    let tally = 0
    traces?.tally('goldenfall', place).then((n) => (tally = n ?? 0))
    let s

    function begin(n) {
      s.level = n
      s.lt = -BREATH
      s.queue = fallFor(day, n)
      s.next = 0
      s.caught = 0
    }

    function reset() {
      s = {
        t: 0,
        x: 80,
        score: 0,
        total: 0, // gold leaves caught in all the levels
        streak: 0,
        best: 0,
        items: [],
        puffs: [],
        over: false,
        started: false,
        haunt: rng() < 0.4 ? 18 + rng() * 40 : null, // when (if) a leaf falls up this round
        upLeaf: null,
        message: '',
      }
      begin(1)
    }
    reset()

    const level = () => levelOf(s.level)
    const mult = () => Math.min(5, 1 + Math.floor(s.streak / 8))
    // the wind gusts and drops, the same for everyone in a level
    const wind = (t) => {
      const slot = Math.floor(t / 9)
      const r = seeded(day, 'goldenfall', 'wind', s.level, slot)
      const strength = (r() - 0.5) * 2 * (r() < 0.6 ? 14 : 4)
      return strength * Math.sin(Math.PI * ((t / 9) % 1)) * level().wind
    }
    /** Gold leaves that could still be caught this level: yet to fall, or falling. */
    const goldLeft = () => s.items.filter((i) => i.type === 'gold').length + s.queue.slice(s.next).filter((i) => i.type === 'gold').length

    function advance(item, dt) {
      item.age += dt
      item.y += item.vy * dt
      item.x += wind(Math.max(0, s.lt)) * dt * (item.type === 'acorn' ? 0.3 : 1)
    }

    const itemX = (item) => item.x + Math.sin(item.phase + item.age * item.freq) * item.sway

    /** Gold knocked out of the basket, tumbling away. */
    function spill(n) {
      const lost = Math.min(n, s.caught)
      s.caught -= lost
      s.total -= lost
      for (let i = 0; i < lost; i += 1) s.puffs.push({ x: s.x + (i - 1) * 4, y: GROUND - 4, vx: (i - (lost - 1) / 2) * 18, vy: -30, t: 0 })
    }

    function catchIt(item) {
      if (item.type === 'gold') {
        s.caught += 1
        s.total += 1
        s.streak += 1
        s.best = Math.max(s.best, s.streak)
        s.score += mult()
        sound.play('leaf', { volume: 0.22, rate: 1.3 + rng() * 0.4 })
        if (s.streak % 8 === 0) sound.chime(note(Math.min(12, s.streak / 8 + 4)), { volume: 0.07, duration: 0.6 })
        if (s.caught === level().need) sound.chime(note(7), { volume: 0.08, duration: 0.9 }) // enough to go on
      } else if (item.type === 'crimson') {
        s.streak = 0
        spill(1) // a crimson leaf spoils one gold
        sound.play('leaf', { volume: 0.3, rate: 0.7 })
      } else {
        s.streak = 0
        spill(3)
        s.score = Math.max(0, s.score - 3)
        sound.play('knock', { volume: 0.5, rate: 1.4 })
      }
      s.puffs.push({ x: itemX(item), y: GROUND - 2, t: 0, ring: item.type })
    }

    function cleared() {
      s.score += 10 * s.level
      if (s.level >= LEVELS) {
        s.score += 100
        return end(true)
      }
      sound.chime(note(5 + s.level), { volume: 0.08, duration: 1.2 })
      begin(s.level + 1)
    }

    function end(bare) {
      s.over = true
      const { need } = level()
      s.message = bare
        ? `The elder is bare. ${s.total} gold leaves, and a best streak of ${s.best}.`
        : `Level ${s.level}: ${s.caught} of the ${need} gold leaves you needed.`
      const total = deviceCount('goldenfall-leaves', s.total, storage)
      if (s.total) traces?.addTally('goldenfall', place, s.total).then((n) => n != null && (tally = n))
      finish({ score: s.score, keepsake: { caught: s.total, total, level: s.level, bare }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (!s.started) {
          if (input.pressed || input.left || input.right || input.pointer?.active) s.started = true
          return
        }
        s.t += dt
        s.lt += dt
        if (input.pointer) s.x += clamp(input.pointer.x - s.x, -110 * dt, 110 * dt)
        s.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 95 * dt
        s.x = clamp(s.x, 8, W - 8)
        while (s.next < s.queue.length && s.queue[s.next].at <= s.lt) s.items.push({ ...s.queue[s.next++], age: 0 })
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
        if (s.caught + goldLeft() < level().need) return end(false) // too few left to catch
        if (s.next >= s.queue.length && !s.items.length) cleared()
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
        const heap = Math.min(4, Math.floor(s.caught / 5))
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
        // along the top, this level's gold leaves: caught, still to come, and lost; a mark at how many you need
        const { gold, need } = level()
        const left = goldLeft()
        const step = (W - 4) / gold
        g.globalAlpha = 0.85
        px(g, 0, 0, W, 10, '#0e0b06')
        g.globalAlpha = 1
        px(g, 0, 10, W, 1, '#3a2a14')
        for (let i = 0; i < gold; i += 1) {
          const color = i < s.caught ? '#f0c848' : i < s.caught + left ? '#6a5524' : '#5a1e12'
          px(g, Math.round(2 + i * step), 2, color, Math.max(1, Math.floor(step) - 1), 3)
        }
        const mark = Math.round(2 + need * step) - 1
        px(g, mark, 1, s.caught >= need ? '#fff3c4' : '#c9a03a', 1, 5)
        // and the levels, as small leaves under it
        for (let i = 0; i < LEVELS; i += 1) {
          px(g, 2 + i * 4, 7, i < s.level - 1 ? '#e2b93f' : i === s.level - 1 ? '#fff3c4' : '#3a2e1a', 2, 2)
        }
        if (!s.started) disc(g, 80, 70, 1, Math.floor(time * 2) % 2 ? '#ffe7a8' : '#8a6d22')
      },

      status: () => {
        const { n, gold, need } = level()
        return {
          score: s.score,
          over: s.over,
          message: s.over
            ? s.message
            : !s.started
              ? `Move to begin. Tonight the elder has ${Math.min(LANTERNS, Math.floor(tally / PER_LANTERN))} of ${LANTERNS} lanterns lit.`
              : s.lt < 0
                ? `Level ${n} of ${LEVELS}: catch ${need} of ${gold} gold leaves.${n === 4 ? ' Acorns fall now too.' : ''}`
                : `Level ${n} · ${s.caught} of ${need}${mult() > 1 ? ` · streak ×${mult()}` : ''}`,
        }
      },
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
