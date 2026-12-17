/**
 * The Cache (The Hollow Oak). You're a squirrel, and it's autumn: the acorns are out at the ends of
 * the oak's branches. Run out along the limbs, jump the gaps, hang on at the tip and gnaw an acorn
 * free, then carry it home to the hollow in the trunk. Each day there are more acorns, further out,
 * with more jumps and tougher stems, and the days draw in as you go. More comes hunting: a hawk (its
 * shadow crosses first: duck), a pine marten running the branches (jump it), rat snakes lying along
 * them (don't run into one), and, once the light goes, an owl, with no warning but its eyes. On the
 * trunk you're safe. Caught (or fallen) three times, and the run is over.
 *
 * Together: an acorn dropped when something catches you stays where it fell on today's trees, for
 * the next shade to find.
 * The haunting: once, back at the hollow, there's an acorn in the cache you never brought. It has a
 * tiny face carved in it.
 */
import { banded, canvas, clamp, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
export const FACE = 20 // the trunk's face: branches grow from here
const CLIMB_X = FACE + 2
export const GROUND = 110
export const RUN = 62
export const CARRY = 56
export const JUMP = 150
export const G = 420
const AIR = 360 // how hard you can steer in the air
const CLIMB = 46
export const LIVES = 3
export const CAP = 10000
export const ROWS = [30, 46, 62, 78, 94]

/** Day n (1 the first): how many acorns, how long to gnaw one free, and what's hunting. */
export function levelOf(n) {
  return {
    acorns: Math.min(5, 2 + Math.floor((n - 1) / 3)),
    gnaw: Math.min(3, 0.7 + 0.2 * (n - 1)), // seconds of gnawing
    hawk: n >= 2 ? Math.max(5, 13 - 0.7 * n) : 0, // about how often (seconds out on the limbs)
    marten: n >= 3 ? Math.max(6, 15 - 0.7 * n) : 0,
    snakes: n >= 4 ? Math.min(3, Math.floor((n - 2) / 2)) : 0,
    owl: n >= 5 ? Math.max(6, 14 - 0.6 * n) : 0,
    light: n <= 3 ? 'day' : n <= 6 ? 'dusk' : 'night',
  }
}

/** How far across a running jump carries you, landing `up` pixels higher (negative: lower). */
export function reach(up, speed = CARRY) {
  const d = JUMP * JUMP - 2 * G * up
  return d < 0 ? 0 : (speed * (JUMP + Math.sqrt(d))) / G
}

const gapOf = (a, b) => Math.max(0, b.x0 - a.x1, a.x0 - b.x1)

/** Can you get from branch a to branch b, even with an acorn in your mouth? */
export function canGo(a, b) {
  const up = a.y - b.y
  if (up > 20) return false
  const gap = gapOf(a, b)
  if (gap > 0) return gap <= reach(up) * 0.8
  if (up > 0) return true // straight up on to it
  return b.x1 >= a.x1 + 8 || b.x0 <= a.x0 - 8 // step off an end and drop on to it
}
const nearTrunk = (b) => b.attached || b.x0 - FACE <= reach(0) * 0.8

/**
 * Day n's oak (the same for everyone today): branches from the trunk and from the next tree's limbs,
 * the hollow, the acorns at branch tips as many jumps out as the day asks (every one can be reached,
 * and brought home), and, later on, snakes along the branches.
 */
export function treeFor(day, n) {
  const L = levelOf(n)
  const r = seeded(day, 'cache', n)
  const pick = (k) => Math.floor(r() * k)
  let best = null
  for (let tries = 0; tries < 60; tries += 1) {
    const hollow = 46 + pick(4) * 8
    const rows = [...ROWS]
    for (let i = rows.length - 1; i > 0; i -= 1) {
      const j = pick(i + 1)
      ;[rows[i], rows[j]] = [rows[j], rows[i]]
    }
    const branches = []
    const attached = 2 + (r() < 0.5 ? 1 : 0)
    for (let k = 0; k < attached; k += 1) branches.push({ x0: FACE, x1: Math.round(FACE + 24 + r() * 34), y: rows[k], attached: true })
    const outer = 3 + Math.min(5, Math.floor(n / 2))
    for (let k = 0, made = 0; k < outer * 4 && made < outer; k += 1) {
      const y = ROWS[pick(ROWS.length)]
      const len = Math.round(16 + r() * 28)
      const x0 = Math.round(FACE + 16 + r() * (W - 10 - FACE - 16 - len))
      const b = { x0, x1: x0 + len, y, attached: false }
      if (branches.some((o) => o.y === y && b.x0 < o.x1 + 6 && o.x0 < b.x1 + 6)) continue
      branches.push(b)
      made += 1
    }
    const { dist, home } = reachOf(branches)
    const used = new Set()
    const acorns = []
    let miss = 0
    for (let i = 0; i < L.acorns; i += 1) {
      const want = Math.min(4, Math.floor((n - 1 + i) / 2))
      let at = -1
      let off = Infinity
      branches.forEach((b, j) => {
        if (used.has(j) || !home[j] || dist[j] === Infinity || b.x1 - b.x0 < 14) return
        const d = Math.abs(dist[j] - want)
        if (d < off || (d === off && r() < 0.5)) {
          at = j
          off = d
        }
      })
      if (at < 0) {
        miss += 99
        continue
      }
      used.add(at)
      miss += off
      const b = branches[at]
      // at the tip: the end away from the trunk (or, on the next tree's limbs, away from where they grow)
      acorns.push({ b: at, x: b.attached ? b.x1 - 3 : b.x0 + 3, jumps: dist[at] })
    }
    if (!best || miss < best.miss) best = { miss, hollow, branches, acorns, dist }
    if (miss === 0) break
  }
  const { hollow, branches, acorns, dist } = best
  const snakes = []
  for (let tries = 0; snakes.length < L.snakes && tries < 200; tries += 1) {
    const j = pick(branches.length)
    const b = branches[j]
    const len = 12 + pick(5)
    const lo = b.x0 + (b.attached ? 12 : 4)
    const hi = b.x1 - 4 - len
    if (hi - lo < 4 || snakes.some((s) => s.b === j)) continue
    const x0 = Math.round(lo + r() * (hi - lo))
    const acorn = acorns.find((a) => a.b === j)
    if (acorn && acorn.x > x0 - 10 && acorn.x < x0 + len + 10) continue
    snakes.push({ b: j, x0, x1: x0 + len })
  }
  return { n, hollow, branches, acorns, snakes, dist }
}

/**
 * One step of a squirrel in the air (holding `run`: -1, 0 or 1). Returns what it came down on, if
 * anything: a branch's index, 'trunk' (it caught hold), or 'ground'.
 */
export function airStep(me, run, dt, branches) {
  if (run) me.vx += clamp(run * me.speed - me.vx, -AIR * dt, AIR * dt)
  const y0 = me.y
  me.vy += G * dt
  me.x += me.vx * dt
  me.y += me.vy * dt
  if (me.x > W - 3) {
    me.x = W - 3
    me.vx = 0
  }
  if (me.vy > 0) {
    let hit = -1
    branches.forEach((b, i) => {
      if (y0 < b.y && me.y >= b.y && me.x >= b.x0 - 1 && me.x <= b.x1 + 1 && (hit < 0 || b.y < branches[hit].y)) hit = i
    })
    if (hit >= 0) {
      me.y = branches[hit].y
      me.x = clamp(me.x, branches[hit].x0, branches[hit].x1)
      return hit
    }
  }
  if (me.x <= CLIMB_X) {
    me.x = CLIMB_X
    return 'trunk'
  }
  if (me.y >= GROUND) return 'ground'
  return null
}

/** Where a jump (or a step off, with vy 0) from (x, y) comes down, holding `run` all the way. */
export function fly(branches, x, y, vx, run, { speed = CARRY, vy = -JUMP } = {}) {
  const me = { x, y, vx, vy, speed }
  for (let i = 0; i < 300; i += 1) {
    const to = airStep(me, run, 1 / 60, branches)
    if (to !== null) return { to, x: me.x, y: me.y }
  }
  return { to: 'ground' }
}

/**
 * Can a squirrel really get from a to b ('T' for the trunk, or a branch's index), at this speed, by
 * the game's own physics: a jump, a step off an end, or (from the trunk) a climb and a leap? It has
 * to work from a pixel either side of the take-off too, so it's a jump a player can make.
 */
export function hop(branches, a, b, speed) {
  const to = b === 'T' ? 'trunk' : b
  const lands = (x, y, vx, hold, vy = -JUMP) => fly(branches, x, y, vx, hold, { speed, vy }).to === to
  if (a === 'T') {
    if (branches[b].attached) return true
    for (let y = 24; y <= 108; y += 2) {
      for (const hold of [1, 0, -1]) if ([-1, 0, 1].every((e) => lands(CLIMB_X, y + e, speed, hold))) return true
    }
    return false
  }
  const A = branches[a]
  if (b === 'T' && A.attached) return true
  for (let x = A.x0 + 1; x <= A.x1 - 1; x += 2) {
    for (const dir of [-1, 0, 1]) {
      for (const hold of [-1, 0, 1]) {
        if ([-1, 0, 1].every((e) => lands(clamp(x + e, A.x0, A.x1), A.y, dir * speed, hold))) return true
      }
    }
  }
  for (const [x, dir] of [[A.x0 - 0.5, -1], [A.x1 + 0.5, 1]]) {
    if (dir < 0 && A.attached) continue
    for (const hold of [-1, 0, 1]) if ([-0.4, 0, 0.4].every((e) => lands(x + e * dir, A.y, dir * speed, hold, 0))) return true
  }
  return false
}

/**
 * For each branch: how many hops out from the trunk it really is (Infinity: you can't get there),
 * and whether you can really get home from it with an acorn. (The quick canGo only says which hops
 * are worth trying: a branch in between can catch you.)
 */
export function reachOf(branches) {
  const memo = new Map()
  const can = (a, b, speed) => {
    const k = `${a}>${b}@${speed}`
    if (!memo.has(k)) {
      const worth = a === 'T' ? nearTrunk(branches[b]) : b === 'T' ? nearTrunk(branches[a]) : canGo(branches[a], branches[b])
      memo.set(k, worth && hop(branches, a, b, speed))
    }
    return memo.get(k)
  }
  const n = branches.length
  // (on to a branch that grows from the trunk is no jump at all; every other hop is one)
  const dist = branches.map((b, j) => (b.attached ? 0 : can('T', j, RUN) ? 1 : Infinity))
  for (let round = 0, changed = true; changed && round < n; round += 1) {
    changed = false
    for (let i = 0; i < n; i += 1) {
      if (dist[i] === Infinity) continue
      for (let j = 0; j < n; j += 1) {
        if (i !== j && dist[i] + 1 < dist[j] && can(i, j, RUN)) {
          dist[j] = dist[i] + 1
          changed = true
        }
      }
    }
  }
  const home = Array(n).fill(false)
  for (let round = 0; round <= n; round += 1) {
    for (let i = 0; i < n; i += 1) {
      if (home[i]) continue
      if (can(i, 'T', CARRY) || home.some((h, j) => h && j !== i && can(i, j, CARRY))) home[i] = true
    }
  }
  return { dist, home }
}

// ---- the woods ----

const LIGHT = {
  day: { sky: ['#9ab0b4', '#6a8478'], leaf: ['#c8782a', '#a8582a', '#7a8a3a'], bark: ['#6a5034', '#7e6444', '#3e2c1c'], trunk: '#5a4630', ground: ['#6a4a2a', '#4a3420'], dim: 0 },
  dusk: { sky: ['#8a6a70', '#3a3040'], leaf: ['#a85a2a', '#7a3a20', '#5a5a2a'], bark: ['#54402c', '#6a5038', '#2e2216'], trunk: '#4a3a28', ground: ['#4a3420', '#2e2014'], dim: 0.12 },
  night: { sky: ['#2a3448', '#121826'], leaf: ['#5a3a2a', '#3a2a22', '#2a3424'], bark: ['#3e3226', '#4e4030', '#1e1810'], trunk: '#342a20', ground: ['#2a2016', '#1a140c'], dim: 0.25 },
}

function backdrop(light) {
  const P = LIGHT[light]
  return paint(W, H, (x, y) => {
    if (y >= GROUND) return banded([[0, P.ground[0]], [1, P.ground[1]]], (y - GROUND) / 10, x, y)
    const h = (x * 31 + y * 17) % 23
    if (y < 16 + Math.sin(x * 0.21) * 4 + Math.sin(x * 0.57) * 2) {
      // the canopy overhead
      const c = P.leaf[h % 3]
      return banded([[0, c], [1, P.sky[1]]], (h % 7) / 14, x, y)
    }
    const sky = banded([[0, P.sky[0]], [1, P.sky[1]]], y / GROUND, x, y, { spread: 0.1 })
    // trees further off, faint in the air between
    const far = [48, 92, 131].some((tx, i) => Math.abs(x - tx - Math.sin(y * 0.03 + i) * 1.5) < 3 + i)
    return far ? sky.map((v) => Math.round(v * 0.82)) : sky
  })
}

/** The oak itself: its trunk and hollow, its branches, the next tree's limbs, the leaves. */
function treeCanvas(tree, light) {
  const P = LIGHT[light]
  return canvas(W, H, (g) => {
    for (let y = 0; y < GROUND + 2; y += 1) {
      for (let x = 0; x < FACE; x += 1) {
        const streak = (x * 5 + Math.floor(y / 3)) % 7 === 0
        px(g, x, y, streak ? P.bark[2] : x === FACE - 1 ? P.bark[1] : P.trunk)
      }
    }
    // the hollow
    const hy = tree.hollow
    px(g, FACE - 10, hy - 5, P.bark[2], 9, 11)
    px(g, FACE - 9, hy - 6, P.bark[2], 7, 1)
    px(g, FACE - 9, hy - 4, '#100a06', 7, 9)
    tree.branches.forEach((b) => {
      if (!b.attached) {
        // the next tree's limb, rising from this branch's far end into the canopy
        for (let k = 0; k < 40; k += 1) {
          const x = b.x1 - 2 + k * 0.45
          const y = b.y - k
          if (y < 6) break
          px(g, x, y, P.bark[0], 2, 1)
        }
      }
      const len = b.x1 - b.x0
      for (let x = b.x0; x < b.x1; x += 1) {
        const tip = b.attached ? b.x1 - x : x - b.x0 // how far from the free end
        const thick = tip < 6 ? 2 : 3
        px(g, x, b.y, P.bark[1], 1, 1)
        px(g, x, b.y + 1, P.bark[0], 1, thick - 1)
        px(g, x, b.y + thick, P.bark[2], 1, 1)
      }
      for (let k = 0; k < Math.floor(len / 14); k += 1) px(g, b.x0 + 6 + k * 14, b.y + 1, P.bark[2]) // knots
      // oak leaves along it, mostly towards the tips
      for (let k = 0; k < Math.floor(len / 8); k += 1) {
        const x = b.attached ? b.x1 - 4 - k * 7 : b.x0 + 4 + k * 7
        if (x < b.x0 + 2 || x > b.x1 - 2) continue
        const c = P.leaf[(k + b.y) % 3]
        px(g, x - 1, b.y - 3 - (k % 2), c, 3, 2)
        px(g, x + 1, b.y + 4, c, 2, 2)
      }
    })
  })
}

function drawAcorn(g, x, y, { nut = '#c88a3e', cap = '#5a4426' } = {}) {
  px(g, x - 2, y, cap, 5, 2)
  px(g, x - 1, y + 2, nut, 3, 3)
  px(g, x - 1, y + 2, '#e8b870') // a shine
  px(g, x, y + 5, nut)
}

function drawSquirrel(g, me, time) {
  const fur = '#a0603a'
  const tail = '#b8784a'
  const belly = '#e0ccaa'
  const f = me.face || 1
  const X = (dx) => (f > 0 ? me.x + dx : me.x - dx - 1) // mirror about the squirrel's x
  const at = (dx, dy, c, w = 1, h = 1) => px(g, f > 0 ? me.x + dx : me.x - dx - w, me.y + dy, c, w, h)
  if (me.state === 'trunk') {
    // head up, flat to the bark, tail out from the tree
    px(g, me.x - 1, me.y - 7, fur, 3, 6)
    px(g, me.x - 1, me.y - 9, fur, 3, 2)
    px(g, me.x, me.y - 10, fur)
    px(g, me.x + 1, me.y - 8, '#1a1008')
    px(g, me.x + 2, me.y - 3, tail, 3, 2)
    px(g, me.x + 4, me.y - 7, tail, 2, 5)
    if (me.carry) drawAcorn(g, me.x, me.y - 13)
    return
  }
  if (me.state === 'hurt') {
    // tumbling
    const spin = Math.floor(time * 12) % 2
    px(g, me.x - 3, me.y - 4, fur, 6, 3)
    px(g, spin ? me.x - 6 : me.x + 3, me.y - 3, tail, 3, 2)
    return
  }
  if (me.duck) {
    at(-4, -2, fur, 8, 2)
    at(3, -3, fur, 3, 2)
    at(4, -3, '#1a1008')
    at(-9, -3, tail, 5, 2)
    return
  }
  const run = me.state === 'branch' && me.moving ? Math.floor(time * 12) % 2 : 0
  const air = me.state === 'air'
  at(-3, -5, fur, 6, 3)
  at(-1, -3, belly, 3, 1)
  at(2, -7, fur, 3, 3)
  at(3, -8, fur)
  at(4, -6, '#1a1008')
  if (!air) {
    at(-3 + run, -2, fur, 1, 2)
    at(1 - run, -2, fur, 1, 2)
  }
  // the tail: up and curled when still, streaming back in the air
  if (air) {
    at(-8, -6, tail, 5, 2)
    at(-10, -7, tail, 3, 1)
  } else {
    at(-6, -11, tail, 3, 7)
    at(-5, -12, tail, 3, 1)
    at(-4, -5, tail, 2, 1)
  }
  if (me.carry) drawAcorn(g, X(5), me.y - 7)
}

// ---- the game ----

export const THE_CACHE = {
  id: 'cache',
  title: 'The Cache',
  size: [W, H],
  controls: 'dirs',
  help: '← → run · ↑ jump (or climb, on the trunk) · ↓ duck (or climb down) · hold Space at an acorn to gnaw it free (elsewhere Space jumps) · bring each one home to the hollow',
  fieldNote: 'Squirrels forget many of the acorns they bury, and that’s how new oaks are planted.',
  sounds: ['leaf', 'flutter', 'knock'],

  create({ sound, finish, day = 'today', place = 'hollow', traces = null, rng = Math.random }) {
    const backs = {}
    const backOf = (light) => (backs[light] ||= backdrop(light))
    let others = [] // acorns other shades dropped today: [x, y, tree]
    let s

    function reset() {
      s = {
        level: 1,
        lives: LIVES,
        score: 0,
        cached: 0,
        over: false,
        message: '',
        said: '',
        saidT: 0,
        carvedDay: rng() < 0.4 ? 2 + Math.floor(rng() * 3) : 0, // the haunting: which day, if any
        carvedShown: 0,
        carved: false,
        claimed: new Set(),
        phase: 'play',
        phaseT: 0,
      }
      startDay(1)
    }

    function startDay(n) {
      const tree = s.next?.n === n ? s.next : treeFor(day, n)
      Object.assign(s, {
        level: n,
        tree,
        L: levelOf(n),
        scene: treeCanvas(tree, levelOf(n).light),
        acorns: tree.acorns.map((a) => ({ ...a, y: tree.branches[a.b].y, gnawed: 0, state: 'twig', own: true })),
        bird: null,
        marten: null,
        phase: 'play',
        phaseT: 0,
        today: 0,
      })
      const L = s.L
      s.hawkIn = L.hawk ? 4 + rng() * L.hawk * 0.6 : Infinity
      s.owlIn = L.owl ? 6 + rng() * L.owl * 0.6 : Infinity
      s.martenIn = L.marten ? 4 + rng() * L.marten * 0.5 : Infinity
      placeOthers()
      respawn()
    }

    /** Acorns someone else dropped on this tree today, lying where they fell (if a branch is there). */
    function placeOthers() {
      const { branches } = s.tree
      let k = 0
      for (const [x, y, tree] of others) {
        const key = `${tree}:${x}:${y}`
        if (tree !== s.level || s.claimed.has(key) || k >= 3) continue
        const b = branches.findIndex((o) => o.y === y && x >= o.x0 && x <= o.x1)
        if (b < 0 || s.acorns.some((a) => a.key === key)) continue
        s.acorns.push({ b, x, y, state: 'loose', own: false, key })
        k += 1
      }
    }
    traces?.list('cache', place).then((list) => {
      others = (list || [])
        .flatMap((t) => (Array.isArray(t.data?.spots) ? t.data.spots : []))
        .filter((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))
      if (s && !s.over) placeOthers()
    })

    function respawn() {
      s.me = { state: 'trunk', b: -1, x: CLIMB_X, y: s.tree.hollow + 5, vx: 0, vy: 0, face: 1, duck: false, moving: false, speed: RUN, carry: null }
      s.grace = 1.8
      s.hawkIn = Math.max(s.hawkIn, 3)
      s.owlIn = Math.max(s.owlIn, 3)
      s.martenIn = Math.max(s.martenIn, 3)
    }

    function say(text, t = 2) {
      s.said = text
      s.saidT = t
    }

    const branchOf = (me) => (me.state === 'branch' ? s.tree.branches[me.b] : null)
    /** The twig acorn you're at, if you're at one (and not carrying). */
    const acornHere = () => {
      const me = s.me
      if (me.state !== 'branch' || me.carry) return null
      return s.acorns.find((a) => a.state === 'twig' && a.b === me.b && Math.abs(a.x - me.x) < 4) || null
    }

    function jump(run) {
      const me = s.me
      me.state = 'air'
      me.vx = run * me.speed
      me.vy = -JUMP
      me.duck = false
      sound.play('leaf', { volume: 0.08, rate: 2 })
    }

    function hurt(why) {
      const me = s.me
      s.lives -= 1
      if (me.carry) drop(me.carry)
      me.state = 'hurt'
      me.duck = false
      s.bird = null
      s.marten = null
      s.phase = 'hurt'
      s.phaseT = 0
      say(why, 1.6)
      sound.play('knock', { volume: 0.2, rate: 0.8 })
    }

    /** You let go of the acorn: it falls on to the first branch below, or to the ground. */
    function drop(a) {
      const me = s.me
      s.me.carry = null
      const { branches } = s.tree
      let at = -1
      branches.forEach((b, i) => {
        if (b.y >= me.y - 0.5 && me.x >= b.x0 && me.x <= b.x1 && (at < 0 || b.y < branches[at].y)) at = i
      })
      a.fallFrom = me.y - 6
      a.fallT = 0
      a.x = me.x
      if (at >= 0) {
        a.state = 'loose'
        a.b = at
        a.y = branches[at].y
      } else {
        a.state = 'lost' // to the ground: an oak, one day, perhaps
        a.y = GROUND
      }
    }

    function deposit() {
      const me = s.me
      const a = me.carry
      me.carry = null
      a.state = 'cached'
      s.cached += 1
      if (a.own) {
        s.today += 1
        s.score += 10 + 2 * s.level
      } else s.score += 8
      sound.chime(note(2 + (s.cached % 5)), { volume: 0.05, duration: 0.5 })
      if (s.carvedDay === s.level && !s.carvedShown) {
        s.carvedShown = s.level
        s.carved = true
        say('There’s an acorn in the cache you never brought. It has a tiny face carved in it.', 3.5)
      }
    }

    function end() {
      s.over = true
      const loose = s.acorns.filter((a) => a.own && a.state === 'loose')
      if (loose.length) traces?.leave('cache', place, { spots: loose.slice(0, 8).map((a) => [Math.round(a.x), Math.round(a.y), s.level]) })
      const n = s.cached
      const d = s.level
      s.message = `You’ve had enough of the branches for now. ${n} acorn${n === 1 ? '' : 's'} in the cache, over ${d} day${d === 1 ? '' : 's'}.`
      finish({ score: Math.min(CAP, s.score), keepsake: { acorns: n, days: d, carved: s.carved }, message: s.message })
    }

    function predators(dt) {
      const me = s.me
      const L = s.L
      const out = me.state === 'branch' || me.state === 'air'
      const exposed = s.grace <= 0 && out && !(me.state === 'branch' && me.duck)
      const near = (x, y, r) => Math.hypot(x - me.x, y - (me.y - 4)) < r
      // the birds: one at a time, and only while you're out on the limbs
      if (!s.bird) {
        if (out) {
          s.hawkIn -= dt
          s.owlIn -= dt
        }
        if (s.hawkIn <= 0) {
          s.bird = { kind: 'hawk', phase: 'warn', t: 0, warn: Math.max(0.7, 1.3 - 0.05 * s.level), from: me.x > 80 ? -1 : 1 }
          s.hawkIn = L.hawk * (0.8 + rng() * 0.4)
          sound.play('flutter', { volume: 0.12, rate: 0.7 })
        } else if (s.owlIn <= 0) {
          s.bird = { kind: 'owl', phase: 'warn', t: 0, warn: Math.max(0.45, 0.9 - 0.03 * s.level), x: clamp(me.x, 30, W - 10) }
          s.owlIn = L.owl * (0.8 + rng() * 0.4)
        }
      } else {
        const b = s.bird
        b.t += dt
        if (b.phase === 'warn') {
          if (b.t >= b.warn) {
            // it stoops at where you are now, and keeps going
            const from = b.kind === 'hawk' ? { x: b.from > 0 ? W + 10 : -10, y: -8 } : { x: b.x, y: 6 }
            const dx = me.x - from.x
            const dy = me.y - 4 - from.y
            const d = Math.hypot(dx, dy) || 1
            const speed = b.kind === 'hawk' ? Math.min(220, 165 + 4 * s.level) : Math.min(200, 150 + 4 * s.level)
            Object.assign(b, { phase: 'stoop', x: from.x, y: from.y, vx: (dx / d) * speed, vy: (dy / d) * speed })
            if (b.kind === 'owl') sound.play('flutter', { volume: 0.06, rate: 0.6 })
          }
        } else {
          b.x += b.vx * dt
          b.y += b.vy * dt
          if (exposed && near(b.x, b.y, 7)) return hurt(b.kind === 'hawk' ? 'The hawk had you, for a moment.' : 'The owl came down on you, out of nowhere.')
          if (b.x < -24 || b.x > W + 24 || b.y > H + 12) s.bird = null
        }
      }
      // the pine marten, along your branch
      if (L.marten) {
        const br = branchOf(me)
        if (!s.marten && br) {
          s.martenIn -= dt
          if (s.martenIn <= 0 && br.x1 - br.x0 >= 28) {
            const fromFar = br.x1 - me.x > me.x - br.x0
            s.marten = { b: me.b, x: fromFar ? br.x1 : br.x0 + 2, dir: fromFar ? -1 : 1, wait: 0.55, speed: Math.min(72, 46 + 2 * s.level) }
            s.martenIn = L.marten * (0.8 + rng() * 0.4)
            sound.play('leaf', { volume: 0.2, rate: 0.9 })
          }
        }
        const m = s.marten
        if (m) {
          const mb = s.tree.branches[m.b]
          if (m.wait > 0) m.wait -= dt
          else m.x += m.dir * m.speed * dt
          if (m.x < mb.x0 - 6 || m.x > mb.x1 + 6) s.marten = null
          else if (m.wait <= 0 && s.grace <= 0 && Math.abs(me.x - m.x) < 6) {
            const onIt = me.state === 'branch' && me.b === m.b
            const justAbove = me.state === 'air' && me.y > mb.y - 5 && me.y <= mb.y + 2
            if (onIt || justAbove) return hurt('The marten caught you.')
          }
        }
      }
      // snakes, lying along the branches
      if (s.grace <= 0 && me.state === 'branch') {
        for (const sn of s.tree.snakes) if (sn.b === me.b && me.x >= sn.x0 - 2 && me.x <= sn.x1 + 2) return hurt('A snake struck at you.')
      }
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        s.saidT = Math.max(0, s.saidT - dt)
        s.phaseT += dt
        for (const a of s.acorns) if (a.fallT !== undefined) a.fallT += dt
        if (s.phase === 'hurt') {
          if (s.phaseT > 1.4) {
            if (s.lives <= 0) return end()
            s.phase = 'play'
            respawn()
          }
          return
        }
        if (s.phase === 'cleared') {
          if (s.phaseT > 2) startDay(s.level + 1)
          return
        }
        const me = s.me
        s.grace = Math.max(0, s.grace - dt)
        me.speed = me.carry ? CARRY : RUN

        // what you mean to do: from the keys, or a finger (or a held mouse button)
        let run = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        let up = input.up
        let down = input.down
        let jumpNow = input.taps.has('up') && me.state !== 'trunk'
        const here = acornHere()
        let gnaw = !!(here && input.space)
        if (input.taps.has('button') && !here) jumpNow = true
        const p = input.pointer
        if (input.touching && p && !input.space) {
          const dx = p.x - me.x
          const dy = p.y - (me.y - 4)
          if (here && Math.abs(dx) < 10 && Math.abs(dy) < 10) gnaw = true
          else if (me.state === 'trunk') {
            if (dx > 14 && Math.abs(dy) < 8) run = 1
            else if (dy < -5) up = true
            else if (dy > 5) down = true
          } else if (dy > 8 && Math.abs(dx) < 10) down = true
          else if (Math.abs(dx) > 4) run = Math.sign(dx)
        }
        if (input.pressed && p && !input.taps.has('button') && !gnaw) {
          if (me.state === 'trunk' ? p.x > me.x + 14 && p.y < me.y - 10 : p.y < me.y - 12) {
            jumpNow = true
            if (me.state !== 'trunk' && Math.abs(p.x - me.x) > 6) run = Math.sign(p.x - me.x)
          }
        }
        if (run) me.face = run

        if (me.state === 'trunk') {
          me.face = 1
          if (up) me.y -= CLIMB * dt
          if (down) me.y += CLIMB * dt
          me.y = clamp(me.y, 24, GROUND - 2)
          if (jumpNow) jump(1)
          else if (run > 0) {
            const b = s.tree.branches.findIndex((o) => o.attached && Math.abs(o.y - me.y) <= 4)
            if (b >= 0) Object.assign(me, { state: 'branch', b, y: s.tree.branches[b].y, x: FACE + 3 })
          }
          if (me.carry && Math.abs(me.y - 5 - s.tree.hollow) < 6) deposit()
        } else if (me.state === 'branch') {
          const b = s.tree.branches[me.b]
          me.duck = !!down && !gnaw
          me.moving = false
          if (gnaw && here) {
            here.gnawed += dt / s.L.gnaw
            me.face = here.x >= me.x ? 1 : -1
            if (Math.floor((here.gnawed * s.L.gnaw) / 0.13) !== Math.floor(((here.gnawed - dt / s.L.gnaw) * s.L.gnaw) / 0.13)) sound.play('knock', { volume: 0.04, rate: 2.6 })
            if (here.gnawed >= 1) {
              here.state = 'carried'
              me.carry = here
              sound.play('leaf', { volume: 0.15, rate: 1.6 })
            }
          } else if (jumpNow && !me.duck) jump(run)
          else if (run && !me.duck) {
            me.x += run * me.speed * dt
            me.moving = true
            if (me.x < b.x0) {
              if (b.attached) Object.assign(me, { state: 'trunk', x: CLIMB_X, y: b.y })
              else Object.assign(me, { state: 'air', vx: run * me.speed, vy: 0 })
            } else if (me.x > b.x1) Object.assign(me, { state: 'air', vx: run * me.speed, vy: 0 })
          }
          // an acorn lying loose here: pick it up as you pass
          if (me.state === 'branch' && !me.carry) {
            const loose = s.acorns.find((a) => a.state === 'loose' && a.b === me.b && Math.abs(a.x - me.x) < 4)
            if (loose) {
              loose.state = 'carried'
              me.carry = loose
              if (!loose.own) {
                s.claimed.add(loose.key)
                say('Someone else dropped this one.')
              }
              sound.play('leaf', { volume: 0.12, rate: 1.8 })
            }
          }
        } else if (me.state === 'air') {
          const to = airStep(me, run, dt, s.tree.branches)
          if (to === 'trunk') Object.assign(me, { state: 'trunk', vx: 0, vy: 0 })
          else if (to === 'ground') return hurt('You fell to the ground.')
          else if (to !== null) Object.assign(me, { state: 'branch', b: to, vx: 0, vy: 0 })
        }

        predators(dt)
        if (s.phase !== 'play') return
        // every acorn of the day home (or lost)? on to the next
        if (!s.acorns.some((a) => a.own && (a.state === 'twig' || a.state === 'loose' || a.state === 'carried'))) {
          s.score += 20 + 5 * s.level
          s.phase = 'cleared'
          s.phaseT = 0
          s.next = treeFor(day, s.level + 1) // (now, while you rest, rather than in the middle of things)
          ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 4), { volume: 0.045, delay: i * 0.1, duration: 0.7 }))
        }
      },

      draw(g, time) {
        const P = LIGHT[s.L.light]
        g.drawImage(backOf(s.L.light), 0, 0)
        g.drawImage(s.scene, 0, 0)
        const { tree } = s
        // in the hollow: what's in the cache (and, once, something you never brought)
        const n = Math.min(6, s.cached)
        for (let k = 0; k < n; k += 1) px(g, FACE - 8 + (k % 3) * 2, tree.hollow + 3 - Math.floor(k / 3) * 2, '#a87038', 2, 2)
        if (s.carvedShown === s.level) {
          px(g, FACE - 5, tree.hollow - 1, '#e8d8b0', 3, 3)
          px(g, FACE - 5, tree.hollow, '#3a2a1a')
          px(g, FACE - 3, tree.hollow, '#3a2a1a')
        }
        // snakes
        for (const sn of tree.snakes) {
          const b = tree.branches[sn.b]
          for (let x = sn.x0; x < sn.x1; x += 1) {
            const y = b.y - 1 - (Math.sin(x * 0.9 + time * 0.8) > 0.4 ? 1 : 0)
            px(g, x, y, (x - sn.x0) % 4 === 1 ? '#5a5a64' : '#16161a')
            if ((x - sn.x0) % 3 === 0) px(g, x, y - 1, 'rgba(200,210,230,0.55)') // the shine on its scales
          }
          const head = sn.x1
          px(g, head, b.y - 2, '#16161a', 2, 2)
          if (Math.floor(time * 3 + sn.x0) % 4 === 0) px(g, head + 2, b.y - 1, '#c03030', 2, 1)
        }
        // acorns: on their twigs, lying loose, falling
        for (const a of s.acorns) {
          if (a.state === 'twig') {
            const sway = Math.round(Math.sin(time * 1.6 + a.x) * 0.6)
            px(g, a.x, a.y + 3, P.bark[0], 1, 2)
            drawAcorn(g, a.x + sway, a.y + 5)
            if (a.gnawed > 0) px(g, a.x, a.y + 4, '#e8d8b0') // the stem, part gnawed
          } else if (a.state === 'loose' || a.state === 'lost') {
            const fall = a.fallT !== undefined ? clamp(a.fallT / 0.45, 0, 1) : 1
            const y = a.fallT !== undefined ? a.fallFrom + (a.y - 4 - a.fallFrom) * fall : a.y - 4
            if (a.state === 'loose' || fall < 1 || a.fallT < 4) drawAcorn(g, a.x, y, a.own ? {} : { nut: '#b8884a' })
          }
        }
        // the marten
        if (s.marten) {
          const m = s.marten
          const b = tree.branches[m.b]
          const bound = m.wait > 0 ? 0 : Math.round(Math.abs(Math.sin(time * 14)) * 2)
          const x = m.dir > 0 ? m.x - 6 : m.x - 5
          px(g, x, b.y - 4 - bound, '#4a3020', 11, 3)
          px(g, m.dir > 0 ? m.x + 4 : m.x - 7, b.y - 5 - bound, '#4a3020', 3, 3) // head
          px(g, m.dir > 0 ? m.x + 4 : m.x - 6, b.y - 3 - bound, '#e0c890', 2, 1) // its pale throat
          px(g, m.dir > 0 ? m.x - 10 : m.x + 5, b.y - 4 - bound, '#3a2418', 5, 2) // tail
          px(g, m.dir > 0 ? m.x + 6 : m.x - 7, b.y - 5 - bound, '#1a1008')
        }
        // you
        if (s.grace <= 0 || Math.floor(time * 10) % 2) drawSquirrel(g, s.me, time)
        // gnawing: how far through the stem
        const here = s.phase === 'play' && acornHere()
        if (here && here.gnawed > 0) {
          px(g, s.me.x - 5, s.me.y - 16, 'rgba(20,14,8,0.6)', 10, 2)
          px(g, s.me.x - 5, s.me.y - 16, '#e8d8b0', Math.round(10 * here.gnawed), 2)
        }
        // the birds
        const b = s.bird
        if (b && b.phase === 'warn' && b.kind === 'hawk') {
          // its shadow, sweeping over the branches first
          const u = b.t / b.warn
          const x = b.from > 0 ? W + 20 - u * (W + 40) : -20 + u * (W + 40)
          const y = (b.shadowY ??= s.me.y - 9) // (over where you were when it first came)
          for (let k = -8; k <= 8; k += 1) px(g, x + k, y + Math.round(Math.abs(k) / 3), 'rgba(10,8,6,0.25)', 1, 3)
        }
        if (b && b.phase === 'warn' && b.kind === 'owl' && Math.floor(b.t * 8) % 3) {
          px(g, b.x - 2, 9, '#e8d070')
          px(g, b.x + 1, 9, '#e8d070')
        }
        if (b && b.phase === 'stoop') {
          const f = b.vx >= 0 ? 1 : -1
          if (b.kind === 'hawk') {
            px(g, b.x - 4, b.y - 1, '#6a4a2a', 8, 3)
            px(g, b.x - 2, b.y, '#d8c8a8', 4, 2) // pale breast
            px(g, b.x - 4 * f - (f > 0 ? 3 : 0), b.y - 3, '#5a3a20', 4, 2) // wings swept back
            px(g, b.x - 6 * f - (f > 0 ? 2 : 0), b.y, '#a8522a', 3, 2) // its red tail
            px(g, b.x + 3 * f, b.y - 1, '#e8c040')
          } else {
            px(g, b.x - 7, b.y - 2, '#a89880', 14, 2) // wide, silent wings
            px(g, b.x - 3, b.y - 3, '#b8a890', 6, 6)
            px(g, b.x - 2, b.y - 2, '#d8d0c0', 4, 3) // its face
            px(g, b.x - 1, b.y - 1, '#1a1410')
            px(g, b.x + 1, b.y - 1, '#1a1410')
          }
        }
        if (P.dim) {
          g.fillStyle = `rgba(8,10,24,${P.dim})`
          g.fillRect(0, 0, W, H)
        }
        // how you're doing: lives (as tails), and today's acorns
        for (let k = 0; k < LIVES; k += 1) {
          const c = k < s.lives ? '#b8784a' : 'rgba(60,40,24,0.6)'
          px(g, 4 + k * 7, 3, c, 2, 5)
          px(g, 5 + k * 7, 2, c, 2, 1)
        }
        s.acorns.filter((a) => a.own).forEach((a, k) => {
          const x = W - 6 - k * 6
          if (a.state === 'cached') drawAcorn(g, x, 2)
          else if (a.state === 'lost') px(g, x - 1, 3, 'rgba(60,40,24,0.7)', 3, 3)
          else {
            px(g, x - 1, 2, '#5a4a2a', 3, 1)
            px(g, x - 1, 3, 'rgba(232,216,176,0.5)', 3, 2)
          }
        })
      },

      status: () => {
        let message
        if (s.over) message = s.message
        else if (s.saidT > 0) message = s.said
        else if (s.phase === 'cleared') message = `Every acorn of day ${s.level} accounted for. The days are drawing in…`
        else if (s.phase === 'hurt') message = s.said
        else {
          const own = s.acorns.filter((a) => a.own)
          const home = own.filter((a) => a.state === 'cached').length
          const hint = s.me.carry ? ' · bring it home to the hollow' : acornHere() ? ' · hold Space to gnaw it free' : ''
          message = `Day ${s.level} · ${home} of ${own.length} acorns home${hint}`
        }
        return { score: Math.min(CAP, s.score), over: s.over, message }
      },
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: the acorns in your cache (and, if it came, the carved one). */
  drawKeepsake(g, data, w, h) {
    const n = Math.min(24, data.acorns ?? data.found ?? 0)
    const of = data.acorns != null ? n : Math.min(24, data.of ?? 0) // (an older keepsake: found of buried)
    for (let k = 0; k < of; k += 1) {
      const x = 4 + (k % 8) * 8
      const y = 8 + Math.floor(k / 8) * 12
      g.fillStyle = k < n ? '#a87038' : 'rgba(58,36,20,0.25)'
      g.fillRect(x, y, 4, 4)
      g.fillStyle = k < n ? '#5a4a2a' : 'rgba(58,36,20,0.25)'
      g.fillRect(x, y - 1, 4, 1)
    }
    if (data.carved) {
      g.fillStyle = '#e8d8b0'
      g.fillRect(w - 10, h - 12, 5, 5)
      g.fillStyle = '#3a2a1a'
      g.fillRect(w - 9, h - 10, 1, 1)
      g.fillRect(w - 7, h - 10, 1, 1)
    }
  },
}
