/** Runtime view of a woods map for walking it: lookups, nearest point, shortest routes. */
import { closestPoint, cumulative, pointAt } from './geometry.js'

export function buildNetwork(woods) {
  const nodes = new Map(woods.nodes.map((n) => [n.id, { ...n, links: [] }]))
  const edges = new Map()
  for (const e of woods.edges) {
    const cum = cumulative(e.points)
    const edge = { ...e, cum, length: cum[cum.length - 1] }
    edges.set(e.id, edge)
    nodes.get(e.a).links.push({ edge, end: 'a' })
    nodes.get(e.b).links.push({ edge, end: 'b' })
  }
  return { woods, nodes, edges, clearings: new Map(woods.clearings.map((c) => [c.id, c])) }
}

export const edgePoint = (edge, s) => pointAt(edge.points, edge.cum, s)

/** Unit direction of travel when leaving `end` ('a' or 'b') of an edge, looking a few units ahead. */
export function leavingDirection(edge, end, look = 4) {
  const s0 = end === 'a' ? 0 : edge.length
  const s1 = end === 'a' ? Math.min(look, edge.length) : Math.max(0, edge.length - look)
  const p0 = edgePoint(edge, s0)
  const p1 = edgePoint(edge, s1)
  const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1
  return { x: (p1.x - p0.x) / len, z: (p1.z - p0.z) / len }
}

/** Closest point on any path to (x, z), within maxDist: {edge, s, d, x, z} or null. */
export function nearestOnNetwork(net, x, z, maxDist = Infinity) {
  let best = null
  for (const edge of net.edges.values()) {
    const c = closestPoint(edge.points, edge.cum, [x, z])
    if (c.d < maxDist && (!best || c.d < best.d)) best = { edge, s: c.s, d: c.d, x: c.x, z: c.z }
  }
  return best
}

/**
 * Shortest walk between two positions, each {node} or {edge, s}.
 * Returns {cost, steps: [{edge, s0, s1}]} (walk each edge from s0 to s1), or null.
 * Clearings are entered, not walked through, unless listed in `passThrough`
 * (e.g. the clearing you're standing in) or `throughClearings` is set.
 */
export function findRoute(net, from, to, { passThrough = [], throughClearings = false } = {}) {
  const canPass = (id) => {
    const node = net.nodes.get(id)
    return throughClearings || node.kind !== 'clearing' || id === from.node || passThrough.includes(node.clearing)
  }
  const ends = (pos, outward) =>
    pos.node
      ? [{ node: pos.node, cost: 0, step: null }]
      : [
          { node: pos.edge.a, cost: pos.s, step: outward ? { edge: pos.edge, s0: pos.s, s1: 0 } : { edge: pos.edge, s0: 0, s1: pos.s } },
          {
            node: pos.edge.b,
            cost: pos.edge.length - pos.s,
            step: outward ? { edge: pos.edge, s0: pos.s, s1: pos.edge.length } : { edge: pos.edge, s0: pos.edge.length, s1: pos.s },
          },
        ]

  let best = null
  if (from.edge && to.edge && from.edge === to.edge) {
    best = { cost: Math.abs(to.s - from.s), steps: [{ edge: from.edge, s0: from.s, s1: to.s }] }
  }

  const dist = new Map()
  const prev = new Map()
  const queue = []
  for (const src of ends(from, true)) {
    if (src.cost < (dist.get(src.node) ?? Infinity)) {
      dist.set(src.node, src.cost)
      prev.set(src.node, { node: null, step: src.step })
      queue.push([src.cost, src.node])
    }
  }
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0])
    const [d, id] = queue.shift()
    if (d > dist.get(id) || !canPass(id)) continue
    for (const { edge, end } of net.nodes.get(id).links) {
      const other = end === 'a' ? edge.b : edge.a
      const nd = d + edge.length
      if (nd < (dist.get(other) ?? Infinity)) {
        dist.set(other, nd)
        prev.set(other, { node: id, step: end === 'a' ? { edge, s0: 0, s1: edge.length } : { edge, s0: edge.length, s1: 0 } })
        queue.push([nd, other])
      }
    }
  }

  for (const sink of ends(to, false)) {
    const d = dist.get(sink.node)
    if (d == null) continue
    // Reaching a target on a path by going through a clearing at its end means entering it.
    if (sink.step && !canPass(sink.node)) continue
    const total = d + sink.cost
    if (best && total >= best.cost) continue
    const steps = []
    for (let id = sink.node; id != null; id = prev.get(id).node) {
      const { step } = prev.get(id)
      if (step) steps.unshift(step)
    }
    if (sink.step) steps.push(sink.step)
    best = { cost: total, steps }
  }
  return best
}
