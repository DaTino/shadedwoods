/**
 * Procedural woods between the clearings.
 *
 * generateWoods(seed) grows a day's woods: the 3×3 clearings stay where the grid puts them
 * (with a little jitter), and between them winding paths, trails, crossings, dead ends and a
 * stream with bridges are generated from the seed. Pure and deterministic: no DOM, no clock,
 * so the same code can run in the browser, in tests, or be ported to the World Service.
 *
 * Coordinates are world units on a plane: x east, z south (screen-down). A 3D view would put
 * these on the ground plane (y up). See shaded_woods_paths_design.md for the map schema.
 */
import { makeNoise1D, makeRng } from './rng.js'
import {
  catmullRom,
  closestPoint,
  cumulative,
  dist,
  pointAt,
  polylineIntersections,
  resample,
  slice,
  smooth,
} from './geometry.js'
import { clearingsFor } from './rooms.js'

export const MAP_VERSION = 1

export const DEFAULTS = {
  grid: 3,
  cell: 150, // world units per grid cell (was 110: widened so there's real woods between places)
  clearingRadius: [11, 14],
  clearingJitter: 14,
  pathAmplitude: 0.32, // how far main paths wander from the straight line, × their length
  spacing: 1.5, // polyline sample spacing
  extraLinkChance: 0.4, // chance each non-tree neighbour pair also gets a path
  diagonalChance: 0.3, // chance a 2×2 block gets one diagonal path
  bothDiagonalsChance: 0.12, // ... or both, which cross: a crossroads
  connectorTrails: [2, 4], // trails that wander from one path to another
  deadEndTrails: [3, 5], // trails that end at a landmark or the water
  minBridgeAngle: 35, // degrees; paths cross the stream roughly head-on
  junctionMerge: 4, // crossings closer than this become one junction
}

const LANDMARK_KINDS = ['stone', 'mushrooms', 'hollow', 'shrine', 'log', 'well']

export function generateWoods(seed, { rooms = clearingsFor(seed), ...overrides } = {}) {
  const cfg = { ...DEFAULTS, ...overrides }
  const rng = makeRng(seed)
  const size = cfg.grid * cfg.cell
  const stats = { retries: 0, fallbacks: 0, droppedLinks: 0 }
  const nodes = makeNodeRegistry()

  const clearings = placeClearings(rng.fork('clearings'), rooms, cfg)
  clearings.forEach((c) => nodes.add('clearing', [c.x, c.z], { id: c.id, clearing: c.id }))
  const stream = carveStream(rng.fork('stream'), clearings, cfg, size)

  const ctx = { cfg, size, clearings, stream, nodes, stats, polylines: [] }
  const prng = rng.fork('paths')
  for (const { pair: [a, b], required } of chooseLinks(rng.fork('links'), clearings, cfg)) {
    const points = mainPathPoints(prng, a, b, required, ctx)
    if (points) ctx.polylines.push(makePolyline('path', points, a.id, b.id))
  }
  addConnectorTrails(rng.fork('connectors'), ctx)
  addDeadEndTrails(rng.fork('dead-ends'), ctx)
  addCrossings(ctx)

  const root = nodes.merge(cfg.junctionMerge)
  const edges = splitIntoEdges(ctx, root)
  const usedNodes = new Set(edges.flatMap((e) => [e.a, e.b]))
  const nodeList = nodes.list().filter((n) => usedNodes.has(n.id))
  const bridges = placeBridges(edges, stream)
  const roomGraph = buildRoomGraph(clearings, nodeList, edges)

  const landmarks = nodeList
    .filter((n) => n.landmark)
    .map((n) => ({ node: n.id, x: n.x, z: n.z, kind: n.landmark }))

  return {
    version: MAP_VERSION,
    seed: String(seed),
    size,
    clearings: clearings.map((c) => ({ ...c, mouths: mouthsOf(c, edges) })),
    stream: { flow: stream.flow, width: round(stream.width), points: stream.points.map(roundPoint) },
    nodes: nodeList.map(({ members, ...n }) => ({ ...n, x: round(n.x), z: round(n.z) })),
    edges: edges.map((e) => ({ ...e, length: round(e.length), points: e.points.map(roundPoint) })),
    bridges,
    landmarks,
    roomGraph,
    stats: {
      ...stats,
      paths: ctx.polylines.filter((p) => p.kind === 'path').length,
      trails: ctx.polylines.filter((p) => p.kind === 'trail').length,
      junctions: nodeList.filter((n) => n.kind === 'junction').length,
      crossings: nodeList.filter((n) => n.crossing).length,
      bridges: bridges.filter((b) => b.kind === 'bridge').length,
      stones: bridges.filter((b) => b.kind === 'stones').length,
      deadEnds: landmarks.length,
      totalLength: round(edges.reduce((sum, e) => sum + e.length, 0)),
    },
  }
}

// ---------------------------------------------------------------- clearings, stream, links

function placeClearings(rng, rooms, cfg) {
  return rooms.slice(0, cfg.grid * cfg.grid).map((room, i) => {
    const col = i % cfg.grid
    const row = Math.floor(i / cfg.grid)
    return {
      id: room.id,
      name: room.name,
      col,
      row,
      x: round((col + 0.5) * cfg.cell + rng.range(-cfg.clearingJitter, cfg.clearingJitter)),
      z: round((row + 0.5) * cfg.cell + rng.range(-cfg.clearingJitter, cfg.clearingJitter)),
      r: round(rng.range(...cfg.clearingRadius)),
    }
  })
}

/**
 * One stream crossing the whole map along an internal grid line, meandering between the
 * clearings, so it splits the woods in two and the bridges matter. It is a function of the
 * "along" axis (z when it flows south, x when it flows east), which makes "which bank is this
 * on?" a simple comparison.
 */
function carveStream(rng, clearings, cfg, size) {
  const flow = rng.chance(0.5) ? 'south' : 'east'
  const line = rng.int(1, cfg.grid - 1) * cfg.cell
  const width = rng.range(5, 7)
  const amp = cfg.cell * 0.2
  const n1 = makeNoise1D(rng)
  const n2 = makeNoise1D(rng)
  const phase = rng.range(0, 200)
  const STEP = 2
  const START = -20
  const toUA = (c) => (flow === 'south' ? [c.z, c.x] : [c.x, c.z])

  let across = []
  for (let u = START; u <= size + 20; u += STEP) {
    let a = line + amp * (0.7 * n1(phase + u / 55) + 0.3 * n2(phase + u / 21))
    for (const c of clearings) {
      const [cu, ca] = toUA(c)
      const minD = c.r + width / 2 + 9
      const du = u - cu
      if (Math.abs(du) < minD) {
        const allowed = Math.sqrt(minD * minD - du * du)
        if (Math.abs(a - ca) < allowed) a = ca + Math.sign(a - ca || 1) * allowed
      }
    }
    across.push(a)
  }
  for (let it = 0; it < 3; it += 1) {
    across = across.map((a, i) => (i === 0 || i === across.length - 1 ? a : 0.25 * across[i - 1] + 0.5 * a + 0.25 * across[i + 1]))
  }

  const acrossAt = (u) => {
    const f = (u - START) / STEP
    const i = Math.max(0, Math.min(across.length - 2, Math.floor(f)))
    const t = Math.max(0, Math.min(1, f - i))
    return across[i] + (across[i + 1] - across[i]) * t
  }
  const points = across.map((a, i) => {
    const u = START + i * STEP
    return flow === 'south' ? [a, u] : [u, a]
  })
  return {
    flow,
    width,
    points,
    cum: cumulative(points),
    /** -1 or 1: which bank p is on. */
    side: (p) => {
      const [u, a] = flow === 'south' ? [p[1], p[0]] : [p[0], p[1]]
      return a < acrossAt(u) ? -1 : 1
    },
  }
}

/** A random spanning tree over grid neighbours (so everything connects), plus extras and diagonals. */
function chooseLinks(rng, clearings, cfg) {
  const g = cfg.grid
  const at = (col, row) => clearings[row * g + col]
  const ortho = []
  for (let row = 0; row < g; row += 1) {
    for (let col = 0; col < g; col += 1) {
      if (col + 1 < g) ortho.push([at(col, row), at(col + 1, row)])
      if (row + 1 < g) ortho.push([at(col, row), at(col, row + 1)])
    }
  }
  const parent = new Map(clearings.map((c) => [c.id, c.id]))
  const find = (id) => {
    while (parent.get(id) !== id) id = parent.get(id)
    return id
  }
  // Tree links are required (they keep every clearing reachable); the rest are optional.
  const links = []
  const spare = []
  for (const pair of rng.shuffle(ortho)) {
    const [ra, rb] = [find(pair[0].id), find(pair[1].id)]
    if (ra !== rb) {
      parent.set(ra, rb)
      links.push({ pair, required: true })
    } else {
      spare.push(pair)
    }
  }
  for (const pair of spare) if (rng.chance(cfg.extraLinkChance)) links.push({ pair, required: false })
  for (let row = 0; row < g - 1; row += 1) {
    for (let col = 0; col < g - 1; col += 1) {
      const down = [at(col, row), at(col + 1, row + 1)]
      const up = [at(col + 1, row), at(col, row + 1)]
      const r = rng.next()
      const chosen = r < cfg.bothDiagonalsChance ? [down, up] : r < cfg.bothDiagonalsChance + cfg.diagonalChance ? [rng.chance(0.5) ? down : up] : []
      chosen.forEach((pair) => links.push({ pair, required: false }))
    }
  }
  return links
}

// ---------------------------------------------------------------- paths and trails

function makePolyline(kind, points, start, end) {
  const cum = cumulative(points)
  return { kind, points, cum, length: cum[cum.length - 1], start, end, splits: [] }
}

const streamCrossings = (points, stream) => polylineIntersections(points, cumulative(points), stream.points, stream.cum)

const nearClearing = (p, clearings, extra) => clearings.some((c) => dist(p, [c.x, c.z]) < c.r + extra)

/** Junctions belong on dry land: is p too close to the water to put one there? */
const nearStream = (p, stream) => closestPoint(stream.points, stream.cum, p).d < stream.width / 2 + 4

/** Would these points cross an existing path or trail at (or next to) the water? */
function crossesNearStream(points, polylines, stream) {
  const cum = cumulative(points)
  return polylines.some((other) =>
    polylineIntersections(points, cum, other.points, other.cum).some((hit) => nearStream([hit.x, hit.z], stream)),
  )
}

/** A path from a to b that wanders side to side (tapering to straight at the ends). */
function windingPoints(rng, a, b, { amp, avoid, margin, spacing, size, wiggle = 2.2 }) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const L = Math.hypot(dx, dz) || 1
  const [ux, uz] = [dx / L, dz / L]
  const [nx, nz] = [-uz, ux]
  const noise = makeNoise1D(rng)
  const phase = rng.range(0, 200)
  const k = Math.max(3, Math.round(L / 16))
  const ctrl = [a]
  for (let i = 1; i < k; i += 1) {
    const t = i / k
    const off = amp * L * noise(phase + t * wiggle) * Math.sin(Math.PI * t)
    const along = rng.range(-0.03, 0.03) * L
    ctrl.push([a[0] + dx * t + nx * off + ux * along, a[1] + dz * t + nz * off + uz * along])
  }
  ctrl.push(b)
  let pts = detour(catmullRom(ctrl, spacing), avoid, margin, [ux, uz], [nx, nz])
  pts = smooth(pts, 2)
  // Detours leave the path on one side of each glade, so a gentle radial push is now safe.
  pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : pushOut(p, avoid, margin - 1.5)))
  pts = pts.map(([x, z]) => [clamp(x, 6, size - 6), clamp(z, 6, size - 6)])
  return resample(pts, spacing)
}

/**
 * Bend a path around glades it would cut through, always to the side it already leans
 * (pushing radially would split a path aimed at a glade's centre to both sides of it).
 */
function detour(points, circles, margin, [ux, uz], [nx, nz]) {
  let pts = points
  for (const c of circles) {
    const min = c.r + margin
    let closest = null
    for (const p of pts) {
      const d = Math.hypot(p[0] - c.x, p[1] - c.z)
      if (!closest || d < closest.d) closest = { p, d }
    }
    if (closest.d >= min) continue
    const side = Math.sign((closest.p[0] - c.x) * nx + (closest.p[1] - c.z) * nz) || 1
    pts = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return p
      const along = (p[0] - c.x) * ux + (p[1] - c.z) * uz
      const lat = (p[0] - c.x) * nx + (p[1] - c.z) * nz
      if (Math.abs(along) >= min) return p
      const need = Math.sqrt(min * min - along * along)
      if (lat * side >= need) return p
      return [c.x + ux * along + nx * side * need, c.z + uz * along + nz * side * need]
    })
  }
  return pts
}

function pushOut(p, circles, margin) {
  let [x, z] = p
  for (const c of circles) {
    const d = Math.hypot(x - c.x, z - c.z)
    const min = c.r + margin
    if (d < min) {
      const k = min / (d || 1)
      x = c.x + (x - c.x) * k
      z = c.z + (z - c.z) * k
    }
  }
  return [x, z]
}

/**
 * Main path between two clearings; crosses the stream exactly when they're on opposite banks,
 * and never meets another path in the water. An optional link that can't manage that is
 * dropped (returns null); a required one falls back to its last attempt.
 */
function mainPathPoints(rng, a, b, required, ctx) {
  const { cfg, size, clearings, stream, stats, polylines } = ctx
  const A = [a.x, a.z]
  const B = [b.x, b.z]
  const expected = stream.side(A) !== stream.side(B) ? 1 : 0
  const avoid = clearings.filter((c) => c !== a && c !== b)
  let points
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const amp = cfg.pathAmplitude * 0.8 ** attempt
    points = windingPoints(rng, A, B, { amp, avoid, margin: 7, spacing: cfg.spacing, size })
    const crossings = streamCrossings(points, stream)
    const ok =
      crossings.length === expected &&
      crossings.every((c) => c.angle >= cfg.minBridgeAngle) &&
      !crossesNearStream(points, polylines, stream)
    if (ok) return points
    stats.retries += 1
  }
  if (!required) {
    stats.droppedLinks += 1
    return null
  }
  stats.fallbacks += 1
  return points
}

/** Fraction of a trail's middle that runs alongside another polyline (we don't want shadows). */
function hugs(points, other) {
  const cum = cumulative(points)
  const total = cum[cum.length - 1]
  let near = 0
  let counted = 0
  points.forEach((p, i) => {
    if (cum[i] < 8 || cum[i] > total - 8) return
    counted += 1
    if (closestPoint(other.points, other.cum, p).d < 4) near += 1
  })
  return counted ? near / counted : 0
}

function randomPointOn(rng, poly, lo, hi) {
  const s = rng.range(lo, hi) * poly.length
  const p = pointAt(poly.points, poly.cum, s)
  return { s, p: [p.x, p.z], tangent: [p.tx, p.tz] }
}

/** Trails that leave one path and wander to another: these make most of the crossings and loops. */
function addConnectorTrails(rng, ctx) {
  const { cfg, size, clearings, stream, nodes, polylines } = ctx
  const want = rng.int(...cfg.connectorTrails)
  let made = 0
  for (let attempt = 0; attempt < want * 10 && made < want; attempt += 1) {
    const from = rng.pick(polylines.filter((p) => p.kind === 'path'))
    const start = randomPointOn(rng, from, 0.2, 0.8)
    if (nearClearing(start.p, clearings, 14) || nearStream(start.p, stream)) continue

    const candidates = []
    for (const other of polylines) {
      if (other === from) continue
      for (let s = 6; s < other.length - 6; s += 6) {
        const q = pointAt(other.points, other.cum, s)
        const p = [q.x, q.z]
        const d = dist(start.p, p)
        if (d >= 35 && d <= 85 && !nearClearing(p, clearings, 14) && !nearStream(p, stream)) candidates.push({ other, s, p })
      }
    }
    if (!candidates.length) continue
    const target = rng.pick(candidates)

    const points = windingPoints(rng, start.p, target.p, {
      amp: 0.3,
      avoid: clearings,
      margin: 6,
      spacing: cfg.spacing,
      size,
      wiggle: 3,
    })
    const crossings = streamCrossings(points, stream)
    const expected = stream.side(start.p) !== stream.side(target.p) ? 1 : 0
    if (crossings.length !== expected || crossings.some((c) => c.angle < 30)) continue
    if (crossesNearStream(points, polylines, stream)) continue
    if (hugs(points, from) > 0.15 || hugs(points, target.other) > 0.15) continue

    const j1 = nodes.add('junction', start.p)
    from.splits.push({ s: start.s, node: j1 })
    const j2 = nodes.add('junction', target.p)
    target.other.splits.push({ s: target.s, node: j2 })
    polylines.push(makePolyline('trail', points, j1, j2))
    made += 1
  }
}

/** Short trails into the trees that end somewhere worth finding (or at the water's edge). */
function addDeadEndTrails(rng, ctx) {
  const { cfg, size, clearings, stream, nodes, polylines } = ctx
  const want = rng.int(...cfg.deadEndTrails)
  const kinds = rng.shuffle(LANDMARK_KINDS)
  let made = 0
  for (let attempt = 0; attempt < want * 12 && made < want; attempt += 1) {
    const from = rng.pick(polylines)
    const start = randomPointOn(rng, from, 0.15, 0.85)
    if (nearClearing(start.p, clearings, 12) || nearStream(start.p, stream)) continue
    const angle = Math.atan2(start.tangent[1], start.tangent[0]) + (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2) + rng.range(-0.6, 0.6)
    const len = rng.range(22, 45)
    const end = [start.p[0] + Math.cos(angle) * len, start.p[1] + Math.sin(angle) * len]
    if (end[0] < 12 || end[1] < 12 || end[0] > size - 12 || end[1] > size - 12) continue
    if (nearClearing(end, clearings, 12) || nearStream(end, stream)) continue
    if (polylines.some((p) => closestPoint(p.points, p.cum, end).d < 12)) continue

    let points = windingPoints(rng, start.p, end, {
      amp: 0.28,
      avoid: clearings,
      margin: 6,
      spacing: cfg.spacing,
      size,
      wiggle: 2.5,
    })
    let landmark = kinds[made % kinds.length]
    const crossings = streamCrossings(points, stream)
    if (crossings.length) {
      // No bridge out here: the trail stops on the bank, just clear of the water.
      const cum = cumulative(points)
      let stop = crossings[0].sA
      while (stop > 0) {
        const p = pointAt(points, cum, stop)
        if (closestPoint(stream.points, stream.cum, [p.x, p.z]).d >= stream.width / 2 + 2.5) break
        stop -= 0.5
      }
      if (stop < 12) continue
      points = slice(points, cum, 0, stop)
      landmark = 'bank'
    }
    if (crossesNearStream(points, polylines, stream)) continue
    const j = nodes.add('junction', start.p)
    from.splits.push({ s: start.s, node: j })
    const d = nodes.add('end', points[points.length - 1], { landmark })
    polylines.push(makePolyline('trail', points, j, d))
    made += 1
  }
}

/** Wherever two paths cross, they meet at a junction you can turn at. */
function addCrossings(ctx) {
  const { clearings, nodes, polylines } = ctx
  for (let i = 0; i < polylines.length; i += 1) {
    for (let j = i + 1; j < polylines.length; j += 1) {
      const A = polylines[i]
      const B = polylines[j]
      for (const hit of polylineIntersections(A.points, A.cum, B.points, B.cum)) {
        if (hit.sA < 2.5 || hit.sA > A.length - 2.5 || hit.sB < 2.5 || hit.sB > B.length - 2.5) continue
        // Paths converging on a glade simply meet in it.
        if (nearClearing([hit.x, hit.z], clearings, 6)) continue
        const node = nodes.add('junction', [hit.x, hit.z], { crossing: true })
        A.splits.push({ s: hit.sA, node })
        B.splits.push({ s: hit.sB, node })
      }
    }
  }
}

// ---------------------------------------------------------------- graph

function makeNodeRegistry() {
  const nodes = new Map()
  const counters = { junction: 0, end: 0 }
  const prefix = { junction: 'j', end: 'd' }
  return {
    add(kind, p, { id, ...extra } = {}) {
      const nodeId = id ?? `${prefix[kind]}${counters[kind]++}`
      nodes.set(nodeId, { id: nodeId, kind, x: p[0], z: p[1], ...extra })
      return nodeId
    },
    get: (id) => nodes.get(id),
    list: () => [...nodes.values()],
    /** Union junctions closer than `radius`; returns id -> surviving id. */
    merge(radius) {
      const parent = new Map([...nodes.keys()].map((id) => [id, id]))
      const find = (id) => {
        while (parent.get(id) !== id) id = parent.get(id)
        return id
      }
      const junctions = [...nodes.values()].filter((n) => n.kind === 'junction')
      for (let i = 0; i < junctions.length; i += 1) {
        for (let j = i + 1; j < junctions.length; j += 1) {
          const a = junctions[i]
          const b = junctions[j]
          if (Math.hypot(a.x - b.x, a.z - b.z) < radius) parent.set(find(b.id), find(a.id))
        }
      }
      const groups = new Map()
      for (const id of nodes.keys()) {
        const r = find(id)
        if (!groups.has(r)) groups.set(r, [])
        groups.get(r).push(nodes.get(id))
      }
      for (const [r, members] of groups) {
        if (members.length === 1) continue
        const keep = nodes.get(r)
        keep.x = members.reduce((s, m) => s + m.x, 0) / members.length
        keep.z = members.reduce((s, m) => s + m.z, 0) / members.length
        keep.crossing = members.some((m) => m.crossing)
        members.forEach((m) => m.id !== r && nodes.delete(m.id))
      }
      return (id) => find(id)
    },
  }
}

function splitIntoEdges(ctx, root) {
  const { nodes, polylines } = ctx
  const edges = []
  for (const poly of polylines) {
    const splits = [{ s: 0, node: poly.start }, ...poly.splits, { s: poly.length, node: poly.end }]
      .map((sp) => ({ s: sp.s, node: root(sp.node) }))
      .sort((a, b) => a.s - b.s)
    const stops = []
    for (const sp of splits) {
      const prev = stops[stops.length - 1]
      if (prev && prev.node === sp.node && sp.s - prev.s < 8) continue
      stops.push(sp)
    }
    for (let k = 0; k < stops.length - 1; k += 1) {
      const a = stops[k]
      const b = stops[k + 1]
      const points = slice(poly.points, poly.cum, a.s, b.s)
      if (points.length < 2) continue
      const na = nodes.get(a.node)
      const nb = nodes.get(b.node)
      points[0] = [na.x, na.z]
      points[points.length - 1] = [nb.x, nb.z]
      const cum = cumulative(points)
      const length = cum[cum.length - 1]
      if (length < 1.5 || (a.node === b.node && length < 12)) continue
      edges.push({ id: `e${edges.length}`, a: a.node, b: b.node, kind: poly.kind, length, points })
    }
  }
  return edges
}

function placeBridges(edges, stream) {
  const bridges = []
  for (const edge of edges) {
    const cum = cumulative(edge.points)
    const kind = edge.kind === 'path' ? 'bridge' : 'stones'
    edge.bridges = polylineIntersections(edge.points, cum, stream.points, stream.cum).map((hit) => {
      const p = pointAt(edge.points, cum, hit.sA)
      bridges.push({
        edge: edge.id,
        x: round(hit.x),
        z: round(hit.z),
        angle: round(Math.atan2(p.tz, p.tx), 3),
        span: round(stream.width + 4),
        kind,
      })
      return { s: round(hit.sA), kind }
    })
  }
  return bridges
}

function adjacency(edges) {
  const adj = new Map()
  for (const e of edges) {
    if (!adj.has(e.a)) adj.set(e.a, [])
    if (!adj.has(e.b)) adj.set(e.b, [])
    adj.get(e.a).push({ to: e.b, w: e.length })
    adj.get(e.b).push({ to: e.a, w: e.length })
  }
  return adj
}

/**
 * Which clearings you can walk to from each clearing without passing through another, and the
 * shortest walk. This is what the server needs to check that an arrival is plausible.
 */
function buildRoomGraph(clearings, nodes, edges) {
  const adj = adjacency(edges)
  const isClearing = new Set(clearings.map((c) => c.id))
  const graph = {}
  for (const c of clearings) {
    const best = new Map([[c.id, 0]])
    const queue = [[0, c.id]]
    while (queue.length) {
      queue.sort((a, b) => a[0] - b[0])
      const [d, id] = queue.shift()
      if (d > best.get(id)) continue
      if (id !== c.id && isClearing.has(id)) continue // arrive here; don't walk through
      for (const { to, w } of adj.get(id) || []) {
        const nd = d + w
        if (nd < (best.get(to) ?? Infinity)) {
          best.set(to, nd)
          queue.push([nd, to])
        }
      }
    }
    graph[c.id] = [...best.entries()]
      .filter(([id]) => id !== c.id && isClearing.has(id))
      .map(([to, distance]) => ({ to, distance: round(distance) }))
      .sort((a, b) => a.distance - b.distance)
  }
  return graph
}

/** Where paths leave a clearing: compass angle (radians, 0 = east) for each edge. */
function mouthsOf(c, edges) {
  const mouths = []
  for (const e of edges) {
    for (const end of ['a', 'b']) {
      if (e[end] !== c.id) continue
      const cum = cumulative(e.points)
      const s = end === 'a' ? Math.min(c.r, cum[cum.length - 1]) : Math.max(0, cum[cum.length - 1] - c.r)
      const p = pointAt(e.points, cum, s)
      mouths.push({ edge: e.id, angle: round(Math.atan2(p.z - c.z, p.x - c.x), 3) })
    }
  }
  return mouths
}

// ---------------------------------------------------------------- utils

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function round(v, digits = 2) {
  const k = 10 ** digits
  return Math.round(v * k) / k
}

const roundPoint = ([x, z]) => [round(x), round(z)]
