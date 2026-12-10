/**
 * The Bramble Run (Bramble Edge). You're a wren in a bramble thicket, a maze grown from the day's
 * seed (so everyone runs the same maze today). Eat the last berries along the runs while four wisps
 * hunt you through the thorns, each in its own way: one follows, one cuts you off, one wanders, one
 * waits. Eat a glowing rose hip and for a few seconds they flee from you.
 *
 * The haunting: when the last berry's gone, the lantern in the brambles goes out, and the wisps
 * stop where they are, and wait.
 */
import { banded, canvas, clamp, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const CW = 9 // maze cells across
const CH = 6
const TW = CW * 2 + 1 // tiles across (19)
const TH = CH * 2 + 1 // (13)
const T = 8 // pixels per tile
const X0 = 4
const Y0 = 13
const HOME = [9, 6] // the lantern, where the wisps begin
const START = [9, 11]
const HIPS = [[1, 1], [17, 1], [1, 11], [17, 11]]
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const LIVES = 3

/** Today's thicket: 0 = a run, 1 = brambles. A maze with its dead ends opened into loops. */
export function growThicket(day) {
  const rand = seeded(day, 'bramble')
  const tiles = Array.from({ length: TH }, () => Array(TW).fill(1))
  const seen = Array.from({ length: CH }, () => Array(CW).fill(false))
  const stack = [[4, 5]]
  seen[5][4] = true
  tiles[11][9] = 0
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1]
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < CW && y < CH && !seen[y][x])
    if (!next.length) {
      stack.pop()
      continue
    }
    const [x, y, dx, dy] = next[Math.floor(rand() * next.length)]
    seen[y][x] = true
    tiles[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = 0
    tiles[y * 2 + 1][x * 2 + 1] = 0
    stack.push([x, y])
  }
  // braid: open every dead end into a loop, so there's always another way round
  for (let cy = 0; cy < CH; cy += 1) {
    for (let cx = 0; cx < CW; cx += 1) {
      const tx = cx * 2 + 1
      const ty = cy * 2 + 1
      const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => tiles[ty + dy][tx + dx] === 1)
      if (walls.length < 3) continue
      const inner = walls.filter(([dx, dy]) => tx + dx * 2 > 0 && tx + dx * 2 < TW - 1 && ty + dy * 2 > 0 && ty + dy * 2 < TH - 1)
      const [dx, dy] = inner[Math.floor(rand() * inner.length)]
      tiles[ty + dy][tx + dx] = 0
    }
  }
  // the lantern's nook between the two middle cells
  tiles[HOME[1]][HOME[0]] = 0
  return tiles
}

const open = (tiles, x, y) => x >= 0 && y >= 0 && x < TW && y < TH && tiles[y][x] === 0

function paintThicket(tiles, day) {
  const rand = seeded(day, 'bramble-paint')
  const thorns = Array.from({ length: 220 }, () => [Math.floor(rand() * W), Math.floor(rand() * H)])
  const base = paint(W, H, (x, y) => {
    const tx = Math.floor((x - X0) / T)
    const ty = Math.floor((y - Y0) / T)
    const wall = tx < 0 || ty < 0 || tx >= TW || ty >= TH || tiles[ty][tx] === 1
    if (wall) {
      // the edge of the thicket, where it meets a run, catches a little light
      const lx = (x - X0) % T
      const ly = (y - Y0) % T
      const run = (dx, dy) => open(tiles, tx + dx, ty + dy)
      if ((lx === 0 && run(-1, 0)) || (lx === T - 1 && run(1, 0)) || (ly === 0 && run(0, -1)) || (ly === T - 1 && run(0, 1))) {
        return (x + y) % 2 ? [92, 52, 72] : [70, 40, 58]
      }
      return banded([[0, '#2a1626'], [0.5, '#1c1420'], [1, '#0e0a10']], ((x * 13 + y * 7) % 17) / 17, x, y, { spread: 0.6 })
    }
    return banded([[0, '#1a1412'], [1, '#100c0c']], ((x + y) % 9) / 9, x, y, { spread: 0.4 })
  })
  return canvas(W, H, (g) => {
    g.drawImage(base, 0, 0)
    // canes and thorns over the brambles
    for (const [x, y] of thorns) {
      const tx = Math.floor((x - X0) / T)
      const ty = Math.floor((y - Y0) / T)
      if (tx >= 0 && ty >= 0 && tx < TW && ty < TH && tiles[ty][tx] === 0) continue
      px(g, x, y, (x + y) % 3 ? '#4a2a3e' : '#6b3a4a')
      px(g, x + 1, y - 1, '#2a1626')
    }
    g.fillStyle = '#2e1e2a'
    g.fillRect(0, 0, W, Y0 - 1)
  })
}

export const BRAMBLE_RUN = {
  id: 'bramble',
  title: 'The Bramble Run',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows (or WASD, or tap where to go) to run the brambles · eat every berry · a rose hip turns the wisps',
  fieldNote: 'Wrens are small enough to live in the brambles all winter, and loud enough to fill them.',
  sounds: ['leaf'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const tiles = growThicket(day)
    const back = paintThicket(tiles, day)
    let s

    function fill() {
      const berries = new Set()
      for (let y = 0; y < TH; y += 1) {
        for (let x = 0; x < TW; x += 1) {
          if (!open(tiles, x, y)) continue
          if ((x === HOME[0] && y === HOME[1]) || (x === START[0] && y === START[1])) continue
          if (HIPS.some(([hx, hy]) => hx === x && hy === y)) continue
          berries.add(y * TW + x)
        }
      }
      return berries
    }

    const WISPS = [
      { name: 'follows', color: [220, 230, 255], hex: '#dce6ff', post: [17, 1] },
      { name: 'cuts', color: [210, 150, 255], hex: '#d296ff', post: [1, 1] },
      { name: 'wanders', color: [150, 255, 190], hex: '#96ffbe', post: [17, 11] },
      { name: 'waits', color: [255, 200, 120], hex: '#ffc878', post: [1, 11] },
    ]

    function place() {
      s.wren = { x: START[0], y: START[1], dir: null, p: 0, want: null, facing: 1 }
      s.wisps = WISPS.map((w, i) => ({ ...w, x: HOME[0], y: HOME[1], dir: null, p: 0, release: 2 + i * 2.5, gone: 0 }))
      s.scared = 0
      s.chain = 0
    }

    function reset() {
      s = { t: 0, level: 1, score: 0, lives: LIVES, berries: fill(), hips: new Set(HIPS.map(([x, y]) => y * TW + x)), visited: new Set(), over: false, started: false, pause: 0, dark: 0, message: '', puffs: [] }
      place()
    }
    reset()

    const wrenSpeed = () => 5.2 + Math.min(1.2, (s.level - 1) * 0.15)
    const wispSpeed = () => 4.4 + Math.min(1.6, (s.level - 1) * 0.3)
    const scaredFor = () => Math.max(2.5, 6 - (s.level - 1) * 0.6)
    const mode = () => (s.t % 20 < 5 ? 'scatter' : 'chase') // now and then they draw back to their corners
    const at = (e) => ({ x: e.x + (e.dir ? e.dir[0] * e.p : 0), y: e.y + (e.dir ? e.dir[1] * e.p : 0) })

    function arrive(e) {
      e.x += e.dir[0]
      e.y += e.dir[1]
      e.p -= 1
    }

    function moveWren(dist) {
      const w = s.wren
      if (w.want && w.dir && w.want[0] === -w.dir[0] && w.want[1] === -w.dir[1]) {
        // turn straight round, mid-run
        w.x += w.dir[0]
        w.y += w.dir[1]
        w.p = 1 - w.p
        w.dir = w.want
      }
      if (!w.dir) {
        if (w.want && open(tiles, w.x + w.want[0], w.y + w.want[1])) w.dir = w.want
        else return
      }
      w.p += dist
      if (w.p >= 1) {
        arrive(w)
        reach(w.x, w.y)
        if (w.want && open(tiles, w.x + w.want[0], w.y + w.want[1])) w.dir = w.want
        else if (!open(tiles, w.x + w.dir[0], w.y + w.dir[1])) {
          w.dir = null
          w.p = 0
        }
      }
      if (w.dir && w.dir[0]) w.facing = w.dir[0]
    }

    function reach(x, y) {
      const k = y * TW + x
      s.visited.add(k)
      if (s.berries.delete(k)) {
        s.score += 1
        if (s.berries.size % 4 === 0) sound.chime(note(8 + (s.berries.size % 3)), { volume: 0.035, duration: 0.18 })
      }
      if (s.hips.delete(k)) {
        s.score += 10
        s.scared = scaredFor()
        s.chain = 0
        for (const wisp of s.wisps) {
          if (!wisp.dir || wisp.gone > 0) continue
          // they turn and run
          wisp.x += wisp.dir[0]
          wisp.y += wisp.dir[1]
          wisp.p = 1 - wisp.p
          wisp.dir = [-wisp.dir[0], -wisp.dir[1]]
        }
        sound.chime(note(3), { volume: 0.08, duration: 0.8 })
      }
      if (!s.berries.size && !s.hips.size) cleared()
    }

    function targetFor(wisp) {
      const w = s.wren
      if (mode() === 'scatter') return wisp.post
      if (wisp.name === 'follows') return [w.x, w.y]
      if (wisp.name === 'cuts') {
        const d = w.dir || [w.facing, 0]
        return [w.x + d[0] * 4, w.y + d[1] * 4]
      }
      if (wisp.name === 'waits') return Math.abs(wisp.x - w.x) + Math.abs(wisp.y - w.y) < 7 ? [w.x, w.y] : wisp.post
      return null // wanders
    }

    function chooseFor(wisp) {
      const options = Object.values(DIRS).filter(([dx, dy]) => open(tiles, wisp.x + dx, wisp.y + dy))
      const forward = options.filter((d) => !wisp.dir || d[0] !== -wisp.dir[0] || d[1] !== -wisp.dir[1])
      const pool = forward.length ? forward : options
      if (!pool.length) return null
      const target = s.scared > 0 ? null : targetFor(wisp)
      if (!target) return pool[Math.floor(rng() * pool.length)]
      let best = pool[0]
      let bestD = Infinity
      for (const d of pool) {
        const dd = Math.hypot(wisp.x + d[0] - target[0], wisp.y + d[1] - target[1])
        if (dd < bestD) [best, bestD] = [d, dd]
      }
      return best
    }

    function moveWisp(wisp, dist) {
      if (!wisp.dir) {
        wisp.dir = chooseFor(wisp)
        if (!wisp.dir) return
      }
      wisp.p += dist
      if (wisp.p >= 1) {
        arrive(wisp)
        wisp.dir = chooseFor(wisp)
        if (!wisp.dir) wisp.p = 0
      }
    }

    function caught() {
      s.lives -= 1
      sound.play('leaf', { volume: 0.5, rate: 0.6 })
      s.puffs.push({ ...at(s.wren), t: 0, color: '#c9a37a' })
      if (s.lives <= 0) return end()
      s.pause = 1.2
      place()
    }

    function cleared() {
      s.dark = 2.6 // the haunting: the lantern goes out, and the wisps stop, and wait
      s.score += 50 * s.level
      sound.chime(note(0, 196), { volume: 0.07, duration: 2.2 })
    }

    function end() {
      s.over = true
      s.message = s.level > 1 ? `Caught at last, in the brambles of round ${s.level}.` : 'Caught in the brambles.'
      const bits = Array.from({ length: Math.ceil((TW * TH) / 4) }, (_, i) => {
        let v = 0
        for (let b = 0; b < 4; b += 1) if (s.visited.has(i * 4 + b)) v |= 1 << b
        return v.toString(16)
      }).join('')
      finish({ score: s.score, keepsake: { day, route: bits }, message: s.message })
    }

    function steer(input) {
      for (const [name, d] of Object.entries(DIRS)) if (input.taps.has(name) || input[name]) s.wren.want = d
      const tap = input.pressed && input.pointer
      if (tap) {
        const w = at(s.wren)
        const dx = tap.x - (X0 + w.x * T + T / 2)
        const dy = tap.y - (Y0 + w.y * T + T / 2)
        if (Math.abs(dx) + Math.abs(dy) > 3) s.wren.want = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]
      }
    }

    return {
      update(dt, input) {
        if (s.over) return
        steer(input)
        if (!s.started) {
          if (s.wren.want) s.started = true
          else return
        }
        s.puffs = s.puffs.filter((p) => (p.t += dt) < 0.6)
        if (s.dark > 0) {
          s.dark -= dt
          if (s.dark <= 0) {
            s.level += 1
            s.berries = fill()
            s.hips = new Set(HIPS.map(([x, y]) => y * TW + x))
            place()
          }
          return
        }
        if (s.pause > 0) {
          s.pause -= dt
          return
        }
        s.t += dt
        s.scared = Math.max(0, s.scared - dt)
        moveWren(wrenSpeed() * dt)
        if (s.dark > 0) return
        for (const wisp of s.wisps) {
          if (wisp.gone > 0) {
            wisp.gone -= dt
            continue
          }
          if (wisp.release > 0) {
            wisp.release -= dt
            continue
          }
          moveWisp(wisp, (s.scared > 0 ? 2.8 : wispSpeed()) * dt)
          const a = at(wisp)
          const b = at(s.wren)
          if (Math.hypot(a.x - b.x, a.y - b.y) < 0.6) {
            if (s.scared > 0) {
              s.chain += 1
              s.score += 20 * 2 ** (s.chain - 1)
              s.puffs.push({ ...a, t: 0, color: wisp.hex })
              sound.chime(note(4 + s.chain * 2), { volume: 0.08, duration: 0.5 })
              Object.assign(wisp, { x: HOME[0], y: HOME[1], dir: null, p: 0, gone: 3 })
            } else {
              return caught()
            }
          }
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const tx = (x) => X0 + x * T + T / 2
        const ty = (y) => Y0 + y * T + T / 2
        // the lantern in the brambles (out, after the last berry)
        const lit = s.dark <= 0
        if (lit) glow(g, tx(HOME[0]), ty(HOME[1]), 14, [255, 190, 100], 0.7)
        px(g, tx(HOME[0]), ty(HOME[1]) - 5, '#3a2a20', 1, 2)
        px(g, tx(HOME[0]) - 1, ty(HOME[1]) - 3, lit ? '#ffd99a' : '#2e2830', 3, 4)
        if (lit) px(g, tx(HOME[0]), ty(HOME[1]) - 2, Math.floor(time * 7) % 3 ? '#fff3c4' : '#ffb35a')
        for (const k of s.berries) {
          const x = tx(k % TW)
          const y = ty(Math.floor(k / TW))
          px(g, x - 1, y - 1, '#4a1838', 2, 2)
          px(g, x - 1, y - 1, '#c0508a')
        }
        for (const k of s.hips) {
          const x = tx(k % TW)
          const y = ty(Math.floor(k / TW))
          glow(g, x, y, 5 + Math.sin(time * 5) * 1.5, [255, 110, 60], 0.7)
          px(g, x - 1, y - 1, '#e0502a', 3, 3)
          px(g, x - 1, y - 1, '#ffb090')
        }
        for (const wisp of s.wisps) {
          if (wisp.gone > 0) continue
          const a = at(wisp)
          const x = tx(a.x)
          const y = ty(a.y) + Math.round(Math.sin(time * 4 + wisp.post[0]) * 1)
          const scared = s.scared > 0
          const flicker = scared && s.scared < 1.5 && Math.floor(time * 8) % 2
          const color = scared ? (flicker ? [230, 230, 255] : [90, 120, 255]) : wisp.color
          const frozen = s.dark > 0
          glow(g, x, y, frozen ? 4 : 6, color, frozen ? 0.4 : 0.8)
          px(g, x - 1, y - 2, `rgb(${color.join(',')})`, 3, 4)
          px(g, x - 2, y - 1, `rgb(${color.join(',')})`, 5, 2)
          if (!scared) {
            px(g, x - 1, y - 1, '#1a1020')
            px(g, x + 1, y - 1, '#1a1020')
          }
        }
        // the wren
        if (!(s.pause > 0 && Math.floor(time * 10) % 2)) {
          const a = at(s.wren)
          const x = tx(a.x)
          const y = ty(a.y)
          const f = s.wren.facing
          px(g, x - 2, y - 1, '#8a5a32', 4, 3)
          px(g, x - 1 * f + (f > 0 ? -1 : 1), y - 3, '#6b4426', 1, 2) // the cocked tail
          px(g, x + (f > 0 ? 2 : -3), y - 1, '#a87a4a', 1, 2) // head
          px(g, x + (f > 0 ? 3 : -4), y, '#e0c090') // beak
          px(g, x - 1, y, '#c9a37a', 2, 1)
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 12)
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) px(g, tx(p.x) + dx, ty(p.y) + dy, p.color)
        }
        // lives, and the round
        for (let i = 0; i < LIVES; i += 1) px(g, 4 + i * 6, 5, i < s.lives ? '#a87a4a' : '#3a2a30', 4, 3)
        for (let i = 0; i < Math.min(12, s.level); i += 1) px(g, W - 6 - i * 4, 5, '#c0508a', 2, 2)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? 'Press a direction to begin.'
            : s.dark > 0
              ? 'The lantern has gone out. The wisps are waiting.'
              : s.scared > 0
                ? 'They flee from you!'
                : `${s.berries.size} berries left`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {},
    }
  },

  /** The keepsake: today's maze, inked, with your route through it. */
  drawKeepsake(g, { day = 'today', route = '' }, w, h) {
    const tiles = growThicket(day)
    const k = Math.min(Math.floor(w / TW), Math.floor(h / TH))
    const ox = Math.floor((w - TW * k) / 2)
    const oy = Math.floor((h - TH * k) / 2)
    const visited = (i) => (parseInt(route[Math.floor(i / 4)] || '0', 16) >> (i % 4)) & 1
    for (let y = 0; y < TH; y += 1) {
      for (let x = 0; x < TW; x += 1) {
        if (tiles[y][x] === 1) {
          g.fillStyle = '#3a2414'
          g.fillRect(ox + x * k, oy + y * k, k, k)
        } else if (visited(y * TW + x)) {
          g.fillStyle = '#9a3a5a'
          g.fillRect(ox + x * k + Math.floor(k / 2) - 1, oy + y * k + Math.floor(k / 2) - 1, clamp(k - 1, 1, 2), clamp(k - 1, 1, 2))
        }
      }
    }
  },
}
