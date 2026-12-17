/**
 * The Bramble Run (Bramble Edge). You're a wren in the brambles, eating the last berries along the
 * runs while four hunters work the thicket, each in its own way: the weasel follows you, the stoat
 * cuts you off, the adder wanders, and the fox lies in wait. Eat a rose hip and the wren sings, loud
 * as wrens are, and for a few seconds the hunters turn tail.
 *
 * Each day grows four thickets from the woods' seed, the same for everyone that day: a blackberry
 * tangle, blackthorn, a holly brake and an ivy-hung hollow. Clear one and the next round is the next
 * thicket, round and round.
 *
 * The haunting: when the last berry's gone, the lantern in the brambles goes out, the hunters stop
 * where they are, and all that shows of them is their eyes, waiting.
 */
import { banded, canvas, clamp, dither, glow, hashString, note, paint, px, rgb, seeded } from './kit.js'

const W = 160
const H = 120
const CW = 9 // maze cells across
const CH = 6
const TW = CW * 2 + 1 // tiles across (19)
const TH = CH * 2 + 1 // (13)
const T = 8 // pixels per tile
const X0 = 4
const Y0 = 13
const HOME = [9, 6] // the lantern's nook, where the hunters begin
const START = [9, 11]
const HIPS = [[1, 1], [17, 1], [1, 11], [17, 11]]
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const LIVES = 3
const ROUND_NAME_SECONDS = 2.5

/** The day's four thickets, in the order the rounds go through them. */
export const THICKETS = [
  {
    name: 'the blackberry tangle',
    leaf: ['#101a0e', '#192814', '#22361b', '#2f4824'],
    cane: '#5c2a40',
    thorn: '#b07080',
    floor: ['#4a3420', '#36261a'],
    litter: ['#5c3a22', '#664628', '#4e3520'],
    berry: { dark: '#1a0a1e', body: '#5a2462', light: '#d8a0e0' },
    decor: 'blackberry',
  },
  {
    name: 'the blackthorn',
    leaf: ['#161410', '#221f18', '#302a20', '#3e3628'],
    cane: '#120c0a',
    thorn: '#9a8e7e',
    floor: ['#62583a', '#4c442e'],
    litter: ['#6e5c36', '#584a2c', '#76643e'],
    berry: { dark: '#0a0e26', body: '#34467e', light: '#c0d0f0' },
    decor: 'sloe',
    across: 0.72, // its runs tend to go across
  },
  {
    name: 'the holly brake',
    leaf: ['#08140e', '#0f2216', '#17321f', '#244a2e'],
    cane: '#2a2618',
    thorn: '#7a9a7a',
    floor: ['#423c38', '#322c2a'],
    litter: ['#4a4440', '#544c46', '#403a36'],
    frost: 0.03,
    berry: { dark: '#2a0608', body: '#b8161e', light: '#ffa8a0' },
    decor: 'holly',
    across: 0.28, // and its up and down
  },
  {
    name: 'the ivy-hung hollow',
    leaf: ['#0e180e', '#162616', '#20381e', '#2c4c28'],
    cane: '#3a2e1e',
    thorn: '#6a5a3e',
    floor: ['#4a4c2c', '#363a20'],
    litter: ['#545a30', '#4a5028', '#5a5630'],
    berry: { dark: '#040408', body: '#1a1a26', light: '#b8bee8' },
    decor: 'ivy',
    loops: 5, // more ways round
  },
]

/** A pixel's own steady randomness, so the thicket is drawn the same way every time: [0, 1). */
function noise(x, y, salt) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 2246822519)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Pick a way on, favouring runs that go across (across near 1) or up and down (near 0). */
function leaning(next, across, rand) {
  const weight = ([, , dx]) => (dx ? across : 1 - across)
  let r = rand() * next.reduce((sum, d) => sum + weight(d), 0)
  for (const d of next) {
    r -= weight(d)
    if (r <= 0) return d
  }
  return next[next.length - 1]
}

/**
 * One of the day's thickets (n: 0-3): 0 = a run, 1 = brambles. A maze with its dead ends opened
 * into loops. The first is the one the day has always grown.
 */
export function growThicket(day, n = 0) {
  const kind = THICKETS[n % THICKETS.length]
  const rand = n === 0 ? seeded(day, 'bramble') : seeded(day, 'bramble', n)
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
    const [x, y, dx, dy] = kind.across == null ? next[Math.floor(rand() * next.length)] : leaning(next, kind.across, rand)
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
  // some thickets are more open: a few more gaps between neighbouring runs
  if (kind.loops) {
    const walls = []
    for (let y = 1; y < TH - 1; y += 1) {
      for (let x = 1; x < TW - 1; x += 1) if (tiles[y][x] === 1 && x % 2 !== y % 2) walls.push([x, y])
    }
    for (let i = 0; i < kind.loops && walls.length; i += 1) {
      const [x, y] = walls.splice(Math.floor(rand() * walls.length), 1)[0]
      tiles[y][x] = 0
    }
  }
  // the lantern's nook between the two middle cells
  tiles[HOME[1]][HOME[0]] = 0
  return tiles
}

const open = (tiles, x, y) => x >= 0 && y >= 0 && x < TW && y < TH && tiles[y][x] === 0
const shade = ([r, g, b], k) => [Math.round(r * k), Math.round(g * k), Math.round(b * k)]

/** The thicket as a picture: leafy hedges over earth runs strewn with fallen leaves. */
function paintThicket(tiles, day, n) {
  const kind = THICKETS[n]
  const salt = hashString(`${day}/bramble/${n}`)
  const leaf = kind.leaf.map(rgb)
  const litter = kind.litter.map(rgb)
  const run = (tx, ty) => open(tiles, tx, ty)
  const earth = (x, y, k) => shade(banded([[0, kind.floor[0]], [1, kind.floor[1]]], noise(x >> 2, y >> 2, salt + 3), x, y, { spread: 0.3 }), k)

  const base = paint(W, H, (x, y) => {
    if (y < Y0 - 1) return null // (the band along the top is drawn below)
    const tx = Math.floor((x - X0) / T)
    const ty = Math.floor((y - Y0) / T)
    const lx = x - X0 - tx * T
    const ly = y - Y0 - ty * T
    const r = noise(x, y, salt)
    if (!run(tx, ty)) {
      // how close this bit of thicket comes to a run
      let edge = 9
      if (run(tx - 1, ty)) edge = Math.min(edge, lx)
      if (run(tx + 1, ty)) edge = Math.min(edge, T - 1 - lx)
      if (run(tx, ty - 1)) edge = Math.min(edge, ly)
      if (run(tx, ty + 1)) edge = Math.min(edge, T - 1 - ly)
      if (edge === 0 && r < 0.4) return earth(x, y, 0.5) // a ragged edge, not a wall
      const clump = noise(x >> 1, y >> 1, salt + 1)
      const lit = run(tx, ty - 1) && ly <= 1 ? 0.3 : run(tx - 1, ty) && lx === 0 ? 0.15 : 0
      const t = clamp(clump * 0.78 + lit + (edge >= 3 ? -0.12 : 0.06) + dither(x, y) * 0.25, 0, 0.999)
      return leaf[Math.floor(t * leaf.length)]
    }
    // a run: earth and fallen leaves, in the thicket's shade along its edges
    let k = 1
    if (!run(tx, ty - 1) && ly < 2) k = ly === 0 ? 0.55 : 0.75
    if (!run(tx - 1, ty) && lx === 0) k = Math.min(k, 0.7)
    const fringe = (ly === 0 && !run(tx, ty - 1)) || (lx === 0 && !run(tx - 1, ty)) || (lx === T - 1 && !run(tx + 1, ty)) || (ly === T - 1 && !run(tx, ty + 1))
    if (fringe && r < 0.3) return leaf[1] // leaves hanging over the run
    if (kind.frost && r > 1 - kind.frost) return shade([156, 168, 188], k)
    const fallen = noise(x >> 1, y, salt + 2)
    if (fallen < 0.03) return shade(litter[Math.floor(fallen / 0.01) % litter.length], k)
    return earth(x, y, k)
  })

  return canvas(W, H, (g) => {
    g.drawImage(base, 0, 0)
    const rand = seeded(day, 'bramble-paint', n)
    const inThicket = (x, y) => y >= Y0 - 1 && !run(Math.floor((x - X0) / T), Math.floor((y - Y0) / T))
    const dot = (x, y, color) => inThicket(x, y) && px(g, x, y, color)
    // canes arching through the thicket, with their thorns
    for (let i = 0; i < 80; i += 1) {
      let x = rand() * W
      let y = Y0 + rand() * (H - Y0)
      const dx = rand() < 0.5 ? 1 : -1
      let dy = -0.95 + rand() * 0.45
      const len = 5 + Math.floor(rand() * 9)
      for (let j = 0; j < len; j += 1) {
        dot(Math.round(x), Math.round(y), kind.cane)
        if (j % 3 === 1) dot(Math.round(x), Math.round(y) - 1, kind.thorn)
        x += dx
        y += dy
        dy += 0.2 // arching over
      }
    }
    // and what grows on it, out of reach
    for (let i = 0; i < 60; i += 1) {
      const x = Math.floor(rand() * W)
      const y = Y0 + Math.floor(rand() * (H - Y0))
      if (!inThicket(x, y) || !inThicket(x + 1, y + 1) || !inThicket(x - 1, y + 1)) continue
      if (kind.decor === 'blackberry') {
        dot(x, y, '#2a0e30')
        dot(x + 1, y, '#3e1646')
        dot(x, y + 1, '#3e1646')
        dot(x + 1, y + 1, '#1a0a1e')
        if (rand() < 0.3) dot(x + 2, y, '#8a2a2a') // one not ripe yet
      } else if (kind.decor === 'sloe') {
        dot(x, y, '#28325e')
        dot(x + 1, y, '#1c2448')
        dot(x, y + 1, '#1c2448')
        dot(x, y - 1, '#7a8aa8') // the bloom on a sloe
      } else if (kind.decor === 'holly') {
        dot(x, y, '#c01a24')
        dot(x + 1, y + 1, '#c01a24')
        dot(x - 1, y + 1, '#3a6a44') // a glossy leaf catching the light
        dot(x - 1, y + 2, '#2e5a38')
      } else {
        dot(x, y, '#121218')
        dot(x + 1, y, '#121218')
        dot(x, y + 1, '#121218')
        dot(x + 2, y + 1, '#5a7a4a') // an ivy leaf's pale vein
      }
    }
    // along the top, a strip of dark earth for the wrens and berries left
    g.fillStyle = '#1a130e'
    g.fillRect(0, 0, W, Y0 - 1)
    g.fillStyle = '#2e2218'
    g.fillRect(0, Y0 - 2, W, 1)
  })
}

// ---------------------------------------------------------------- the creatures, as pixel sprites

/**
 * Draw rows of colour keys ('.' is clear), centred on x with the last row at y, facing left or right.
 * outline: a colour drawn round the whole shape, so it stands off the thicket floor.
 */
function sprite(g, rows, colors, x, y, facing, outline = null) {
  const w = Math.max(...rows.map((r) => r.length))
  const left = Math.round(x) - Math.floor(w / 2)
  const top = Math.round(y) - rows.length + 1
  const each = (fn) =>
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i += 1) if (colors[row[i]]) fn(left + (facing > 0 ? i : w - 1 - i), top + j, colors[row[i]])
    })
  if (outline) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) each((px_, py_) => px(g, px_ + dx, py_ + dy, outline))
  each((px_, py_, c) => px(g, px_, py_, c))
}

const WREN = {
  rows: ['t......', '.t.bbe.', '.bbbbbbk', '..pbbb.', '...l.l.'],
  colors: { t: '#7a4e2a', b: '#b87a42', e: '#fff2cc', k: '#e8c890', p: '#8a5a30', l: '#3a2414' },
  outline: '#140c06',
}
const HUNTER_OUTLINE = '#120a06'

const HUNTER_LOOKS = {
  weasel: {
    rows: ['.......bb.', '..bbbbbkbb', 'tbbbccccbn', '...l...l..'],
    colors: { b: '#a05c2e', c: '#ecd8ac', k: '#120806', n: '#2a1a14', t: '#6a3a1e', l: '#4a2a16' },
  },
  stoat: {
    rows: ['.......ww.', '..wwwwwkww', 'xwwwwwwwwn', '...l...l..'],
    colors: { w: '#eef0f2', k: '#101010', n: '#4a3434', x: '#141414', l: '#9a9aa4' },
  },
  fox: {
    rows: ['........a.a', '........oko', 'ww.ooooooooc', '.wooooooo...', '...l....l...'],
    colors: { o: '#d4702a', w: '#f2eade', a: '#3a1a0a', k: '#140a06', c: '#2a1408', l: '#2a160a' },
  },
  // the adder is drawn from where it has been (see drawAdder)
  adder: { colors: { body: '#8e8862', mark: '#1e1c14', head: '#5e5a40', k: '#e0d060' } },
}

/** A hunter turning tail: gone dark, all but a pale rim and the whites of its eyes. */
const SPOOKED = { body: '#241a2c', eye: '#ffffff', rim: '#e6dcff' }
const spookedLooks = Object.fromEntries(
  Object.entries(HUNTER_LOOKS).map(([kind, look]) => [kind, { ...look, colors: Object.fromEntries(Object.entries(look.colors).map(([k]) => [k, k === 'k' ? SPOOKED.eye : SPOOKED.body])) }]),
)
/** In the dark: nothing but the eyes. */
const eyesOnly = Object.fromEntries(Object.entries(HUNTER_LOOKS).map(([kind, look]) => [kind, { ...look, colors: { k: '#f2ea9a' } }]))

function drawAdder(g, hunter, x, y, colors, time, outline = null) {
  // its body follows the way it came: a chain of scales, marked with its zigzag
  const trail = hunter.trail
  if (outline) {
    for (let i = 5; i >= 1; i -= 1) {
      const p = trail[trail.length - 1 - i]
      if (p) px(g, p.x - 2, p.y - 2, outline, 4, 4)
    }
    px(g, x - 2, y - 2, outline, 5, 4)
  }
  for (let i = 5; i >= 1; i -= 1) {
    const p = trail[trail.length - 1 - i]
    if (!p) continue
    px(g, p.x - 1, p.y - 1, colors.body, 2, 2)
    px(g, p.x - (i % 2), p.y - (i % 2 ? 1 : 0), colors.mark) // the zigzag down its back
  }
  const f = hunter.facing
  px(g, x - 1, y - 1, colors.head, 3, 2)
  px(g, x + (f > 0 ? 1 : -1), y - 1, colors.k)
  if (Math.floor(time * 3) % 2) px(g, x + (f > 0 ? 2 : -2), y, '#c03030') // a flicker of tongue
}

// ---------------------------------------------------------------- the game

const HUNTERS = [
  { name: 'follows', kind: 'weasel', post: [17, 1] },
  { name: 'cuts', kind: 'stoat', post: [1, 1] },
  { name: 'wanders', kind: 'adder', post: [17, 11] },
  { name: 'waits', kind: 'fox', post: [1, 11] },
]
const FUR = { weasel: '#a05c2e', stoat: '#eef0f2', adder: '#8e8862', fox: '#d4702a' }

export const BRAMBLE_RUN = {
  id: 'bramble',
  title: 'The Bramble Run',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows (or WASD, or tap where to go) to run the brambles · eat every berry · a rose hip makes the wren sing, and the hunters turn tail',
  fieldNote: 'Wrens are small enough to live in the brambles all winter, and loud enough to fill them.',
  sounds: ['leaf'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const mazes = THICKETS.map((_, n) => growThicket(day, n))
    const backs = new Map() // painted when a round first reaches each thicket
    const backFor = (n) => {
      if (!backs.has(n)) backs.set(n, paintThicket(mazes[n], day, n))
      return backs.get(n)
    }
    const nudge = (k, salt) => Math.floor(noise(k, salt, 77) * 3) - 1 // berries aren't laid out in rows
    let maze = 0
    let tiles = mazes[0]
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

    function place() {
      s.wren = { x: START[0], y: START[1], dir: null, p: 0, want: null, facing: 1 }
      s.hunters = HUNTERS.map((h, i) => ({ ...h, x: HOME[0], y: HOME[1], dir: null, p: 0, release: 2 + i * 2.5, gone: 0, facing: i % 2 ? 1 : -1, trail: [] }))
      s.scared = 0
      s.chain = 0
    }

    function enter(n) {
      maze = n % THICKETS.length
      tiles = mazes[maze]
      s.berries = fill()
      s.hips = new Set(HIPS.map(([x, y]) => y * TW + x))
      s.visited = new Set()
      s.roundT = 0
      place()
    }

    function reset() {
      s = { t: 0, level: 1, score: 0, lives: LIVES, over: false, started: false, pause: 0, dark: 0, message: '', puffs: [] }
      enter(0)
    }
    reset()

    const wrenSpeed = () => 5.2 + Math.min(1.2, (s.level - 1) * 0.15)
    const hunterSpeed = () => 4.4 + Math.min(1.6, (s.level - 1) * 0.3)
    const scaredFor = () => Math.max(2.5, 6 - (s.level - 1) * 0.6)
    const mode = () => (s.t % 20 < 5 ? 'scatter' : 'chase') // now and then they draw back to their corners
    const at = (e) => ({ x: e.x + (e.dir ? e.dir[0] * e.p : 0), y: e.y + (e.dir ? e.dir[1] * e.p : 0) })
    const tx = (x) => X0 + x * T + T / 2
    const ty = (y) => Y0 + y * T + T / 2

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
        for (const h of s.hunters) {
          if (!h.dir || h.gone > 0) continue
          // they turn and run
          h.x += h.dir[0]
          h.y += h.dir[1]
          h.p = 1 - h.p
          h.dir = [-h.dir[0], -h.dir[1]]
        }
        sound.chime(note(3), { volume: 0.08, duration: 0.8 })
      }
      if (!s.berries.size && !s.hips.size) cleared()
    }

    function targetFor(h) {
      const w = s.wren
      if (mode() === 'scatter') return h.post
      if (h.name === 'follows') return [w.x, w.y]
      if (h.name === 'cuts') {
        const d = w.dir || [w.facing, 0]
        return [w.x + d[0] * 4, w.y + d[1] * 4]
      }
      if (h.name === 'waits') return Math.abs(h.x - w.x) + Math.abs(h.y - w.y) < 7 ? [w.x, w.y] : h.post
      return null // wanders
    }

    function chooseFor(h) {
      const options = Object.values(DIRS).filter(([dx, dy]) => open(tiles, h.x + dx, h.y + dy))
      const forward = options.filter((d) => !h.dir || d[0] !== -h.dir[0] || d[1] !== -h.dir[1])
      const pool = forward.length ? forward : options
      if (!pool.length) return null
      const target = s.scared > 0 ? null : targetFor(h)
      if (!target) return pool[Math.floor(rng() * pool.length)]
      let best = pool[0]
      let bestD = Infinity
      for (const d of pool) {
        const dd = Math.hypot(h.x + d[0] - target[0], h.y + d[1] - target[1])
        if (dd < bestD) [best, bestD] = [d, dd]
      }
      return best
    }

    function moveHunter(h, dist) {
      if (!h.dir) {
        h.dir = chooseFor(h)
        if (!h.dir) return
      }
      h.p += dist
      if (h.p >= 1) {
        arrive(h)
        h.dir = chooseFor(h)
        if (!h.dir) h.p = 0
      }
      if (h.dir && h.dir[0]) h.facing = h.dir[0]
      // where it has been (the adder's body follows it)
      const a = at(h)
      const p = { x: Math.round(tx(a.x)), y: Math.round(ty(a.y)) }
      const last = h.trail[h.trail.length - 1]
      if (!last || Math.abs(last.x - p.x) + Math.abs(last.y - p.y) >= 2) {
        h.trail.push(p)
        if (h.trail.length > 10) h.trail.shift()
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
      s.dark = 2.6 // the haunting: the lantern goes out, and the hunters stop, and wait
      s.score += 50 * s.level
      sound.chime(note(0, 196), { volume: 0.07, duration: 2.2 })
    }

    function end() {
      s.over = true
      const where = THICKETS[maze].name
      s.message = s.level > 1 ? `Caught in ${where}, in round ${s.level}.` : `Caught in ${where}.`
      const bits = Array.from({ length: Math.ceil((TW * TH) / 4) }, (_, i) => {
        let v = 0
        for (let b = 0; b < 4; b += 1) if (s.visited.has(i * 4 + b)) v |= 1 << b
        return v.toString(16)
      }).join('')
      finish({ score: s.score, keepsake: { day, maze, route: bits }, message: s.message })
    }

    function steer(input) {
      for (const [name, d] of Object.entries(DIRS)) if (input.taps.has(name) || input[name]) s.wren.want = d
      const tap = input.pressed && input.pointer && !input.taps.has('button') // (Space isn't a tap where the mouse is)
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
            enter(s.level - 1) // the next of the day's thickets
          }
          return
        }
        if (s.pause > 0) {
          s.pause -= dt
          return
        }
        s.t += dt
        s.roundT += dt
        s.scared = Math.max(0, s.scared - dt)
        moveWren(wrenSpeed() * dt)
        if (s.dark > 0) return
        const wren = at(s.wren)
        for (const h of s.hunters) {
          if (h.gone > 0) {
            h.gone -= dt
            continue
          }
          if (h.release > 0) {
            h.release -= dt
            continue
          }
          moveHunter(h, (s.scared > 0 ? 2.8 : hunterSpeed()) * dt)
          const a = at(h)
          if (s.scared > 0) h.facing = Math.sign(a.x - wren.x) || h.facing // turning tail
          if (Math.hypot(a.x - wren.x, a.y - wren.y) < 0.6) {
            if (s.scared > 0) {
              // chased off home to the nook, for now
              s.chain += 1
              s.score += 20 * 2 ** (s.chain - 1)
              s.puffs.push({ ...a, t: 0, color: FUR[h.kind] })
              sound.chime(note(4 + s.chain * 2), { volume: 0.08, duration: 0.5 })
              Object.assign(h, { x: HOME[0], y: HOME[1], dir: null, p: 0, gone: 3, trail: [] })
            } else {
              return caught()
            }
          }
        }
      },

      draw(g, time) {
        g.drawImage(backFor(maze), 0, 0)
        const kind = THICKETS[maze]
        const hx = tx(HOME[0])
        const hy = ty(HOME[1])
        // the lantern hanging in the brambles (out, after the last berry)
        const lit = s.dark <= 0
        if (lit) glow(g, hx, hy, 16, [255, 186, 96], 0.6)
        px(g, hx, hy - 7, kind.cane, 1, 3)
        px(g, hx - 1, hy - 4, '#2a1e14', 3, 1)
        px(g, hx - 1, hy - 3, lit ? '#ffd99a' : '#2e2830', 3, 4)
        px(g, hx - 1, hy + 1, '#2a1e14', 3, 1)
        if (lit) px(g, hx, hy - 2, Math.floor(time * 7) % 3 ? '#fff3c4' : '#ffb35a', 1, 2)
        // the berries along the runs
        const b = kind.berry
        for (const k of s.berries) {
          const x = tx(k % TW) + nudge(k, 1)
          const y = ty(Math.floor(k / TW)) + nudge(k, 2)
          px(g, x - 1, y, b.dark, 3, 2)
          px(g, x - 1, y - 1, b.body, 2, 2)
          px(g, x - 1, y - 1, b.light)
        }
        // rose hips, glowing a little
        for (const k of s.hips) {
          const x = tx(k % TW)
          const y = ty(Math.floor(k / TW)) + 1
          glow(g, x, y - 1, 5 + Math.sin(time * 4) * 1, [255, 120, 60], 0.45)
          px(g, x, y - 5, '#3a2a1a') // its stalk
          px(g, x - 1, y - 4, '#2e4a22', 3, 1) // and the dry sepals
          px(g, x - 1, y - 3, '#c8401e', 3, 4)
          px(g, x - 2, y - 2, '#c8401e', 5, 2)
          px(g, x - 1, y - 2, '#ff9a70')
          px(g, x - 1, y, '#7a2210', 3, 1)
        }
        // the hunters
        const dark = s.dark > 0
        for (const h of s.hunters) {
          if (h.gone > 0) continue
          const a = at(h)
          const x = tx(a.x)
          const y = ty(a.y) + 2 + (h.dir && h.dir[1] && !dark ? Math.round(Math.sin(time * 14)) : 0)
          // turned tail: dark, rimmed, trembling (and flashing back, just before they turn again)
          const spooked = s.scared > 0 && !dark && !(s.scared < 1.5 && Math.floor(time * 8) % 2)
          const look = spooked ? spookedLooks[h.kind] : HUNTER_LOOKS[h.kind]
          const rim = spooked ? SPOOKED.rim : HUNTER_OUTLINE
          const shake = spooked ? (Math.floor(time * 24 + h.post[0]) % 2 ? 1 : -1) : 0
          if (h.kind === 'adder') drawAdder(g, h, x + shake, y, look.colors, time, rim)
          else sprite(g, look.rows, look.colors, x + shake, y, h.facing, rim)
        }
        // the wren
        const w = at(s.wren)
        const wx = tx(w.x)
        const wy = ty(w.y) + 2
        if (!(s.pause > 0 && Math.floor(time * 10) % 2)) {
          if (!dark) glow(g, wx, wy - 2, 8, [255, 214, 140], 0.4) // a little warm light round you
          sprite(g, WREN.rows, WREN.colors, wx, wy, s.wren.facing, WREN.outline)
        }
        if (s.scared > 0 && !dark) {
          // singing: a few notes rising
          for (let i = 0; i < 2; i += 1) {
            const p = (time * 1.4 + i * 0.5) % 1
            const nx = wx + s.wren.facing * (3 + i * 3)
            const ny = wy - 6 - Math.round(p * 6)
            g.globalAlpha = 1 - p
            px(g, nx, ny, '#f4e6b0')
            px(g, nx + 1, ny - 2, '#f4e6b0', 1, 3)
            g.globalAlpha = 1
          }
        }
        for (const p of s.puffs) {
          const d = Math.round(p.t * 12)
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, -d], [-d, d]]) px(g, tx(p.x) + dx, ty(p.y) + dy, p.color)
        }
        if (dark) {
          // the lantern's out: the thicket goes dark, and only their eyes show
          g.globalAlpha = Math.min(0.72, (2.6 - s.dark) * 1.2)
          g.fillStyle = '#04040a'
          g.fillRect(0, Y0 - 1, W, H - Y0 + 1)
          g.globalAlpha = 1
          for (const h of s.hunters) {
            if (h.gone > 0) continue
            const a = at(h)
            const x = tx(a.x)
            const y = ty(a.y) + 2
            if (h.kind === 'adder') px(g, x + (h.facing > 0 ? 1 : -1), y - 1, '#f2ea9a')
            else sprite(g, eyesOnly[h.kind].rows, eyesOnly[h.kind].colors, x, y, h.facing)
          }
        }
        // wrens left, and the rounds run
        for (let i = 0; i < LIVES; i += 1) {
          const c = i < s.lives ? '#8a5a32' : '#3a2a22'
          px(g, 5 + i * 8, 4, c, 4, 3)
          px(g, 4 + i * 8, 3, c, 1, 2)
          px(g, 9 + i * 8, 4, i < s.lives ? '#3a2a1a' : '#3a2a22')
        }
        for (let i = 0; i < Math.min(12, s.level); i += 1) {
          const c = THICKETS[i % THICKETS.length].berry
          px(g, W - 7 - i * 5, 4, c.body, 2, 2)
          px(g, W - 7 - i * 5, 4, c.light)
        }
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : !s.started
            ? `${capital(THICKETS[maze].name)}. Press a direction to begin.`
            : s.dark > 0
              ? 'The lantern has gone out. Eyes in the brambles, waiting.'
              : s.pause > 0
                ? 'Caught! Off you go again.'
                : s.roundT < ROUND_NAME_SECONDS && s.level > 1
                  ? `Round ${s.level}: ${THICKETS[maze].name}.`
                  : s.scared > 0
                    ? 'The wren sings, and the hunters turn tail!'
                    : `${s.berries.size} berries left`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {},
    }
  },

  /** The keepsake: the thicket you were caught in, inked, with your route through it. */
  drawKeepsake(g, { day = 'today', maze = 0, route = '' }, w, h) {
    const tiles = growThicket(day, maze)
    const k = Math.min(Math.floor(w / TW), Math.floor(h / TH))
    const ox = Math.floor((w - TW * k) / 2)
    const oy = Math.floor((h - TH * k) / 2)
    const visited = (i) => (parseInt(route[Math.floor(i / 4)] || '0', 16) >> (i % 4)) & 1
    for (let y = 0; y < TH; y += 1) {
      for (let x = 0; x < TW; x += 1) {
        if (tiles[y][x] === 1) {
          g.fillStyle = '#2e3a22'
          g.fillRect(ox + x * k, oy + y * k, k, k)
        } else if (visited(y * TW + x)) {
          g.fillStyle = THICKETS[maze % THICKETS.length].berry.body
          g.fillRect(ox + x * k + Math.floor(k / 2) - 1, oy + y * k + Math.floor(k / 2) - 1, clamp(k - 1, 1, 2), clamp(k - 1, 1, 2))
        }
      }
    }
  },
}

const capital = (text) => text[0].toUpperCase() + text.slice(1)
