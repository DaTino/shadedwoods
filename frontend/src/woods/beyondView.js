/**
 * The gate made of real stone, and what it opens on. The arch stands fixed (it has a front and a
 * back now), built the same on both sides; its opening shows the other world, drawn from the same
 * place over there and cut off at the gate's own plane (a portal). And the Far Bluff itself, as a
 * Three.js scene of its own: its ground and cliff face, the valley below, its trees, the falls, the
 * far bluffs round the horizon, and its sky, the real sky half a year and half a day away.
 */
import * as THREE from 'three'
import { ARCH, BLUFF, BLUFF_GATE } from './beyond.js'
import { archCanvas, buildBluffAtlas, paintBluffGround, paintBluffRing, paintCliffFace, paintValley } from './beyondArt.js'
import { BillboardBatch } from './scene.js'
import { BILLBOARD_FRAG, BILLBOARD_VERT, COMMON, WORLD_VERT } from './shading.js'
import { createSkyView } from './sky/render.js'

function pixelTexture(canvas, { repeat = false, flipY = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = flipY
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

// ---- shaders ----

// lit like the ground: turned to the Sun (or Moon) is brighter
const KEYED = /* glsl */ `
vec3 keyed(vec3 c, vec3 p) {
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  if (dot(n, uCam - p) < 0.0) n = -n;
  float key = dot(n, normalize(uMoonDir)) - 0.35;
  return c * clamp(1.0 + key * 1.3 * uKeyStrength, 0.5, 1.5);
}
`
const ARCH_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const ARCH_FRAG = /* glsl */ `
${KEYED}
uniform sampler2D uMap;
uniform vec3 uStone;
varying vec3 vWorld;
varying vec3 vLocal;
void main() {
  // the sprite's pixels, laid on the stone: 24 by 26, ${ARCH.width} units across
  const float S = ${(ARCH.width / 24).toFixed(5)};
  vec2 uv = vec2((11.5 + vLocal.x / S + 0.5) / 24.0, (26.0 - vLocal.y / S) / 26.0);
  vec4 t = texture2D(uMap, clamp(uv, vec2(0.001), vec2(0.999)));
  vec3 c = t.a > 0.5 ? t.rgb : uStone;
  gl_FragColor = vec4(shade(keyed(c, vWorld), vWorld), 1.0);
}
`
// the portal: the other world's picture, drawn this frame, at the same place on the screen
const PORTAL_FRAG = /* glsl */ `
uniform sampler2D uPortal;
uniform vec2 uRes;
void main() { gl_FragColor = vec4(texture2D(uPortal, gl_FragCoord.xy / uRes).rgb, 1.0); }
`
const GROUND_FRAG = /* glsl */ `
${KEYED}
uniform sampler2D uMap;
uniform vec4 uRect; // x0, z0, width, depth
varying vec3 vWorld;
void main() {
  vec3 c = texture2D(uMap, (vWorld.xz - uRect.xy) / uRect.zw).rgb;
  gl_FragColor = vec4(shade(keyed(c, vWorld), vWorld), 1.0);
}
`
const FACE_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const FACE_FRAG = /* glsl */ `
${KEYED}
uniform sampler2D uMap;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  gl_FragColor = vec4(shade(keyed(c, vWorld), vWorld), 1.0);
}
`
const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const RING_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  if (texture2D(uMap, vUv).a < 0.5) discard;
  gl_FragColor = vec4(uColor, 1.0);
}
`

// ---- the arch ----

const S = ARCH.width / 24 // a sprite pixel, in world units
const OUT = 11 * S // the outer curve's half width
const IN = 6.4 * S // the opening's
const SPRING = 15 * S // where the outer curve springs from the pillars
const INNER_SPRING = 14 * S

function archShape() {
  const shape = new THREE.Shape()
  shape.moveTo(-OUT, 0)
  shape.lineTo(-OUT, SPRING)
  shape.absellipse(0, SPRING, OUT, 10.5 * S, Math.PI, 0, true)
  shape.lineTo(OUT, 0)
  shape.lineTo(IN, 0)
  shape.lineTo(IN, INNER_SPRING)
  shape.absellipse(0, INNER_SPRING, IN, 7.5 * S, 0, Math.PI, false)
  shape.lineTo(-IN, 0)
  shape.lineTo(-OUT, 0)
  return shape
}

function openingShape() {
  const shape = new THREE.Shape()
  shape.moveTo(-IN, 0)
  shape.lineTo(IN, 0)
  shape.lineTo(IN, INNER_SPRING)
  shape.absellipse(0, INNER_SPRING, IN, 7.5 * S, 0, Math.PI, false)
  shape.lineTo(-IN, 0)
  return shape
}

/** A gate's frame: its basis (x: across, mirrored; y: up; z: out its front) at its foot. */
export function gateMatrix(gate, y = 0) {
  const c = Math.cos(gate.yaw)
  const s = Math.sin(gate.yaw)
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(s, 0, -c), new THREE.Vector3(0, 1, 0), new THREE.Vector3(c, 0, s)).setPosition(gate.x, y, gate.z)
}

/**
 * The arch, in its world: {group, portal (its opening's surface, showing the other world), place(camAlong)}.
 * The opening's surface sits just beyond your near plane as you come through, so it never flickers.
 */
export function createArch({ canvas, uniforms, portalTexture, res, gate, y }) {
  const disposables = []
  const keep = (x) => (disposables.push(x), x)
  const tex = keep(pixelTexture(canvas))
  const mat = keep(
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uMap: { value: tex }, uStone: { value: new THREE.Color(0.2, 0.22, 0.3) } },
      vertexShader: ARCH_VERT,
      fragmentShader: COMMON + ARCH_FRAG,
    }),
  )
  const geo = keep(new THREE.ExtrudeGeometry(archShape(), { depth: ARCH.depth, bevelEnabled: false, curveSegments: 18 }))
  geo.translate(0, 0, -ARCH.depth / 2)
  const group = new THREE.Group()
  group.matrixAutoUpdate = false
  group.matrix.copy(gateMatrix(gate, y))
  group.matrixWorldNeedsUpdate = true
  group.add(new THREE.Mesh(geo, mat))
  const portalMat = keep(new THREE.ShaderMaterial({ uniforms: { uPortal: { value: portalTexture }, uRes: { value: res } }, vertexShader: WORLD_VERT, fragmentShader: PORTAL_FRAG, side: THREE.DoubleSide }))
  const portal = new THREE.Mesh(keep(new THREE.ShapeGeometry(openingShape(), 16)), portalMat)
  portal.visible = false
  group.add(portal)
  return {
    group,
    portal,
    /** Show the other world in the opening, its surface placed `along` out from the gate's middle. */
    show(along) {
      portal.visible = true
      portal.position.z = Math.max(-0.3, Math.min(0.3, along))
    },
    hide() {
      portal.visible = false
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}

// ---- the portal ----

/**
 * Drawing a world as seen through a gate. map: woods → there (a Matrix4). keep: the plane past
 * which things are drawn (anything between the borrowed camera and the far gate is cut away).
 */
export function createPortal() {
  const target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true })
  const cam = new THREE.PerspectiveCamera()
  cam.matrixAutoUpdate = true
  const m = new THREE.Matrix4()
  const plane = new THREE.Plane()
  const clip = new THREE.Vector4()
  const q = new THREE.Vector4()
  const frustum = new THREE.Frustum()
  const sphere = new THREE.Sphere()
  const pm = new THREE.Matrix4()
  return {
    target,
    camera: cam,
    resize(w, h) {
      target.setSize(w, h)
    },
    /** Is a gate (its middle, at a height) in view of the camera? */
    sees(camera, x, y, z) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(pm)
      sphere.set(new THREE.Vector3(x, y + ARCH.height / 2, z), ARCH.height * 0.7)
      return frustum.intersectsSphere(sphere)
    },
    render(renderer, scene, camera, map, point, normal, uniforms) {
      m.multiplyMatrices(map, camera.matrixWorld)
      m.decompose(cam.position, cam.quaternion, cam.scale)
      cam.updateMatrixWorld(true)
      cam.projectionMatrix.copy(camera.projectionMatrix)
      // the gate's plane becomes the near plane (Lengyel's oblique clipping)
      plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(cam.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const p = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
      clip.multiplyScalar(2 / clip.dot(q))
      p[2] = clip.x
      p[6] = clip.y
      p[10] = clip.z + 1
      p[14] = clip.w
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      const was = uniforms.uCam.value.clone()
      uniforms.uCam.value.copy(cam.position)
      renderer.setRenderTarget(target)
      renderer.render(scene, cam)
      uniforms.uCam.value.copy(was)
      return cam
    },
    dispose() {
      target.dispose()
    },
  }
}

// ---- the bluff ----

/**
 * The Far Bluff as a scene: {scene, sky, dynamic, arch, update(sky, light, camera, time, fog), dispose}.
 * uniforms: its own (createUniforms), lit by its own sky.
 */
export function createBluffWorld({ bluff, season, uniforms, portalTexture, res }) {
  const scene = new THREE.Scene()
  const disposables = []
  const keep = (x) => (disposables.push(x), x)
  const material = (frag, own = {}, extra = {}) =>
    keep(new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, vertexShader: extra.vertexShader || WORLD_VERT, fragmentShader: COMMON + frag, ...extra }))
  const H = bluff.heightAt

  // the bluff's top: a grid over it, its outer edge pulled in onto the rim
  const ground = paintBluffGround(bluff, season)
  const groundTex = keep(pixelTexture(ground.canvas))
  const x0 = ground.x0
  const z0 = ground.z0
  const nx = Math.round(ground.w)
  const nz = Math.round(ground.d)
  const pos = []
  const outside = []
  for (let j = 0; j <= nz; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      let x = x0 + i
      let z = z0 + j
      let out = false
      if (!bluff.inside(x, z) && z < BLUFF.thicket) {
        const at = nearestOnLineOf(bluff.rim, x, z)
        x = at.x
        z = at.z
        out = true
      }
      pos.push(x, H(x, z), z)
      outside.push(out)
    }
  }
  const index = []
  const v = (i, j) => j * (nx + 1) + i
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const quad = [v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)]
      if (quad.every((k) => outside[k])) continue
      index.push(quad[0], quad[2], quad[1], quad[1], quad[2], quad[3])
    }
  }
  const groundGeo = keep(new THREE.BufferGeometry())
  groundGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  groundGeo.setIndex(index)
  scene.add(new THREE.Mesh(groundGeo, material(GROUND_FRAG, { uMap: { value: groundTex }, uRect: { value: new THREE.Vector4(x0, z0, ground.w, ground.d) } }, { side: THREE.DoubleSide })))

  // the cliff face, all round the rim, down to the valley (a little batter outward at its foot)
  const faceTex = keep(pixelTexture(paintCliffFace(bluff.seed, season), { repeat: true }))
  const fpos = []
  const fuv = []
  const findex = []
  let run = 0
  bluff.rim.forEach(([x, z], i) => {
    if (i > 0) run += Math.hypot(x - bluff.rim[i - 1][0], z - bluff.rim[i - 1][1])
    const a = bluff.rim[Math.max(0, i - 1)]
    const b = bluff.rim[Math.min(bluff.rim.length - 1, i + 1)]
    const tx = b[0] - a[0]
    const tz = b[1] - a[1]
    const len = Math.hypot(tx, tz) || 1
    const ox = tz / len // outward (the rim runs west, round the tip, to the east: outward is to its left)
    const oz = -tx / len
    const top = H(x, z)
    fpos.push(x, top, z, x + ox * 4, BLUFF.base, z + oz * 4)
    fuv.push(run / 16, 0, run / 16, (top - BLUFF.base) / 32)
    if (i > 0) {
      const k = (i - 1) * 2
      findex.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  })
  const faceGeo = keep(new THREE.BufferGeometry())
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3))
  faceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2))
  faceGeo.setIndex(findex)
  scene.add(new THREE.Mesh(faceGeo, material(FACE_FRAG, { uMap: { value: faceTex } }, { vertexShader: FACE_VERT, side: THREE.DoubleSide })))

  // the valley floor, far below
  const valley = paintValley(bluff.seed, season)
  const valleyTex = keep(pixelTexture(valley.canvas))
  const floor = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(valley.size, valley.size).rotateX(-Math.PI / 2).translate(valley.x0 + valley.size / 2, BLUFF.base, valley.z0 + valley.size / 2)),
    material(GROUND_FRAG, { uMap: { value: valleyTex }, uRect: { value: new THREE.Vector4(valley.x0, valley.z0, valley.size, valley.size) } }),
  )
  floor.frustumCulled = false
  scene.add(floor)

  // trees, rocks, grass and the falls: billboards, like the woods'
  const atlas = buildBluffAtlas(bluff.seed, season)
  const atlasTex = keep(pixelTexture(atlas.canvas))
  const boardMat = material(BILLBOARD_FRAG, { uAtlas: { value: atlasTex } }, { vertexShader: BILLBOARD_VERT, side: THREE.DoubleSide })
  const below = []
  const rng = mulberry(bluff.seed)
  // the floodplain woods at the cliff's foot, and on the islands, seen from far above
  for (let k = 0; k < 320; k += 1) {
    const x = (rng() * 2 - 1) * 260
    const z = BLUFF.thicket - BLUFF.reach - 10 - rng() * 170
    const river = -230 + Math.sin(x * 0.004) * 40 + Math.sin(x * 0.011 + 1) * 14
    if (Math.abs(z - river) < 52) continue
    if (bluff.inside(x, z)) continue
    below.push({ sprite: ['pine_0', 'oak_0', 'oak_1', 'cedar_0'][k % 4], x, y: BLUFF.base, z, w: 3.2 + rng() * 2 })
  }
  const boards = [
    ...bluff.trees.map((t) => ({ sprite: `${t.kind}_${t.v}`, x: t.x, y: H(t.x, t.z), z: t.z, w: t.w })),
    ...bluff.rocks.map((r) => ({ sprite: `rock_${r.v}`, x: r.x, y: H(r.x, r.z) - 0.1, z: r.z, w: r.w })),
    ...bluff.tufts.map((t) => ({ sprite: `tuft_${t.v}`, x: t.x, y: H(t.x, t.z), z: t.z, w: t.w })),
    { sprite: 'falls', x: bluff.head.x + bluff.head.ox * 1.4, y: H(bluff.head.x, bluff.head.z) - 33, z: bluff.head.z + bluff.head.oz * 1.4, w: 3.3 },
    ...below,
  ]
  const statics = new BillboardBatch(boards.length, boardMat, atlas.cells)
  boards.forEach((b) => statics.add(b.sprite, b.x, b.y, b.z, b.w))
  statics.commit()
  scene.add(statics.mesh)
  const dynamic = new BillboardBatch(16, boardMat, atlas.cells)
  scene.add(dynamic.mesh)

  // the gate, standing on the bluff (with snow on it, in winter)
  const arch = createArch({ canvas: archCanvas(bluff.seed, season), uniforms, portalTexture, res, gate: BLUFF_GATE, y: 0 })
  scene.add(arch.group)

  // the sky over there, and the far bluffs round the horizon
  const empty = document.createElement('canvas')
  empty.width = 4
  empty.height = 4
  const sky = createSkyView({ treelineCanvas: empty })
  scene.add(sky.group)
  const ringTex = keep(pixelTexture(paintBluffRing(bluff.seed), { flipY: true }))
  const ringMat = keep(
    new THREE.ShaderMaterial({ uniforms: { uMap: { value: ringTex }, uColor: { value: new THREE.Color() } }, vertexShader: RING_VERT, fragmentShader: RING_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false }),
  )
  const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(460, 460, 46, 96, 1, true)), ringMat)
  ring.renderOrder = -2
  ring.frustumCulled = false
  scene.add(ring)

  return {
    scene,
    sky,
    dynamic,
    arch,
    atlas,
    /** otherSky, otherLight: skyAt/lightingFor over there; camera: wherever you're looking from. */
    update(otherSky, otherLight, camera, time, fog) {
      sky.update(otherSky, otherLight, camera.position, time, fog)
      ring.position.set(camera.position.x, camera.position.y + 14, camera.position.z)
      ringMat.uniforms.uColor.value.setRGB(...fog.map((c, i) => c * 0.55 + otherLight.horizon[i] * 0.25))
    },
    dispose() {
      sky.dispose()
      arch.dispose()
      scene.traverse((o) => o.geometry?.dispose())
      disposables.forEach((d) => d.dispose())
    },
  }
}

function nearestOnLineOf(line, x, z) {
  let best = { x: line[0][0], z: line[0][1], d: Infinity }
  for (let i = 0; i < line.length - 1; i += 1) {
    const [ax, az] = line[i]
    const [bx, bz] = line[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best.d) best = { x: ax + dx * t, z: az + dz * t, d }
  }
  return best
}

function mulberry(seed) {
  let a = [...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
