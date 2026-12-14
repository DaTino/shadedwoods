/**
 * Leaf Boats (any footbridge). Played on the woods' own stream: pick a leaf (a curled oak leaf is
 * quick but twitchy; a flat maple leaf is steady but slow), drop it from the bridge, and steer it
 * downstream from just above, puffing left and right. It rides the current: the middle is fast, the
 * banks are slow, the outside of a bend is quicker, and eddies spin you round. Dodge the rocks, ride
 * the little falls, and gather floating seeds. Make the next bridge (or the lake) in the best time
 * you can. Today's rocks, eddies and seeds are the same for everyone.
 *
 * Together: pale ghost leaves race beside you: other visitors' runs from this bridge, at least an
 * hour old, so they never give away who's around.
 * The haunting: sometimes one of them reaches the lake before it was dropped.
 *
 * deps: {scene, terrain, woods, sound, finish(result) -> Promise<{newBest, newToday, tonight}>,
 * traces, day, rng}
 */
import * as THREE from 'three'
import { reactive } from 'vue'
import { closestPoint, cumulative, pointAt } from '../map/geometry.js'
import { LAKE_LEVEL } from '../shore.js'
import { canvas, seeded } from './kit.js'

const LEAVES = {
  oak: { name: 'oak', speed: 1.18, puff: 1.7, drag: 1.2, note: 'quick but twitchy' },
  maple: { name: 'maple', speed: 0.9, puff: 1.05, drag: 2.6, note: 'steady but slow' },
}
const BASE_SPEED = 3.1 // units a second, down the middle of a straight stretch
const MIN_RUN = 28 // a run is at least this long (past a near bridge, on to the next)

function leafCanvas(kind, ghost = false) {
  return canvas(16, 16, (g) => {
    const [main, dark, vein] = ghost ? ['#c8d4ff', '#9aa8e0', '#e8eeff'] : kind === 'oak' ? ['#a8652c', '#6b3a18', '#d8a060'] : ['#c0402a', '#7a2016', '#f08a60']
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const dx = x - 7.5
        const dy = y - 8
        let inside
        if (kind === 'oak') {
          const lobes = 4.2 + Math.sin(dy * 1.4) * 1.6
          inside = Math.abs(dx) < lobes * Math.sin(((dy + 8) / 16) * Math.PI) * 1.05
        } else {
          const a = Math.atan2(dy, dx)
          const r = Math.hypot(dx, dy)
          inside = r < 4.5 + 3 * Math.max(0, Math.cos(a * 2.5 + 1.57))
        }
        if (!inside) continue
        g.fillStyle = Math.abs(dx) < 0.6 ? vein : (x + y) % 5 === 0 ? dark : main
        g.fillRect(x, y, 1, 1)
      }
    }
  })
}

function textureOf(c) {
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.generateMipmaps = false
  return t
}

export const LEAF_BOATS = {
  id: 'leafboats',
  title: 'Leaf Boats',
  fieldNote: 'A stream runs fastest in its middle, and on the outside of a bend.',
  help: '← → (or tap left and right) to puff the leaf across the stream · Space to choose and drop · Esc to stop',
  sounds: ['lapping', 'leaf', 'splash', 'knock'],

  /** The keepsake: your fastest leaf of the day, pressed, with the date. */
  drawKeepsake(g, { leaf = 'maple', time = 0, day = '' }, w, h) {
    const c = leafCanvas(leaf)
    g.imageSmoothingEnabled = false
    g.drawImage(c, 4, Math.round(h / 2) - 16, 32, 32)
    g.fillStyle = '#3a2414'
    g.font = '9px Georgia, serif'
    g.fillText(`${time.toFixed(1)}s`, 40, h / 2)
    g.font = '7px Georgia, serif'
    g.fillText(day.slice(5), 40, h / 2 + 10)
  },
}

export function createLeafBoats(deps) {
  const { scene, terrain, woods, sound, traces = null, day = 'today', rng = Math.random } = deps
  const stream = woods.stream
  const pts = stream.points
  const cum = cumulative(pts) // (the stream was carried on to the lake; measure it afresh)
  const total = cum[cum.length - 1]
  const half = stream.width / 2
  const levels = terrain.streamLevels
  const group = new THREE.Group()
  scene.add(group)
  const leafGeo = new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2)
  const textures = { oak: textureOf(leafCanvas('oak')), maple: textureOf(leafCanvas('maple')), ghost: textureOf(leafCanvas('maple', true)) }
  const ringGeo = new THREE.RingGeometry(0.85, 1, 24).rotateX(-Math.PI / 2)
  const disposables = [leafGeo, ringGeo, ...Object.values(textures)]

  const bridges = woods.bridges
    .map((b, i) => ({ ...b, i, s: closestPoint(pts, cum, [b.x, b.z]).s }))
    .filter((b) => b.kind === 'bridge')
  // where the stream meets the lake, downstream (points run with the flow)
  let lakeS = total
  for (let i = Math.floor(pts.length / 2); i < pts.length; i += 1) {
    if (levels[i] <= LAKE_LEVEL - 0.1) {
      lakeS = cum[i]
      break
    }
  }

  const hud = reactive({ phase: 'off', leaf: 'maple', time: 0, seeds: 0, toGo: 0, total: 1, score: 0, message: '', end: null })
  let run = null
  let leafMesh = null
  let ghostMeshes = []
  let ripples = []

  const levelAt = (s) => {
    const p = pointAt(pts, cum, s)
    const i = Math.min(levels.length - 2, p.seg)
    const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1)
    return levels[i] + (levels[i + 1] - levels[i]) * Math.max(0, Math.min(1, t))
  }
  const worldAt = (s, u) => {
    const p = pointAt(pts, cum, s)
    return { x: p.x - p.tz * u, z: p.z + p.tx * u, y: levelAt(s) + 0.04, tx: p.tx, tz: p.tz }
  }
  /** How the stream bends here: + bends toward +u. */
  const bendAt = (s) => {
    const a = pointAt(pts, cum, Math.max(0, s - 2))
    const b = pointAt(pts, cum, Math.min(total, s + 2))
    return Math.max(-1, Math.min(1, (a.tx * b.tz - a.tz * b.tx) * 3))
  }

  function ripple(x, y, z, size = 0.5, color = 0xc8d0f0) {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }))
    mesh.position.set(x, y + 0.02, z)
    mesh.scale.setScalar(0.1)
    group.add(mesh)
    ripples.push({ mesh, t: 0, size })
  }

  function clearMeshes() {
    if (leafMesh) group.remove(leafMesh)
    leafMesh = null
    for (const g of ghostMeshes) {
      group.remove(g.mesh)
      g.mesh.material.dispose()
    }
    ghostMeshes = []
  }

  /** Today's stream: rocks, eddies, little falls and seeds, the same for everyone. */
  function features(from, to) {
    const r = seeded(day, 'leafboats', woods.seed)
    const out = { rocks: [], eddies: [], falls: [], seeds: [] }
    for (let s = 6; s < total; s += 2.2 + r() * 3.5) {
      const kind = r()
      const u = (r() * 2 - 1) * (half - 0.5)
      if (s < from + 3 || s > to - 1) continue
      if (kind < 0.42) out.rocks.push({ s, u, r: 0.35 + r() * 0.3 })
      else if (kind < 0.55) out.eddies.push({ s, u, r: 0.9 + r() * 0.5, turn: r() < 0.5 ? -1 : 1 })
      else if (kind < 0.62) out.falls.push({ s })
      else out.seeds.push({ s, u: (r() * 2 - 1) * (half - 0.6), got: false })
    }
    return out
  }

  function makeLeaf(kind, ghost = false) {
    const mat = new THREE.MeshBasicMaterial({ map: ghost ? textures.ghost : textures[kind], transparent: true, alphaTest: 0.3, opacity: ghost ? 0.45 : 1, depthWrite: !ghost })
    const mesh = new THREE.Mesh(leafGeo, mat)
    group.add(mesh)
    return mesh
  }

  async function arrive() {
    const r = run
    hud.phase = 'over'
    const par = (r.to - r.from) / (BASE_SPEED * 0.75)
    const score = Math.max(0, Math.round(100 + r.seeds * 20 + (par - r.t) * 15))
    hud.score = score
    hud.message = r.to === lakeS ? 'Out into the lake.' : 'Under the next bridge.'
    if (r.path.length >= 2) traces?.leave('leafboats', r.place, { path: r.path.slice(0, 400), time: Math.round(r.t * 10) / 10, leaf: r.leaf.name })
    sound.play('splash', { volume: 0.3, rate: 1.4 })
    const result = await deps.finish({ score, keepsake: { leaf: r.leaf.name, time: Math.round(r.t * 10) / 10, day } })
    hud.end = { score, message: hud.message, time: r.t, ...(result || {}) }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    /** Standing on a footbridge? -> {place, bridge} or null. */
    spotAt(x, z) {
      const b = bridges.find((br) => Math.hypot(br.x - x, br.z - z) < 2.6)
      return b ? { place: `bridge-${b.i}`, bridge: b } : null
    },

    /** Where the camera should be while the leaf floats: {from: [x,y,z], at: [x,y,z]} or null. */
    get view() {
      if (!run || hud.phase === 'pick') return null
      const w = worldAt(run.s, run.u * 0.5)
      return { from: [w.x - w.tx * 4.5, w.y + 3.4, w.z - w.tz * 4.5], at: [w.x + w.tx * 3, w.y, w.z + w.tz * 3] }
    },

    async start(spot) {
      clearMeshes()
      const b = spot.bridge
      // on to the next bridge downstream (if it's far enough), or the lake
      const next = bridges.filter((o) => o.s > b.s + MIN_RUN).sort((a, c) => a.s - c.s)[0]
      const to = next ? next.s : lakeS
      run = {
        place: spot.place,
        from: b.s,
        to: to > b.s + 6 ? to : Math.min(total, b.s + MIN_RUN),
        leaf: LEAVES[hud.leaf],
        s: b.s,
        u: 0,
        vu: 0,
        spin: 0,
        angle: rng() * 6,
        slow: 0,
        t: 0,
        seeds: 0,
        path: [],
        pathT: 0,
        ghosts: [],
        early: null,
      }
      run.feat = features(run.from, run.to)
      Object.assign(hud, { phase: 'pick', time: 0, seeds: 0, score: 0, toGo: Math.round(run.to - run.from), total: Math.round(run.to - run.from), message: '', end: null })
      sound.wake?.()
      sound.loop('lapping', { volume: 0.3 })
      const found = (await traces?.list('leafboats', spot.place)) ?? []
      if (!run) return
      run.ghosts = found
        .map((t) => t.data)
        .filter((d) => Array.isArray(d?.path) && d.path.length > 1)
        .slice(-6)
        .map((d) => ({ path: d.path, mesh: makeLeaf(d.leaf, true) }))
      ghostMeshes = [...run.ghosts] // (a separate list: the haunting's leaf joins it, but doesn't replay)
      // the haunting: one of them is already there, at the end, before it was dropped
      if (run.ghosts.length && rng() < 0.4) {
        const end = worldAt(run.to - 1.5, 0)
        const mesh = makeLeaf('maple', true)
        mesh.position.set(end.x, end.y, end.z)
        run.early = { mesh }
        ghostMeshes.push({ mesh })
      }
    },

    stop() {
      clearMeshes()
      run = null
      hud.phase = 'off'
      sound.stopLoop('lapping')
    },

    /** input: {left, right (taps this frame), pressed} */
    update(dt, input, dyn) {
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i]
        r.t += dt
        r.mesh.scale.setScalar(0.1 + r.t * 1.6 * r.size)
        r.mesh.material.opacity = 0.7 * (1 - r.t / 1.2)
        if (r.t > 1.2) {
          group.remove(r.mesh)
          r.mesh.material.dispose()
          ripples.splice(i, 1)
        }
      }
      if (!run) return
      const r = run
      // the features of the stream, drawn each frame as small billboards
      for (const rock of r.feat.rocks) {
        const w = worldAt(rock.s, rock.u)
        dyn?.add(rock.r > 0.5 ? 'boulder_1' : 'boulder_0', w.x, w.y - 0.15, w.z, rock.r * 1.4)
      }
      for (const seed of r.feat.seeds) {
        if (seed.got) continue
        const w = worldAt(seed.s, seed.u)
        dyn?.add('spirit', w.x, w.y + 0.12, w.z, 0.16, { tint: [1, 0.92, 0.6] })
      }

      if (hud.phase === 'pick') {
        if (input.left) hud.leaf = 'oak'
        if (input.right) hud.leaf = 'maple'
        if (input.pressed) {
          r.leaf = LEAVES[hud.leaf]
          leafMesh = makeLeaf(r.leaf.name)
          hud.phase = 'float'
          const w = worldAt(r.s, 0)
          ripple(w.x, w.y, w.z, 0.7)
          sound.play('leaf', { volume: 0.4 })
        }
        return
      }
      if (hud.phase !== 'float') return

      r.t += dt
      const leaf = r.leaf
      if (input.left) r.vu -= leaf.puff
      if (input.right) r.vu += leaf.puff
      if (input.left || input.right) sound.play('leaf', { volume: 0.08, rate: 1.8 })
      // the current: fastest in the middle, slow at the banks, quicker round the outside of a bend
      const edge = Math.min(1, (r.u / half) ** 2)
      let speed = BASE_SPEED * leaf.speed * (1 - 0.8 * edge) * (1 + 0.35 * bendAt(r.s) * (r.u / half))
      r.vu += -bendAt(r.s) * 0.6 * dt // the water piles toward the outside of a bend
      for (const e of r.feat.eddies) {
        const ds = r.s - e.s
        const du = r.u - e.u
        const d = Math.hypot(ds, du)
        if (d < e.r) {
          speed *= 0.45
          r.spin += e.turn * 5 * dt
          r.vu += e.turn * (ds / e.r) * 4 * dt // round and round
        }
      }
      for (const f of r.feat.falls) {
        if (r.s > f.s && r.s < f.s + 1.2) {
          speed *= 2.2
          if (!f.splashed) {
            f.splashed = true
            const w = worldAt(r.s, r.u)
            ripple(w.x, w.y, w.z, 1)
            sound.play('splash', { volume: 0.25, rate: 1.6 })
          }
        }
      }
      for (const rock of r.feat.rocks) {
        if (Math.abs(r.s - rock.s) < rock.r + 0.25 && Math.abs(r.u - rock.u) < rock.r + 0.25 && r.slow <= 0) {
          r.vu = Math.sign(r.u - rock.u || 1) * 2.2
          r.slow = 0.7
          r.spin += (rng() - 0.5) * 8
          sound.play('knock', { volume: 0.25, rate: 1.6 })
        }
      }
      for (const seed of r.feat.seeds) {
        if (!seed.got && Math.abs(r.s - seed.s) < 0.6 && Math.abs(r.u - seed.u) < 0.6) {
          seed.got = true
          r.seeds += 1
          hud.seeds = r.seeds
          sound.chime(659 * [1, 9 / 8, 5 / 4, 3 / 2][r.seeds % 4], { volume: 0.05, duration: 0.5 })
        }
      }
      if (r.slow > 0) {
        r.slow -= dt
        speed *= 0.35
      }
      r.vu *= 1 - leaf.drag * dt
      r.u += r.vu * dt
      if (Math.abs(r.u) > half - 0.2) {
        r.u = Math.sign(r.u) * (half - 0.2)
        r.vu *= -0.3
      }
      r.s += Math.max(0.3, speed) * dt
      r.spin *= 1 - 1.5 * dt
      r.angle += r.spin * dt + Math.sin(r.t * 2) * 0.2 * dt
      if ((r.pathT += dt) > 0.25) {
        r.pathT = 0
        r.path.push([Math.round(r.t * 100) / 100, Math.round((r.s - r.from) * 100) / 100, Math.round(r.u * 100) / 100])
      }
      const w = worldAt(r.s, r.u)
      leafMesh?.position.set(w.x, w.y + Math.sin(r.t * 3) * 0.02, w.z)
      if (leafMesh) leafMesh.rotation.y = r.angle
      // ghost leaves, replaying other runs from this bridge
      for (const g of r.ghosts) {
        const p = g.path
        let k = 0
        while (k < p.length - 2 && p[k + 1][0] < r.t) k += 1
        const [t0, s0, u0] = p[k]
        const [t1, s1, u1] = p[k + 1]
        const f = Math.max(0, Math.min(1, (r.t - t0) / (t1 - t0 || 1)))
        const gw = worldAt(r.from + s0 + (s1 - s0) * f, u0 + (u1 - u0) * f)
        g.mesh.position.set(gw.x, gw.y + 0.01, gw.z)
        g.mesh.rotation.y = r.t * 0.7 + k
        g.mesh.visible = r.t < p[p.length - 1][0] + 2
      }
      hud.time = r.t
      hud.toGo = Math.max(0, Math.round(r.to - r.s))
      if (r.early && r.to - r.s < 6) {
        group.remove(r.early.mesh) // it's gone when you look for it
        r.early = null
      }
      if (r.s >= r.to) arrive()
    },

    /** For poking at in dev tools. */
    get debug() {
      return run
    },

    dispose() {
      this.stop()
      ripples.forEach((r) => r.mesh.material.dispose())
      scene.remove(group)
      disposables.forEach((d) => d.dispose())
    },
  }
}
