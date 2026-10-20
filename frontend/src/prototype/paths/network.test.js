import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateWoods } from './generator.js'
import { buildNetwork, findRoute, leavingDirection, nearestOnNetwork } from './network.js'
import { createWalker } from './walker.js'

const woods = generateWoods('2026-10-20')
const net = buildNetwork(woods)

describe('findRoute', () => {
  it('agrees with the room graph between clearings', () => {
    for (const [from, links] of Object.entries(woods.roomGraph)) {
      for (const { to, distance } of links) {
        const route = findRoute(net, { node: from }, { node: to })
        assert.ok(route, `${from} -> ${to}`)
        assert.ok(Math.abs(route.cost - distance) < 0.5, `${from} -> ${to}: ${route.cost} vs ${distance}`)
      }
    }
  })

  it('does not walk through a clearing on the way', () => {
    for (const [from, links] of Object.entries(woods.roomGraph)) {
      for (const { to } of links) {
        const { steps } = findRoute(net, { node: from }, { node: to })
        const visited = steps.flatMap(({ edge, s1 }) => [s1 === 0 ? edge.a : s1 === edge.length ? edge.b : null])
        const passed = visited.slice(0, -1).filter((id) => id && net.nodes.get(id).kind === 'clearing')
        assert.deepEqual(passed, [], `${from} -> ${to} passes ${passed}`)
      }
    }
  })

  it('routes to a point in the middle of a path', () => {
    const edge = [...net.edges.values()].find((e) => e.length > 20)
    const route = findRoute(net, { node: 'clearing_1' }, { edge, s: edge.length / 2 }, { throughClearings: true })
    assert.ok(route)
    const last = route.steps[route.steps.length - 1]
    assert.equal(last.edge, edge)
    assert.ok(Math.abs(last.s1 - edge.length / 2) < 1e-6)
  })
})

describe('walker', () => {
  it('walks out of a clearing and along a path with a held direction', () => {
    const start = net.nodes.get('clearing_1')
    const link = start.links[0]
    const dir = leavingDirection(link.edge, link.end)
    const walker = createWalker(net, 'clearing_1')
    const events = []
    for (let i = 0; i < 30; i += 1) events.push(...walker.update(0.1, dir))
    assert.ok(Math.hypot(walker.x - start.x, walker.z - start.z) > 15, 'did not get far')
    assert.ok(events.some((e) => e.type === 'leave' && e.clearing === 'clearing_1'))
  })

  it('auto-walks to the next clearing and enters it', () => {
    const { to } = woods.roomGraph.clearing_1[0]
    const walker = createWalker(net, 'clearing_1')
    assert.ok(walker.walkTo({ node: to }))
    const events = []
    for (let i = 0; i < 2000 && !events.some((e) => e.type === 'enter'); i += 1) events.push(...walker.update(0.05, null))
    assert.deepEqual(
      events.filter((e) => e.type === 'enter' || e.type === 'leave').map((e) => `${e.type}:${e.clearing}`),
      ['leave:clearing_1', `enter:${to}`],
    )
    const c = net.clearings.get(to)
    assert.ok(Math.hypot(walker.x - c.x, walker.z - c.z) < 0.01)
  })

  it('stays put when pressing into the trees', () => {
    const walker = createWalker(net, 'clearing_1')
    const start = net.nodes.get('clearing_1')
    // a direction no path leaves in
    const angles = start.links.map((l) => {
      const d = leavingDirection(l.edge, l.end)
      return Math.atan2(d.z, d.x)
    })
    let best = 0
    let bestGap = -1
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const gap = Math.min(...angles.map((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))))
      if (gap > bestGap) {
        bestGap = gap
        best = a
      }
    }
    if (bestGap < 1.3) return // every direction has a path here; nothing to test
    walker.update(0.5, { x: Math.cos(best), z: Math.sin(best) })
    assert.ok(Math.hypot(walker.x - start.x, walker.z - start.z) < 1e-6)
  })

  it('finds the nearest path to a point', () => {
    const edge = [...net.edges.values()][0]
    const mid = edge.points[Math.floor(edge.points.length / 2)]
    const hit = nearestOnNetwork(net, mid[0] + 0.5, mid[1], 5)
    assert.ok(hit && hit.d < 1)
  })
})
