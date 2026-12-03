/**
 * A shade walking the woods. Movement is always on the path network: holding a direction
 * follows the path you're on through its bends; at a junction you take the branch that best
 * matches the direction you're pressing (or stop if none does). walkTo() follows a route.
 *
 * update() returns events: enter / leave a clearing, reach a dead end, finish a route.
 */
import { edgePoint, findRoute, leavingDirection } from './network.js'

export const WALK_SPEED = 10 // world units per second
export const HURRY_SPEED = 15 // the fastest anyone can go; the server's travel-time floor uses this

export function createWalker(net, startNode) {
  const start = net.nodes.get(startNode)
  const w = {
    node: startNode,
    edge: null,
    s: 0,
    sign: 0,
    cameFrom: null,
    route: null,
    inside: start.clearing ?? null, // the clearing whose glade we're standing in
    x: start.x,
    z: start.z,
  }

  function place() {
    const p = w.edge ? edgePoint(w.edge, w.s) : net.nodes.get(w.node)
    w.x = p.x
    w.z = p.z
  }

  /** Returns true if walking should stop here. */
  function arriveAt(nodeId, events) {
    const node = net.nodes.get(nodeId)
    w.cameFrom = w.edge
    w.node = nodeId
    w.edge = null
    if (node.kind === 'clearing' && node.clearing !== w.inside) {
      w.inside = node.clearing
      events.push({ type: 'enter', clearing: node.clearing })
      return halt()
    }
    if (node.kind === 'end') {
      events.push({ type: 'deadEnd', node: nodeId, landmark: node.landmark })
      return halt()
    }
    return false
  }

  function halt() {
    w.sign = 0
    w.route = null
    return true
  }

  function takeLink(link) {
    w.edge = link.edge
    w.node = null
    w.s = link.end === 'a' ? 0 : link.edge.length
    w.sign = link.end === 'a' ? 1 : -1
  }

  function bestExit(input) {
    let best = null
    let bestScore = 0.35
    for (const link of net.nodes.get(w.node).links) {
      const d = leavingDirection(link.edge, link.end)
      const score = d.x * input.x + d.z * input.z - (link.edge === w.cameFrom ? 0.2 : 0)
      if (score > bestScore) {
        best = link
        bestScore = score
      }
    }
    return best
  }

  function walkManually(budget, input, events) {
    for (let guard = 0; budget > 1e-6 && guard < 8; guard += 1) {
      if (!w.edge) {
        const link = bestExit(input)
        if (!link) return
        takeLink(link)
      }
      const p = edgePoint(w.edge, w.s)
      const along = input.x * p.tx + input.z * p.tz // > 0: towards the edge's far end
      if (w.sign === 0) {
        if (Math.abs(along) < 0.3) return
        w.sign = Math.sign(along)
      } else {
        // Keep going round bends while the input isn't pointing back the way we came.
        const rel = along * w.sign
        if (rel < -0.45) w.sign = -w.sign
        else if (rel < -0.2) return
      }
      const goal = w.sign > 0 ? w.edge.length : 0
      const room = Math.abs(goal - w.s)
      if (budget < room) {
        w.s += w.sign * budget
        return
      }
      budget -= room
      w.s = goal
      if (arriveAt(w.sign > 0 ? w.edge.b : w.edge.a, events)) return
    }
  }

  function followRoute(budget, events) {
    while (budget > 1e-6 && w.route?.length) {
      const step = w.route[0]
      if (w.edge !== step.edge) {
        w.edge = step.edge
        w.node = null
        w.s = step.s0
      }
      const dir = Math.sign(step.s1 - w.s)
      const room = Math.abs(step.s1 - w.s)
      w.sign = dir || w.sign
      if (budget < room) {
        w.s += dir * budget
        return
      }
      budget -= room
      w.s = step.s1
      w.route.shift()
      const atEnd = w.s <= 1e-6 ? w.edge.a : w.s >= w.edge.length - 1e-6 ? w.edge.b : null
      if (atEnd && arriveAt(atEnd, events)) return
      if (!w.route.length) {
        w.route = null
        events.push({ type: 'arrived' })
      }
    }
  }

  return {
    state: w,
    get x() {
      return w.x
    },
    get z() {
      return w.z
    },
    get walking() {
      return !!w.route
    },

    /** input: unit vector {x, z} or null. */
    update(dt, input, hurry = false) {
      const events = []
      const budget = (hurry ? HURRY_SPEED : WALK_SPEED) * dt
      if (input && w.route) w.route = null // pressing a direction takes over from auto-walk
      if (w.route) followRoute(budget, events)
      else if (input) walkManually(budget, input, events)
      place()
      if (w.inside) {
        const c = net.clearings.get(w.inside)
        if (Math.hypot(w.x - c.x, w.z - c.z) > c.r + 1.5) {
          events.push({ type: 'leave', clearing: w.inside })
          w.inside = null
        }
      }
      return events
    },

    /** Auto-walk to {edge, s} or {node}. Returns false if there's no way there. */
    walkTo(target) {
      const from = w.edge ? { edge: w.edge, s: w.s } : { node: w.node }
      const opts = { passThrough: w.inside ? [w.inside] : [] }
      const route = findRoute(net, from, target, opts) || findRoute(net, from, target, { throughClearings: true })
      if (!route) return false
      w.route = route.steps.map((s) => ({ ...s }))
      return true
    },

    stop() {
      w.route = null
      w.sign = 0
    },
  }
}
