/**
 * What lies through the Gate to Nowhere, from its back: the Far Bluff, a sandstone promontory over
 * a river valley (like Starved Rock's), half a year and half a day away from the woods. Its sky is
 * the real sky of that moment, its season that season. Pure data (no Three.js, no DOM): the moment
 * and the season over there, which way the gate stands and how you cross it, the lay of the bluff,
 * what there is to find, and walking it.
 *
 * The bluff's own axes: its gate stands at the origin, and stepping out of it you face north (-z),
 * out along the bluff to the tip, over the valley. South, behind the gate, a thicket closes it in.
 */
import { makeRng } from './map/rng.js'
import { PLAYER_RADIUS, PITCH_LIMITS, RUN_SPEED, TURN_SPEED, WALK_SPEED } from './controller.js'

// ---- the arch (the same stone on both sides) ----

export const ARCH = {
  width: 4.4, // across, pillar to pillar's outer edges
  height: 4.77,
  depth: 0.7,
  opening: 1.1, // half the opening's width: walk through within this of the middle
  pillar: 1.56, // each pillar's centre, out from the middle
  pillarR: 0.46,
}

// ---- the other moment ----

/** Six months and twelve hours on: the moment on the far side of the gate. */
export function otherMoment(date) {
  const d = new Date(date.getTime())
  d.setMonth(d.getMonth() + 6)
  d.setHours(d.getHours() + 12)
  return d
}

/** The season at a date, as the land shows it (the meteorological seasons: summer is June to August). */
export function seasonOf(date) {
  return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][date.getMonth()]
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "a June morning", "a January night": the other moment in a few words (sunAlt in degrees). */
export function momentWords(date, sunAlt) {
  const h = date.getHours()
  const part = sunAlt < -6 ? 'night' : sunAlt < 2 ? (h < 12 ? 'dawn' : 'dusk') : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
  return `a ${MONTHS[date.getMonth()]} ${part}`
}

// ---- the gate in the woods ----

/** Which way the gate stands today: the direction you go through it, from its back, onto the bluff. */
export const gateFacing = (seed, siteId) => makeRng(`${seed}/gate/${siteId}`).range(0, Math.PI * 2)

/**
 * A point relative to a gate {x, z, yaw}: along (how far out its front, toward the bluff; negative:
 * behind it, on the side you look through it from) and across (from its middle, sideways).
 */
export function gateLocal(gate, x, z) {
  const dx = x - gate.x
  const dz = z - gate.z
  const c = Math.cos(gate.yaw)
  const s = Math.sin(gate.yaw)
  return { along: dx * c + dz * s, across: -dx * s + dz * c }
}

/** The bluff's gate, in the same terms: it faces north (-z), so along is -z and across is +x. */
export const BLUFF_GATE = { x: 0, z: 0, yaw: -Math.PI / 2 }

/** From the woods (beside its gate) to the same place beside the bluff's gate: {x, z, yaw}. */
export function toBluff(gate, x, z, yaw) {
  const { along, across } = gateLocal(gate, x, z)
  return { ...fromLocal(BLUFF_GATE, along, across), yaw: yaw - gate.yaw + BLUFF_GATE.yaw }
}

/** And back. */
export function toWoods(gate, x, z, yaw) {
  const { along, across } = gateLocal(BLUFF_GATE, x, z)
  return { ...fromLocal(gate, along, across), yaw: yaw - BLUFF_GATE.yaw + gate.yaw }
}

function fromLocal(gate, along, across) {
  const c = Math.cos(gate.yaw)
  const s = Math.sin(gate.yaw)
  return { x: gate.x + along * c - across * s, z: gate.z + along * s + across * c }
}

/** Did a step from a to b go through a gate's opening, the given way (+1: out its front; -1: back in)? */
export function crossed(gate, a, b, way) {
  const p = gateLocal(gate, a.x, a.z)
  const q = gateLocal(gate, b.x, b.z)
  const through = way > 0 ? p.along < 0 && q.along >= 0 : p.along > 0 && q.along <= 0
  return through && Math.abs(q.across) < ARCH.opening
}

/** The gate's pillars, as solids to walk round: [{x, z, r}]. */
export function pillarsOf(gate) {
  return [-1, 1].map((side) => ({ ...fromLocal(gate, 0, side * ARCH.pillar), r: ARCH.pillarR }))
}

// ---- the bluff ----

export const BLUFF = {
  thicket: 9, // the thicket behind the gate (z): you can't push through it
  half: 24, // how far across the bluff reaches either side, at the thicket
  reach: 42, // and how far out (north) to the tip
  base: -64, // the valley floor, far below
}

/** Is (x, z) inside a polygon [[x, z], …]? */
export function insidePolygon(poly, x, z) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, zi] = poly[i]
    const [xj, zj] = poly[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** The nearest point on a polyline (the rim) to (x, z): {x, z, d}. */
export function nearestOnLine(line, x, z) {
  let best = { x: line[0][0], z: line[0][1], d: Infinity }
  for (let i = 0; i < line.length - 1; i += 1) {
    const [ax, az] = line[i]
    const [bx, bz] = line[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const px = ax + dx * t
    const pz = az + dz * t
    const d = Math.hypot(x - px, z - pz)
    if (d < best.d) best = { x: px, z: pz, d }
  }
  return best
}

/**
 * Today's bluff (the same for everyone): its rim, round from the thicket's west end, out to the tip
 * and back to its east end, with one narrow canyon cut into a side (a waterfall at its head); the
 * lie of the ground; and its trees, rocks and grasses. Clear round the gate, and clear ahead of it
 * out toward the tip, so you see the valley as soon as you step through.
 */
export function bluffFor(seed) {
  const rng = makeRng(`${seed}/bluff`)
  const { thicket, half, reach } = BLUFF
  // the canyon: on one side, part way out
  const side = rng.next() < 0.5 ? -1 : 1
  const at = rng.range(0.32, 0.5) // how far round (0 the thicket … 0.5 the tip … 1 the far side's thicket)
  const canyon = side < 0 ? at : 1 - at
  const N = 64
  const rim = []
  const wobble = Array.from({ length: 5 }, () => [rng.range(1, 3), rng.range(0, 6)])
  for (let i = 0; i <= N; i += 1) {
    const t = i / N
    const phi = Math.PI + t * Math.PI // west … north … east
    let r = 1 + wobble.reduce((sum, [f, p], k) => sum + Math.sin(phi * f * (k + 1) + p) * (0.025 / (k + 1)), 0)
    // the canyon: a notch cut in from the rim
    const into = Math.max(0, 1 - Math.abs(t - canyon) / 0.035)
    r -= into ** 0.6 * 0.24
    rim.push([Math.cos(phi) * half * r, thicket + Math.sin(phi) * reach * r])
  }
  rim[0][1] = thicket
  rim[N][1] = thicket
  // the canyon's head, where the falls come over (and which way is out from the wall there)
  const k = Math.round(canyon * N)
  const tx = rim[k + 1][0] - rim[k - 1][0]
  const tz = rim[k + 1][1] - rim[k - 1][1]
  const tl = Math.hypot(tx, tz) || 1
  const head = { x: rim[k][0], z: rim[k][1], ox: tz / tl, oz: -tx / tl }
  const poly = [...rim, [rim[N][0], thicket + 4], [rim[0][0], thicket + 4]]
  const swells = Array.from({ length: 4 }, () => [rng.range(-half, half), rng.range(thicket - reach, thicket), rng.range(5, 11), rng.range(0.25, 0.6)])
  const heightAt = (x, z) => {
    let h = 0
    for (const [sx, sz, r, a] of swells) h += a * Math.max(0, 1 - Math.hypot(x - sx, z - sz) / r) ** 2
    h += Math.sin(x * 0.31 + z * 0.17) * 0.08 + Math.sin(z * 0.43 - x * 0.12) * 0.06
    return h * Math.min(1, Math.hypot(x, z) / 6) // level by the gate
  }
  const rimDist = (x, z) => nearestOnLine(rim, x, z).d
  const tip = { x: 0, z: thicket - reach }
  const ahead = (x, z) => z < 0 && Math.abs(x) < 3.2 + Math.max(0, -z - 10) * 0.25 // the open way out toward the tip
  const open = (x, z, clear) =>
    insidePolygon(poly, x, z) && z < thicket - 1 && Math.hypot(x, z) > 5.5 && !ahead(x, z) && rimDist(x, z) > clear
  const trees = []
  const KINDS = [['pine', 0.34], ['cedar', 0.26], ['oak', 0.26], ['redbud', 0.14]]
  for (let tries = 0; trees.length < 30 && tries < 900; tries += 1) {
    const x = rng.range(-half, half)
    const z = rng.range(thicket - reach, thicket - 1)
    let kind = KINDS[KINDS.length - 1][0]
    let u = rng.next()
    for (const [name, w] of KINDS) {
      if (u < w) {
        kind = name
        break
      }
      u -= w
    }
    // cedars cling right at the edge; the others keep back a little; and the woods thicken toward the thicket
    if (!open(x, z, kind === 'cedar' ? 1.2 : 3)) continue
    if (z < thicket - reach * 0.55 && rng.next() < 0.45) continue
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue
    trees.push({ kind, x, z, v: rng.int(0, 1), w: kind === 'pine' ? rng.range(3.6, 4.6) : kind === 'cedar' ? rng.range(2.2, 3) : kind === 'oak' ? rng.range(3.6, 4.4) : rng.range(2.4, 3) })
  }
  // a row along the thicket itself, closing the bluff in behind the gate
  for (let x = -half + 2; x < half - 1; x += rng.range(2.2, 3.4)) {
    if (Math.abs(x) < 3) continue
    trees.push({ kind: rng.next() < 0.55 ? 'pine' : 'oak', x, z: thicket + rng.range(0.3, 1.6), v: rng.int(0, 1), w: rng.range(3.8, 4.8), edge: true })
  }
  const rocks = []
  for (let tries = 0; rocks.length < 12 && tries < 400; tries += 1) {
    const x = rng.range(-half, half)
    const z = rng.range(thicket - reach, thicket - 2)
    if (!insidePolygon(poly, x, z) || Math.hypot(x, z) < 4 || rimDist(x, z) < 0.8) continue
    if ([...trees, ...rocks].some((t) => Math.hypot(t.x - x, t.z - z) < 2.2)) continue
    rocks.push({ x, z, v: rng.int(0, 2), w: rng.range(1, 1.9) })
  }
  const tufts = []
  for (let tries = 0; tufts.length < 70 && tries < 900; tries += 1) {
    const x = rng.range(-half, half)
    const z = rng.range(thicket - reach, thicket - 1)
    if (!insidePolygon(poly, x, z) || Math.hypot(x, z) < 2.5 || rimDist(x, z) < 0.6) continue
    tufts.push({ x, z, v: rng.int(0, 1), w: rng.range(0.5, 0.9) })
  }
  const solids = [
    ...trees.map((t) => ({ x: t.x, z: t.z, r: t.kind === 'cedar' ? 0.4 : 0.5 })),
    ...rocks.map((r) => ({ x: r.x, z: r.z, r: r.w * 0.42 })),
    ...pillarsOf(BLUFF_GATE),
  ]
  return { seed, rim, poly, head, tip, canyonSide: side, heightAt, rimDist, inside: (x, z) => insidePolygon(poly, x, z), trees, rocks, tufts, solids }
}

// ---- what there is to find ----

/**
 * One find a visit, of the season over there (and some only by night). Each changes as you carry it
 * back through the gate. where: 'rim' (near the edge), 'trees' (under them), 'open'.
 */
export const FINDS = {
  bloodroot: { season: 'spring', name: 'Bloodroot', line: 'a white flower, its root bleeding red', changed: 'It has dried, pressed flat, as if it had lain in a book for years.', where: 'trees', worth: 10, color: '#f0eee4' },
  redbud: { season: 'spring', name: 'A redbud twig', line: 'thick with pink blossom', changed: 'The blossoms are gone. Only the bare twig came through.', where: 'trees', worth: 10, color: '#d870a8' },
  morel: { season: 'spring', name: 'A morel', line: 'pitted and pale, under the oaks', changed: 'It has dried to a husk, light as paper.', where: 'trees', worth: 20, color: '#b89a6a' },
  luna: { season: 'spring', night: true, name: 'A luna moth', line: 'pale green, resting on the stone', changed: 'Its wings are only paper now. It weighs nothing.', where: 'rim', worth: 40, color: '#b8e8b0' },
  columbine: { season: 'summer', name: 'Wild columbine', line: 'red and gold, from a crack in the sandstone', changed: 'It has gone pale and dry, pressed flat.', where: 'rim', worth: 10, color: '#e0503a' },
  jayfeather: { season: 'summer', name: "A blue jay's feather", line: 'barred blue and black', changed: 'It came through. It is cold, colder than the air.', where: 'open', worth: 10, color: '#4a7ad8' },
  strawberries: { season: 'summer', name: 'Wild strawberries', line: 'a handful, small and sweet', changed: 'They have gone dark and dry, like old seeds.', where: 'open', worth: 20, color: '#e03040' },
  firefly: { season: 'summer', night: true, name: 'A firefly', line: 'blinking, in your cupped hands', changed: 'It is still in your hands, but its light has gone out.', where: 'open', worth: 40, color: '#e6ff9e' },
  sumac: { season: 'autumn', name: 'A sumac leaf', line: 'crimson, every part of it', changed: 'It is green again, as if its autumn hadn’t happened yet.', where: 'rim', worth: 10, color: '#c8282a' },
  acorn: { season: 'autumn', name: 'A bur oak acorn', line: 'deep in its fringed cap', changed: 'It has split and put out a root, as if a whole winter had passed.', where: 'trees', worth: 10, color: '#8a5a2a' },
  bittersweet: { season: 'autumn', name: 'Bittersweet', line: 'orange husks open on scarlet berries', changed: 'The husks have closed again, green and hard.', where: 'trees', worth: 20, color: '#e8782a' },
  owlfeather: { season: 'autumn', night: true, name: "A barred owl's feather", line: 'soft, and lying where it fell', changed: 'It came through, and it is warm.', where: 'trees', worth: 40, color: '#b8a080' },
  icicle: { season: 'winter', name: 'An icicle', line: 'from the frozen falls', changed: 'It is only a cold drop of water in your palm.', where: 'rim', worth: 10, color: '#d8ecff' },
  eaglefeather: { season: 'winter', name: "An eagle's feather", line: 'from the eagles that winter on the river', changed: 'It came through, and it is warm.', where: 'rim', worth: 20, color: '#5a4630' },
  cedarberries: { season: 'winter', name: 'Cedar berries', line: 'dusty blue, on a sprig of red cedar', changed: 'They are green and hard: unripe again.', where: 'trees', worth: 10, color: '#6a8ac8' },
  frost: { season: 'winter', night: true, name: 'Frost feathers', line: 'grown on a twig in the cold', changed: 'Nothing came through. Your hand is wet, and very cold.', where: 'open', worth: 40, color: '#e8f4ff' },
}

/** This visit's find: one of the season's (a night one only by night, and then likelier). */
export function findFor(season, night, rng) {
  const kinds = Object.entries(FINDS).filter(([, f]) => f.season === season && (!f.night || night))
  const weights = kinds.map(([, f]) => (f.night ? 1.6 : 1))
  let u = rng() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < kinds.length; i += 1) {
    u -= weights[i]
    if (u <= 0) return kinds[i][0]
  }
  return kinds[kinds.length - 1][0]
}

/** Where it lies this visit: somewhere it belongs, out from the gate, where you can stand. */
export function findSpot(bluff, kind, rng) {
  const where = FINDS[kind].where
  for (let tries = 0; tries < 400; tries += 1) {
    const x = (rng() * 2 - 1) * BLUFF.half
    const z = BLUFF.thicket - 1 - rng() * BLUFF.reach
    if (!bluff.inside(x, z) || z > BLUFF.thicket - 2 || Math.hypot(x, z) < 9) continue
    const rim = bluff.rimDist(x, z)
    if (rim < 0.9) continue
    if (bluff.solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.6)) continue
    const nearTree = bluff.trees.some((t) => !t.edge && Math.hypot(t.x - x, t.z - z) < 3.2)
    const fits = where === 'rim' ? rim < 3.5 : where === 'trees' ? nearTree : rim > 4 && !nearTree
    if (fits || tries > 300) return { x, z }
  }
  return { x: 0, z: -12 }
}

/** The journal's score for bringing a find home: the kinds you've ever brought back count most. */
export const findScore = (kindsEver, kind) => 100 * kindsEver + (FINDS[kind]?.worth ?? 10)

// ---- walking the bluff ----

/**
 * Walking the bluff, like the woods (the same feel), round its trees, rocks and the gate's pillars,
 * held in by the thicket. Off the rim, and you go over: update() then reports 'fall'; back in
 * through the gate's opening (from its front), 'gate'.
 */
export function createBluffWalk(bluff, start) {
  const state = { x: start.x, z: start.z, yaw: start.yaw, pitch: start.pitch ?? 0, bob: 0, moving: false }
  const back = BLUFF.thicket - 0.6

  function push(x, z) {
    for (let pass = 0; pass < 2; pass += 1) {
      for (const s of bluff.solids) {
        const dx = x - s.x
        const dz = z - s.z
        const d = Math.hypot(dx, dz)
        const min = s.r + PLAYER_RADIUS
        if (d < min && d > 1e-6) {
          x = s.x + (dx * min) / d
          z = s.z + (dz * min) / d
        }
      }
    }
    return [x, z]
  }

  return {
    state,
    /** input: {forward, strafe, turn} in [-1, 1], run. Returns the state, with .event 'fall' | 'gate' | null. */
    update(dt, input) {
      state.event = null
      state.yaw += (input.turn || 0) * TURN_SPEED * dt
      const fx = Math.cos(state.yaw)
      const fz = Math.sin(state.yaw)
      let mx = fx * (input.forward || 0) - fz * (input.strafe || 0)
      let mz = fz * (input.forward || 0) + fx * (input.strafe || 0)
      const len = Math.hypot(mx, mz)
      if (len > 1) {
        mx /= len
        mz /= len
      }
      const speed = (input.run ? RUN_SPEED : WALK_SPEED) * dt
      state.moving = false
      if (len > 0.05) {
        const was = { x: state.x, z: state.z }
        let [x, z] = push(state.x + mx * speed, state.z + mz * speed)
        if (z > back) z = Math.min(z, Math.max(back, state.z)) // the thicket
        state.x = x
        state.z = z
        state.moving = true
        state.bob += speed * 1.15
        if (crossed(BLUFF_GATE, was, state, -1)) state.event = 'gate'
        else if (!bluff.inside(x, z) && z < back) state.event = 'fall'
      }
      return state
    },
    turnBy(radians) {
      state.yaw += radians
    },
    lookBy(radians) {
      state.pitch = Math.max(PITCH_LIMITS[0], Math.min(PITCH_LIMITS[1], state.pitch + radians))
    },
    setObstacles() {},
  }
}
