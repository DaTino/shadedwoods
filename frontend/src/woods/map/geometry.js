/** Polyline helpers. Points are [x, z] pairs in world units (x east, z south). */

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Cumulative distance at each point. */
export function cumulative(points) {
  const cum = [0]
  for (let i = 1; i < points.length; i += 1) cum.push(cum[i - 1] + dist(points[i - 1], points[i]))
  return cum
}

/** Point, segment and unit tangent (direction of increasing s) at distance s along the polyline. */
export function pointAt(points, cum, s) {
  const last = points.length - 1
  if (s <= 0) return withTangent(points, 0, 0)
  if (s >= cum[last]) return withTangent(points, last - 1, 1)
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] <= s) lo = mid
    else hi = mid
  }
  const segLen = cum[lo + 1] - cum[lo] || 1
  return withTangent(points, lo, (s - cum[lo]) / segLen)
}

function withTangent(points, seg, t) {
  const a = points[seg]
  const b = points[seg + 1]
  const len = dist(a, b) || 1
  return {
    x: a[0] + (b[0] - a[0]) * t,
    z: a[1] + (b[1] - a[1]) * t,
    tx: (b[0] - a[0]) / len,
    tz: (b[1] - a[1]) / len,
    seg,
  }
}

/** The part of the polyline between distances s0 < s1. */
export function slice(points, cum, s0, s1) {
  const a = pointAt(points, cum, s0)
  const b = pointAt(points, cum, s1)
  const out = [[a.x, a.z]]
  for (let i = a.seg + 1; i <= b.seg; i += 1) out.push(points[i])
  out.push([b.x, b.z])
  return dedupe(out)
}

function dedupe(points) {
  return points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 1e-6)
}

/** Uniform Catmull-Rom spline through control points, sampled roughly every `spacing` units. */
export function catmullRom(ctrl, spacing) {
  const pts = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]]
  const out = []
  for (let i = 1; i < pts.length - 2; i += 1) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]]
    const steps = Math.max(1, Math.ceil(dist(p1, p2) / spacing))
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps
      const t2 = t * t
      const t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(ctrl[ctrl.length - 1])
  return out
}

/** Laplacian smoothing; endpoints stay put. */
export function smooth(points, iterations = 1) {
  let pts = points
  for (let it = 0; it < iterations; it += 1) {
    pts = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return p
      const a = pts[i - 1]
      const b = pts[i + 1]
      return [0.25 * a[0] + 0.5 * p[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * p[1] + 0.25 * b[1]]
    })
  }
  return pts
}

/** Re-sample at an even spacing. */
export function resample(points, spacing) {
  const cum = cumulative(points)
  const total = cum[cum.length - 1]
  const n = Math.max(1, Math.round(total / spacing))
  const out = []
  for (let i = 0; i <= n; i += 1) {
    const p = pointAt(points, cum, (total * i) / n)
    out.push([p.x, p.z])
  }
  return out
}

/** Segment intersection: returns {t, u, x, z} with t, u in [0, 1], or null. */
export function segmentIntersection(p, p2, q, q2) {
  const rx = p2[0] - p[0]
  const rz = p2[1] - p[1]
  const sx = q2[0] - q[0]
  const sz = q2[1] - q[1]
  const denom = rx * sz - rz * sx
  if (Math.abs(denom) < 1e-9) return null
  const qpx = q[0] - p[0]
  const qpz = q[1] - p[1]
  const t = (qpx * sz - qpz * sx) / denom
  const u = (qpx * rz - qpz * rx) / denom
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { t, u, x: p[0] + rx * t, z: p[1] + rz * t }
}

export function bbox(points, pad = 0) {
  let minX = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxZ = -Infinity
  for (const [x, z] of points) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return { minX: minX - pad, minZ: minZ - pad, maxX: maxX + pad, maxZ: maxZ + pad }
}

const boxesOverlap = (a, b) => a.minX <= b.maxX && b.minX <= a.maxX && a.minZ <= b.maxZ && b.minZ <= a.maxZ

/**
 * Where two polylines cross. Returns [{sA, sB, x, z, angle}] where angle is the crossing
 * angle in degrees (90 = perpendicular).
 */
export function polylineIntersections(A, cumA, B, cumB) {
  const out = []
  if (!boxesOverlap(bbox(A), bbox(B))) return out
  for (let i = 0; i < A.length - 1; i += 1) {
    const a0 = A[i]
    const a1 = A[i + 1]
    const aMinX = Math.min(a0[0], a1[0])
    const aMaxX = Math.max(a0[0], a1[0])
    const aMinZ = Math.min(a0[1], a1[1])
    const aMaxZ = Math.max(a0[1], a1[1])
    for (let j = 0; j < B.length - 1; j += 1) {
      const b0 = B[j]
      const b1 = B[j + 1]
      if (Math.max(b0[0], b1[0]) < aMinX || Math.min(b0[0], b1[0]) > aMaxX) continue
      if (Math.max(b0[1], b1[1]) < aMinZ || Math.min(b0[1], b1[1]) > aMaxZ) continue
      const hit = segmentIntersection(a0, a1, b0, b1)
      if (!hit) continue
      const la = dist(a0, a1) || 1
      const lb = dist(b0, b1) || 1
      const dot = Math.abs(((a1[0] - a0[0]) * (b1[0] - b0[0]) + (a1[1] - a0[1]) * (b1[1] - b0[1])) / (la * lb))
      out.push({
        sA: cumA[i] + la * hit.t,
        sB: cumB[j] + lb * hit.u,
        x: hit.x,
        z: hit.z,
        angle: (Math.acos(Math.min(1, dot)) * 180) / Math.PI,
      })
    }
  }
  return out
}

/** Nearest point on a polyline to p: {s, x, z, d}. */
export function closestPoint(points, cum, p) {
  let best = { s: 0, x: points[0][0], z: points[0][1], d: Infinity }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]
    const b = points[i + 1]
    const vx = b[0] - a[0]
    const vz = b[1] - a[1]
    const len2 = vx * vx + vz * vz || 1
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / len2))
    const x = a[0] + vx * t
    const z = a[1] + vz * t
    const d = Math.hypot(p[0] - x, p[1] - z)
    if (d < best.d) best = { s: cum[i] + Math.sqrt(len2) * t, x, z, d }
  }
  return best
}

/** Bucketed points for fast "is anything near here?" queries. */
export function makeSpatialHash(cellSize) {
  const cells = new Map()
  const key = (ix, iz) => `${ix},${iz}`
  return {
    add(p, value = p) {
      const k = key(Math.floor(p[0] / cellSize), Math.floor(p[1] / cellSize))
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push({ p, value })
    },
    /** Stored values whose cells are within maxDist of p (a superset; check distances yourself). */
    query(p, maxDist) {
      const r = Math.ceil(maxDist / cellSize)
      const ix = Math.floor(p[0] / cellSize)
      const iz = Math.floor(p[1] / cellSize)
      const out = []
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          const bucket = cells.get(key(ix + dx, iz + dz))
          if (bucket) bucket.forEach((entry) => out.push(entry.value))
        }
      }
      return out
    },
    /** Distance from p to the nearest stored point (Infinity if none within maxDist). */
    nearest(p, maxDist) {
      const r = Math.ceil(maxDist / cellSize)
      const ix = Math.floor(p[0] / cellSize)
      const iz = Math.floor(p[1] / cellSize)
      let best = Infinity
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          const bucket = cells.get(key(ix + dx, iz + dz))
          if (!bucket) continue
          for (const { p: q } of bucket) {
            const d = dist(p, q)
            if (d < best) best = d
          }
        }
      }
      return best
    },
  }
}
