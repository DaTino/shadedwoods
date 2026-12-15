/**
 * Other travellers, seen only as faint distant lights.
 *
 * In the real app the server would apply these rules before sending anything, so exact
 * positions never leave it. The prototype simulates a few wandering shades and applies the
 * same rules locally:
 *   - only shades on the paths (never in clearings), and never near a clearing's mouth,
 *     so you can't see who went into which clearing
 *   - only beyond minDistance: lights recede as you approach, so you can't walk up to one
 *   - only within maxDistance
 *   - delayed and jittered, uncoloured, and with no stable identity between updates
 */
import { edgePoint, findRoute } from './network.js'
import { makeNoise1D, makeRng } from './rng.js'

export const WISP_RULES = {
  minDistance: 34,
  maxDistance: 140,
  hideNearClearing: 14, // beyond the glade's radius
  lagSeconds: 2.5,
  jitter: 4,
}

/** linger: [min, max] seconds a traveller stays in a clearing before walking on. */
export function createWispSim(net, seed, count = 10, rules = WISP_RULES, { linger = [8, 30] } = {}) {
  const rng = makeRng(`${seed}/wisps`)
  const clearingIds = [...net.clearings.keys()]
  let time = 0
  const npcs = Array.from({ length: count }, () => {
    const at = rng.pick(clearingIds)
    const c = net.clearings.get(at)
    return {
      at,
      wait: rng.range(0, linger[1] / 3),
      steps: null,
      edge: null,
      s: 0,
      x: c.x,
      z: c.z,
      speed: rng.range(8, 11),
      history: [],
      nx: makeNoise1D(rng),
      nz: makeNoise1D(rng),
      phase: rng.range(0, 100),
    }
  })

  function advance(npc, budget) {
    while (budget > 0 && npc.steps?.length) {
      const step = npc.steps[0]
      if (npc.edge !== step.edge) {
        npc.edge = step.edge
        npc.s = step.s0
      }
      const dir = Math.sign(step.s1 - npc.s)
      const room = Math.abs(step.s1 - npc.s)
      if (budget < room) {
        npc.s += dir * budget
        budget = 0
      } else {
        npc.s = step.s1
        budget -= room
        npc.steps.shift()
      }
      const p = edgePoint(npc.edge, npc.s)
      npc.x = p.x
      npc.z = p.z
    }
    if (npc.steps && !npc.steps.length) {
      npc.steps = null
      npc.edge = null
      npc.wait = rng.range(...linger) // linger in the clearing
    }
  }

  function update(dt) {
    time += dt
    for (const npc of npcs) {
      if (npc.steps) {
        advance(npc, npc.speed * dt)
      } else if ((npc.wait -= dt) <= 0) {
        const options = net.woods.roomGraph[npc.at]
        const target = options.length ? rng.pick(options).to : null
        const route = target && findRoute(net, { node: npc.at }, { node: target })
        if (route) {
          npc.steps = route.steps.map((s) => ({ ...s }))
          npc.at = target
        } else {
          npc.wait = 5
        }
      }
      const last = npc.history[npc.history.length - 1]
      if (!last || time - last.t >= 0.25) npc.history.push({ t: time, x: npc.x, z: npc.z, travelling: !!npc.steps })
      while (npc.history.length && time - npc.history[0].t > rules.lagSeconds + 2) npc.history.shift()
    }
  }

  const smoothstep = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  /** What a shade at `viewer` gets to see: [{x, z, alpha}], already filtered and fuzzed. skip(npc): leave one out. */
  function visibleFrom(viewer, skip = null) {
    const out = []
    for (const npc of npcs) {
      if (skip?.(npc)) continue
      const sample = npc.history.find((h) => h.t >= time - rules.lagSeconds)
      if (!sample?.travelling) continue
      const x = sample.x + rules.jitter * npc.nx(npc.phase + time * 0.35)
      const z = sample.z + rules.jitter * npc.nz(npc.phase + time * 0.35)
      const nearMouth = [...net.clearings.values()].some((c) => Math.hypot(x - c.x, z - c.z) < c.r + rules.hideNearClearing)
      if (nearMouth) continue
      const d = Math.hypot(x - viewer.x, z - viewer.z)
      if (d < rules.minDistance || d > rules.maxDistance) continue
      const alpha =
        smoothstep(rules.maxDistance, rules.maxDistance - 25, d) * smoothstep(rules.minDistance, rules.minDistance + 16, d)
      out.push({ x, z, alpha })
    }
    return out
  }

  return { update, visibleFrom, npcs }
}
