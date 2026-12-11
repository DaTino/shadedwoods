/** Builds the Three.js scene for the twilight woods from the map, the land and the layout. */
import * as THREE from 'three'
import { makeRng } from './map/rng.js'
import { themeOf } from './clearings.js'
import { largestGapAngle } from './layout.js'
import { paintGround } from './ground.js'
import { PALETTE, rgb01 } from './palette.js'
import {
  BILLBOARD_FRAG,
  BILLBOARD_VERT,
  COMMON,
  FIREFLY_FRAG,
  FIREFLY_VERT,
  GROUND_FRAG,
  LAKE_VERT,
  MIST_FRAG,
  PARTICLE_FRAG,
  PARTICLE_VERT,
  SOLID_FRAG,
  WATER_FRAG,
  WORLD_VERT,
} from './shading.js'
import { LAKE_LEVEL } from './shore.js'
import { createSkyView } from './sky/render.js'

const color = (hex) => new THREE.Color(...rgb01(hex))

function pixelTexture(canvas, { mipmaps = false, flipY = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = flipY
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = mipmaps ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter
  tex.generateMipmaps = mipmaps
  return tex
}

/** A batch of camera-facing sprites drawn in one call. */
export class BillboardBatch {
  constructor(capacity, material, cells) {
    const base = new THREE.PlaneGeometry(1, 1)
    base.translate(0, 0.5, 0)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = base.index
    geo.setAttribute('position', base.attributes.position)
    geo.setAttribute('uv', base.attributes.uv)
    this.cells = cells
    this.capacity = capacity
    this.count = 0
    this.attrs = {
      iPos: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
      iSize: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2),
      iUv: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
      iTint: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
    }
    Object.entries(this.attrs).forEach(([name, attr]) => {
      attr.setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute(name, attr)
    })
    geo.instanceCount = 0
    this.geometry = geo
    this.mesh = new THREE.Mesh(geo, material)
    this.mesh.frustumCulled = false
  }

  /** width in world units; height follows the sprite's pixel aspect. */
  add(sprite, x, y, z, width, { shade = 1, tint = null, opacity = 1, flip = false } = {}) {
    if (this.count >= this.capacity) return
    const cell = this.cells[sprite]
    if (!cell) return
    const i = this.count++
    const height = (width * cell.h) / cell.w
    this.attrs.iPos.array.set([x, y, z], i * 3)
    this.attrs.iSize.array.set([width, height], i * 2)
    this.attrs.iUv.array.set(flip ? [cell.u1, cell.v0, cell.u0, cell.v1] : [cell.u0, cell.v0, cell.u1, cell.v1], i * 4)
    const [r, g, b] = tint || [shade, shade, shade]
    this.attrs.iTint.array.set([r, g, b, opacity], i * 4)
  }

  reset() {
    this.count = 0
  }

  commit() {
    this.geometry.instanceCount = this.count
    Object.values(this.attrs).forEach((a) => {
      a.needsUpdate = true
    })
  }
}

export function createWorld({ woods, layout, terrain, atlas, treelineCanvas, padding, uniforms }) {
  const scene = new THREE.Scene()
  const span = woods.size + padding * 2
  const H = terrain.height
  const disposables = []
  const material = (frag, own = {}, extra = {}) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...own },
      vertexShader: extra.vertexShader || WORLD_VERT,
      fragmentShader: COMMON + frag,
      ...extra,
    })
    disposables.push(m)
    return m
  }

  // the land
  const groundTex = pixelTexture(paintGround(woods, padding, { hill: terrain.hill, ponds: layout.ponds, sites: layout.sites, shore: layout.shore, hearths: layout.hearths }), { mipmaps: true })
  disposables.push(groundTex)
  const segments = Math.round(span / 2)
  const groundGeo = new THREE.PlaneGeometry(span, span, segments, segments).rotateX(-Math.PI / 2).translate(woods.size / 2, 0, woods.size / 2)
  const gp = groundGeo.attributes.position
  for (let i = 0; i < gp.count; i += 1) gp.setY(i, H(gp.getX(i), gp.getZ(i)))
  groundGeo.computeBoundingSphere()
  scene.add(new THREE.Mesh(groundGeo, material(GROUND_FRAG, { uMap: { value: groundTex }, uOrigin: { value: -padding }, uSpan: { value: span } })))

  // water: the stream sits in its channel; ponds are level discs
  const waterMat = material(WATER_FRAG, { uWater: { value: color(PALETTE.water) }, uWaterHi: { value: color(PALETTE.waterHi) } }, { side: THREE.DoubleSide })
  scene.add(new THREE.Mesh(streamRibbon(woods.stream.points, woods.stream.width / 2 + 0.6, terrain.streamLevels), waterMat))
  for (const p of layout.ponds) {
    scene.add(new THREE.Mesh(new THREE.CircleGeometry(p.r + 0.3, 20).rotateX(-Math.PI / 2).translate(p.x, terrain.pondLevel(p), p.z), waterMat))
  }

  // the lake, out to the horizon, rising and falling a little on the beaches
  const lakeMat = material(
    WATER_FRAG,
    { uWater: { value: color(PALETTE.lake) }, uWaterHi: { value: color(PALETTE.waterHi) } },
    { vertexShader: LAKE_VERT },
  )
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1600, 48).rotateX(-Math.PI / 2).translate(woods.size / 2, LAKE_LEVEL, woods.size / 2), lakeMat)
  lake.frustumCulled = false
  scene.add(lake)

  // bridges (decked at the height of their banks) and stepping stones
  const solidMats = new Map()
  const solidMat = (hex) => {
    if (!solidMats.has(hex)) solidMats.set(hex, material(SOLID_FRAG, { uColor: { value: color(hex) } }))
    return solidMats.get(hex)
  }
  const crossings = [] // [{bridge, group}]: the stepping stones game moves these stones
  for (const b of woods.bridges) {
    const ends = [-1, 1].map((s) => H(b.x + Math.cos(b.angle) * s * (b.span / 2 + 0.6), b.z + Math.sin(b.angle) * s * (b.span / 2 + 0.6)))
    const nearest = woods.stream.points.reduce((best, p, i) => (Math.hypot(p[0] - b.x, p[1] - b.z) < best.d ? { d: Math.hypot(p[0] - b.x, p[1] - b.z), i } : best), { d: Infinity, i: 0 })
    const water = terrain.streamLevels[nearest.i]
    const group = new THREE.Group()
    group.position.set(b.x, b.kind === 'bridge' ? Math.max(...ends) : water, b.z)
    group.rotation.y = -b.angle
    const box = (w, h, d, x, y, z, hex) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solidMat(hex))
      mesh.position.set(x, y, z)
      group.add(mesh)
    }
    const len = b.span + 1.2
    if (b.kind === 'bridge') {
      box(len, 0.3, 4.2, 0, 0.12, 0, PALETTE.wood[2])
      for (const side of [-2, 2]) {
        box(len, 0.14, 0.14, 0, 0.95, side, PALETTE.wood[3])
        for (const end of [-len / 2, len / 2]) box(0.26, 1.4, 0.26, end, 0.3, side, PALETTE.wood[1])
      }
    } else {
      for (let i = 0; i < 4; i += 1) {
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.5, 7), solidMat(PALETTE.stone[2]))
        stone.position.set(-b.span / 2 + ((i + 0.5) * b.span) / 4, 0.12, i % 2 ? 0.25 : -0.25)
        group.add(stone)
      }
    }
    scene.add(group)
    crossings.push({ bridge: b, group })
  }

  // sprites: one static batch for the whole forest, standing on the land
  const atlasTex = pixelTexture(atlas.canvas)
  disposables.push(atlasTex)
  const boardMat = material(BILLBOARD_FRAG, { uAtlas: { value: atlasTex } }, { vertexShader: BILLBOARD_VERT, side: THREE.DoubleSide })
  const soft = (b) => b.sprite === 'mist' || b.sprite === 'veil'
  const base = (b) => (b.wet ? LAKE_LEVEL - 0.35 : H(b.x, b.z) + (b.y ?? 0))
  const place = (batch, b) => batch.add(b.sprite, b.x, base(b), b.z, b.w, { shade: b.shade ?? 1, opacity: b.opacity ?? 1 })
  const statics = new BillboardBatch(layout.boards.length, boardMat, atlas.cells)
  layout.boards.filter((b) => !soft(b)).forEach((b) => place(statics, b))
  statics.commit()
  scene.add(statics.mesh)
  // mist and veils are blended after everything solid, and don't hide what's behind them
  const mistMat = material(MIST_FRAG, { uAtlas: { value: atlasTex } }, { vertexShader: BILLBOARD_VERT, side: THREE.DoubleSide, transparent: true, depthWrite: false })
  const mists = new BillboardBatch(Math.max(1, layout.boards.filter(soft).length), mistMat, atlas.cells)
  layout.boards.filter(soft).forEach((b) => place(mists, b))
  mists.commit()
  mists.mesh.renderOrder = 2
  scene.add(mists.mesh)
  const dynamic = new BillboardBatch(200, boardMat, atlas.cells)
  scene.add(dynamic.mesh)

  // fireflies along the paths
  const rng = makeRng(`${woods.seed}/fireflies`)
  const flies = []
  const phases = []
  for (let i = 0; i < 220; i += 1) {
    const e = rng.pick(woods.edges)
    const [x, z] = rng.pick(e.points)
    const fx = x + rng.range(-5, 5)
    const fz = z + rng.range(-5, 5)
    flies.push(fx, H(fx, fz) + rng.range(0.4, 2.4), fz)
    phases.push(rng.next())
  }
  const flyGeo = new THREE.BufferGeometry()
  flyGeo.setAttribute('position', new THREE.Float32BufferAttribute(flies, 3))
  flyGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1))
  const flyMat = material(FIREFLY_FRAG, { uFirefly: { value: color(PALETTE.firefly) }, uPointScale: { value: 30 } }, { vertexShader: FIREFLY_VERT })
  const fireflies = new THREE.Points(flyGeo, flyMat)
  fireflies.frustumCulled = false
  scene.add(fireflies)

  // each clearing's own drifting lights, sparks or leaves
  // drift, rise or fall; whether they shine; whether they come off the hearth; how big
  const MOTION = { fireflies: 0, wisps: 0, silk: 0, sand: 0, motes: 1, sparks: 1, embers: 1, smoke: 1, ash: 1, spray: 1, leaves: 2, needles: 2 }
  const UNLIT = new Set(['leaves', 'needles', 'smoke', 'ash', 'sand'])
  const FROM_HEARTH = new Set(['sparks', 'embers', 'smoke', 'ash'])
  const SIZE = { wisps: 3, smoke: 3 }
  for (const c of woods.clearings) {
    const theme = themeOf(c.id)
    const hearth = layout.hearths.find((h) => h.clearing === c.id) || c
    const away = largestGapAngle(c)
    for (const p of theme.particles || []) {
      // near: out toward the side away from the paths (the falls, the cave mouth, the stone)
      const out = p.near ? { x: c.x + Math.cos(away) * c.r * p.near, z: c.z + Math.sin(away) * c.r * p.near } : c
      const at = FROM_HEARTH.has(p.kind) ? hearth : out
      const seeds = []
      for (let i = 0; i < p.count; i += 1) seeds.push(rng.next(), rng.next(), rng.next())
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(p.count * 3).fill(0), 3))
      geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 3))
      const points = new THREE.Points(
        geo,
        material(
          PARTICLE_FRAG,
          {
            uCenter: { value: new THREE.Vector3(at.x, H(at.x, at.z), at.z) },
            uRadius: { value: Math.max(0.6, c.r * p.spread) },
            uHeight: { value: new THREE.Vector2(...p.height) },
            uMotion: { value: MOTION[p.kind] ?? 0 },
            uSize: { value: SIZE[p.kind] ?? 2 },
            uColor: { value: color(p.color) },
            uGlow: { value: UNLIT.has(p.kind) ? 0 : 1 },
            uBlink: { value: p.kind === 'fireflies' ? 1 : 0 },
          },
          { vertexShader: PARTICLE_VERT },
        ),
      )
      points.frustumCulled = false
      scene.add(points)
    }
  }

  // the minor places' own lights: moths, fireflies, a wisp over the graves
  const SITE_MOTION = { fireflies: 0, wisps: 0, moths: 0, motes: 1 }
  for (const site of layout.sites || []) {
    for (const p of site.particles || []) {
      const seeds = []
      for (let i = 0; i < p.count; i += 1) seeds.push(rng.next(), rng.next(), rng.next())
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(p.count * 3).fill(0), 3))
      geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 3))
      const points = new THREE.Points(
        geo,
        material(
          PARTICLE_FRAG,
          {
            uCenter: { value: new THREE.Vector3(site.x, H(site.x, site.z), site.z) },
            uRadius: { value: p.radius },
            uHeight: { value: new THREE.Vector2(...p.height) },
            uMotion: { value: SITE_MOTION[p.kind] ?? 0 },
            uSize: { value: p.kind === 'wisps' ? 3 : 2 },
            uColor: { value: color(p.color) },
            uGlow: { value: 1 },
            uBlink: { value: p.kind === 'fireflies' ? 1 : 0 },
          },
          { vertexShader: PARTICLE_VERT },
        ),
      )
      points.frustumCulled = false
      scene.add(points)
    }
  }

  // the live sky
  const sky = createSkyView({ treelineCanvas })
  scene.add(sky.group)

  return {
    scene,
    sky,
    dynamic,
    crossings,
    dispose() {
      sky.dispose()
      scene.traverse((o) => o.geometry?.dispose())
      disposables.forEach((d) => d.dispose())
    },
  }
}


function streamRibbon(points, half, levels) {
  const positions = []
  const indices = []
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(points.length - 1, i + 1)]
    const tx = b[0] - a[0]
    const tz = b[1] - a[1]
    const len = Math.hypot(tx, tz) || 1
    const nx = -tz / len
    const nz = tx / len
    const y = levels[i]
    positions.push(p[0] + nx * half, y, p[1] + nz * half, p[0] - nx * half, y, p[1] - nz * half)
    if (i < points.length - 1) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  return geo
}
