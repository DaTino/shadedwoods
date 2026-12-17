/**
 * For the tests (and tuning): a squirrel that knows the way. It plans hops between branches using the
 * game's own jump physics (fly), so a hop it finds is one a player can make, and plays by the keys.
 */
import { CARRY, FACE, RUN, canGo, fly } from './cache.js'

const CLIMB_X = FACE + 2
const lands = (r, b) => (b === 'T' ? r.to === 'trunk' : r.to === b)
/** Is x on branch b (or near enough) where a snake lies? */
const snaky = (tree, b, x, pad = 3) => (tree.snakes || []).some((sn) => sn.b === b && x >= sn.x0 - pad && x <= sn.x1 + pad)
const clear = (tree, r, b) => lands(r, b) && (b === 'T' || !snaky(tree, b, r.x))

/** Ways to get from a ('T' for the trunk, or a branch's index) to b, at this speed. */
export function hops(tree, a, b, speed) {
  const { branches } = tree
  const out = []
  if (a === 'T') {
    const B = branches[b]
    if (B.attached) return [{ kind: 'step', y: B.y }]
    for (let y = 24; y <= 108; y += 1) {
      for (const hold of [1, 0, -1]) {
        if ([-1, 0, 1].every((e) => clear(tree, fly(branches, CLIMB_X, y + e, speed, hold, { speed }), b))) out.push({ kind: 'leap', y, hold })
      }
    }
    return out
  }
  const A = branches[a]
  if (b === 'T' && A.attached) return [{ kind: 'home' }]
  for (let x = Math.ceil(A.x0) + 1; x <= A.x1 - 1; x += 1) {
    if (snaky(tree, a, x, 5)) continue // (not from where a snake lies)
    for (const dir of [-1, 0, 1]) {
      for (const hold of [-1, 0, 1]) {
        const ok = [-1, 0, 1].every((e) => {
          const xx = Math.min(A.x1, Math.max(A.x0, x + e))
          return clear(tree, fly(branches, xx, A.y, dir * speed, hold, { speed }), b)
        })
        if (ok) out.push({ kind: 'jump', x, dir, hold })
      }
    }
  }
  // or walk off an end and drop
  for (const [x, dir] of [[A.x0 - 0.5, -1], [A.x1 + 0.5, 1]]) {
    if (dir < 0 && A.attached) continue
    for (const hold of [-1, 0, 1]) {
      if ([-0.4, 0, 0.4].every((e) => clear(tree, fly(branches, x + e * dir, A.y, dir * speed, hold, { speed, vy: 0 }), b))) out.push({ kind: 'drop', dir, hold })
    }
  }
  return out
}

/** The fewest-hop route from a to b, each hop with the ways to make it (null if there isn't one). */
export function plan(tree, a, b, speed, cache = new Map()) {
  const nodes = ['T', ...tree.branches.map((_, i) => i)]
  const prev = new Map([[a, null]])
  const queue = [a]
  const waysOf = (x, y) => {
    const key = `${x}>${y}@${speed}`
    if (!cache.has(key)) cache.set(key, hops(tree, x, y, speed))
    return cache.get(key)
  }
  while (queue.length) {
    const x = queue.shift()
    if (x === b) break
    for (const y of nodes) {
      if (y === x || prev.has(y)) continue
      // only try hops that could be (the planner checks them for real)
      if (x !== 'T' && y !== 'T' && !canGo(tree.branches[x], tree.branches[y])) continue
      if (!waysOf(x, y).length) continue
      prev.set(y, { from: x })
      queue.push(y)
    }
  }
  if (!prev.has(b)) return null
  const route = []
  for (let y = b; prev.get(y); y = prev.get(y).from) route.unshift({ from: prev.get(y).from, to: y, ways: waysOf(prev.get(y).from, y) })
  return route
}

const blank = () => ({ held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), pointer: null })
const key = (k, more = {}) => ({ ...blank(), [k]: true, ...more })

/**
 * A bot that plays The Cache by the keys: to the nearest acorn, gnaw it free, home to the hollow.
 * With `dodge`, it also ducks under birds, and jumps martens. Returns the input for this frame.
 */
export function createBot({ dodge = false } = {}) {
  const cache = new Map()
  let flight = null // the hold to keep while in the air
  let lastTree = null
  return function step(s) {
    if (s.tree !== lastTree) {
      cache.clear()
      lastTree = s.tree
    }
    if (s.phase !== 'play' || s.over) return blank()
    const me = s.me
    const speed = me.carry ? CARRY : RUN
    if (me.state === 'air') {
      const h = flight ?? 0
      return h ? key(h > 0 ? 'right' : 'left') : blank()
    }
    flight = null
    // danger first
    if (dodge && me.state === 'branch') {
      const b = s.bird
      if (b && b.phase === 'stoop' && Math.hypot(b.x - me.x, b.y - me.y) < 40) return key('down')
      if (b && b.phase === 'warn' && b.t > b.warn - 0.25) return key('down')
      const m = s.marten
      if (m && m.b === me.b && m.wait <= 0 && Math.abs(m.x - me.x) < 16 && Math.sign(me.x - m.x) === m.dir) return { ...blank(), up: true, taps: new Set(['up']) }
    }
    // (and it remembers where the snakes lie: see below, when it walks)
    const snakeAhead = (dir) => me.state === 'branch' && s.tree.snakes.some((sn) => sn.b === me.b && (dir > 0 ? sn.x0 - me.x > 0 && sn.x0 - me.x < 6 : me.x - sn.x1 > 0 && me.x - sn.x1 < 6))
    const where = me.state === 'trunk' ? 'T' : me.b
    // where to: home with an acorn, or out to the nearest one waiting
    let goal
    let acorn = null
    if (me.carry) goal = 'T'
    else {
      const waiting = s.acorns.filter((a) => a.own && (a.state === 'twig' || a.state === 'loose'))
      if (!waiting.length) return blank()
      acorn = waiting[0]
      goal = acorn.b
    }
    if (where === goal) {
      if (goal === 'T') {
        const want = s.tree.hollow + 5
        return Math.abs(me.y - want) < 1 ? blank() : key(me.y > want ? 'up' : 'down')
      }
      if (Math.abs(acorn.x - me.x) > 1.5) {
        const d = acorn.x > me.x ? 1 : -1
        if (snakeAhead(d)) return { ...blank(), up: true, [d > 0 ? 'right' : 'left']: true, taps: new Set(['up']) }
        return key(d > 0 ? 'right' : 'left')
      }
      return { ...blank(), space: true, held: true }
    }
    const route = plan(s.tree, where, goal, speed, cache)
    if (!route) return blank()
    const hop = route[0]
    if (where === 'T') {
      const ways = hop.ways
      const way = ways.reduce((best, w) => (Math.abs(w.y - me.y) < Math.abs(best.y - me.y) ? w : best), ways[0])
      if (Math.abs(me.y - way.y) > 0.8) return key(me.y > way.y ? 'up' : 'down')
      if (way.kind === 'step') return key('right')
      flight = way.hold
      return { ...blank(), pressed: true, held: true, space: true, taps: new Set(['button']) }
    }
    const way = hop.ways.reduce((best, w) => {
      const at = (o) => (o.kind === 'jump' ? o.x : o.kind === 'home' ? -1e3 : o.dir < 0 ? -1e3 : 1e3)
      return Math.abs(at(w) - me.x) < Math.abs(at(best) - me.x) ? w : best
    }, hop.ways[0])
    if (way.kind === 'home') return snakeAhead(-1) ? { ...blank(), up: true, left: true, taps: new Set(['up']) } : key('left')
    if (way.kind === 'drop') {
      flight = way.hold
      return key(way.dir > 0 ? 'right' : 'left')
    }
    if (Math.abs(way.x - me.x) > 1.1) {
      const d = way.x > me.x ? 1 : -1
      if (snakeAhead(d)) return { ...blank(), up: true, [d > 0 ? 'right' : 'left']: true, taps: new Set(['up']) }
      return key(d > 0 ? 'right' : 'left')
    }
    flight = way.hold
    const k = { ...blank(), up: true, taps: new Set(['up']) }
    if (way.dir) k[way.dir > 0 ? 'right' : 'left'] = true
    return k
  }
}
