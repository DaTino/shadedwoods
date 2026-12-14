/**
 * Draws the real sky (from astro.js) Doom-style: a dome coloured by the hour, ~5,000 catalogue
 * stars (true positions, sized by magnitude, tinted by colour index), the Milky Way, the bright
 * planets, a pixel-art Moon showing its actual phase (lit edge facing the Sun), the Sun by day,
 * and a far treeline silhouette ring. Everything travels with the camera and sits behind the woods.
 */
import * as THREE from 'three'
import { PALETTE, rgb01 } from '../palette.js'
import { raDecToVector } from './astro.js'
import milkyData from './milkyway.json'
import starData from './stars.json'

const DOME_R = 500
const MOON_DEG = 5 // the Moon drawn about 10× life size, as games and paintings do
const SUN_DEG = 3.0

function pixelTexture(canvas, { flipY = false } = {}) {
  const t = new THREE.CanvasTexture(canvas)
  t.flipY = flipY
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.generateMipmaps = false
  return t
}

/** Star colour from its B−V index: hot blue-white through white and yellow to orange-red. */
function starColor(bv) {
  const stops = [
    [-0.3, [0.68, 0.78, 1.0]],
    [0.0, [0.86, 0.9, 1.0]],
    [0.4, [1.0, 1.0, 0.98]],
    [0.8, [1.0, 0.93, 0.8]],
    [1.2, [1.0, 0.82, 0.62]],
    [1.8, [1.0, 0.66, 0.46]],
  ]
  for (let i = 1; i < stops.length; i += 1) {
    if (bv <= stops[i][0]) {
      const [b0, c0] = stops[i - 1]
      const [b1, c1] = stops[i]
      const t = Math.max(0, (bv - b0) / (b1 - b0))
      return c0.map((v, k) => v + (c1[k] - v) * t)
    }
  }
  return stops[stops.length - 1][1]
}

/** The Milky Way as an equirectangular (RA × Dec) brightness map. */
function paintMilkyWay() {
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  g.filter = 'blur(3px)'
  milkyData.levels.forEach((rings) => {
    g.fillStyle = 'rgba(255,255,255,0.2)'
    for (const shift of [-W, 0, W]) {
      g.beginPath()
      for (const ring of rings) {
        let prev = null
        let offset = 0
        ring.forEach(([lon, lat], i) => {
          if (prev !== null && lon - prev > 180) offset -= 360
          if (prev !== null && lon - prev < -180) offset += 360
          prev = lon
          const x = ((lon + offset + 180) / 360) * W + shift
          const y = ((90 - lat) / 180) * H
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        })
        g.closePath()
      }
      g.fill('evenodd')
    }
  })
  return canvas
}

/** Pixel-art Moon: maria, terminator for the phase angle, lit edge towards `limb` (0 = up). */
export function paintMoon(phaseAngleDeg, limb, size = 30) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  const img = g.createImageData(size, size)
  const i = (phaseAngleDeg * Math.PI) / 180
  const light = [Math.sin(i) * Math.sin(limb), Math.sin(i) * Math.cos(limb), Math.cos(i)]
  const [lit0, lit1, lit2, dark] = PALETTE.moon.map(rgb01)
  const maria = (x, y) =>
    Math.hypot(x + 0.25, y - 0.2) < 0.32 || Math.hypot(x - 0.18, y - 0.32) < 0.22 || Math.hypot(x + 0.05, y + 0.3) < 0.18 || Math.hypot(x - 0.35, y + 0.05) < 0.15
  const r = size / 2 - 1
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5 - size / 2) / r
      const y = (size / 2 - py - 0.5) / r
      const rr = x * x + y * y
      if (rr > 1) continue
      const z = Math.sqrt(1 - rr)
      const lambert = x * light[0] + y * light[1] + z * light[2]
      let c
      if (lambert > 0.02) {
        const shade = lambert > 0.5 ? lit0 : lambert > 0.2 ? lit1 : lit2
        c = maria(x, y) ? shade.map((v) => v * 0.78) : shade
      } else {
        c = dark.map((v) => v * 0.28) // earthshine on the dark side
      }
      const k = (py * size + px) * 4
      img.data[k] = c[0] * 255
      img.data[k + 1] = c[1] * 255
      img.data[k + 2] = c[2] * 255
      img.data[k + 3] = lambert > 0.02 ? 255 : 120
    }
  }
  g.putImageData(img, 0, 0)
  return canvas
}

function paintSun(size = 16) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  const [core, mid, edge] = PALETTE.sun
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const d = Math.hypot(px + 0.5 - size / 2, py + 0.5 - size / 2) / (size / 2)
      if (d > 1) continue
      g.fillStyle = d < 0.55 ? core : d < 0.8 ? mid : edge
      g.fillRect(px, py, 1, 1)
    }
  }
  return canvas
}

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const DOME_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform vec3 uSunDir;
uniform vec3 uSunGlow;
uniform float uSunGlowStrength;
uniform vec3 uMoonDir;
uniform float uMoonGlow;
uniform mat3 uWorldToEqj;
uniform sampler2D uMilky;
uniform float uMilkyStrength;
varying vec3 vDir;
void main() {
  vec3 v = normalize(vDir);
  float alt = v.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(alt, 0.0, 1.0), 0.45));
  // the glow on the Sun's side of the sky, strongest low down
  vec3 sunFlat = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5);
  float toward = max(dot(normalize(vec3(v.x, 0.0, v.z) + 1e-5), sunFlat), 0.0);
  float near = max(dot(v, uSunDir), 0.0);
  col += uSunGlow * uSunGlowStrength * (0.55 * pow(toward, 3.0) * exp(-max(alt, 0.0) * 5.0) + 0.6 * pow(near, 12.0));
  // moonlit haze around the Moon
  col += vec3(0.42, 0.46, 0.6) * uMoonGlow * pow(max(dot(v, uMoonDir), 0.0), 80.0);
  // the Milky Way, where it really is
  vec3 e = uWorldToEqj * v;
  vec2 uv = vec2(atan(e.y, e.x) / 6.2831853 + 0.5, asin(clamp(e.z, -1.0, 1.0)) / 3.1415927 + 0.5);
  col += texture2D(uMilky, uv).r * uMilkyStrength * vec3(0.17, 0.19, 0.26) * smoothstep(0.0, 0.25, alt);
  if (alt < 0.0) col = mix(uHorizon, uFog, clamp(-alt * 10.0, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`

const STAR_VERT = /* glsl */ `
attribute float aMag;
attribute vec3 aColor;
uniform mat3 uToWorld;
uniform float uVisibility;
uniform float uLimit;
uniform float uTime;
varying vec3 vColor;
varying float vBright;
void main() {
  vec3 dir = uToWorld * position;
  // brightness by magnitude (compressed, so the faint ones still read), dimmed near the horizon
  float bright = pow(2.512, -(aMag - 1.0) * 0.48) + 0.06;
  float vis = uVisibility * smoothstep(uLimit + 0.4, uLimit - 0.5, aMag) * smoothstep(-0.01, 0.14, dir.y);
  float twinkle = 0.82 + 0.18 * sin(uTime * (2.0 + fract(aMag * 7.13) * 4.0) + aMag * 41.0 + position.x * 90.0);
  vBright = bright * vis * twinkle;
  vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * ${DOME_R - 20}.0, 1.0);
  gl_PointSize = aMag < -1.5 ? 3.0 : aMag < 1.4 ? 2.0 : 1.0;
  if (vBright < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`

// lines drawn tonight between stars (Join the Stars), faint, brighter the more often traced
const LINE_VERT = /* glsl */ `
attribute float aBright;
uniform mat3 uToWorld;
uniform float uVisibility;
varying float vBright;
void main() {
  vec3 dir = uToWorld * position;
  vBright = aBright * uVisibility * smoothstep(-0.01, 0.14, dir.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * ${DOME_R - 25}.0, 1.0);
}
`

const LINE_FRAG = /* glsl */ `
varying float vBright;
void main() {
  if (vBright < 0.02) discard;
  gl_FragColor = vec4(vec3(1.0, 0.88, 0.66) * vBright, 1.0);
}
`

// the northern lights: green curtains low over the north, folding and drifting (Northlight Heath)
const AURORA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const AURORA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float x = vUv.x * 40.0;
  // the curtains' lower hem wavers, and they're brightest along it, fading as they rise
  float hem = 0.06 + 0.05 * sin(x * 0.45 + uTime * 0.12) + 0.03 * sin(x * 1.3 - uTime * 0.2);
  float above = vUv.y - hem;
  float lit = above < 0.0 ? 0.0 : smoothstep(0.0, 0.03, above) * exp(-above * 2.8);
  float fold = 0.55 + 0.45 * sin(x * 0.9 + sin(x * 0.23 + uTime * 0.25) * 2.5 + uTime * 0.1);
  float rays = 0.75 + 0.25 * sin(x * 7.0 + uTime * 0.6 + sin(x * 0.4) * 2.0);
  float ends = sin(vUv.x * 3.14159);
  float a = fold * rays * lit * ends * uStrength;
  vec3 col = mix(vec3(0.3, 1.0, 0.6), vec3(0.6, 0.35, 0.95), smoothstep(0.15, 0.7, above));
  gl_FragColor = vec4(col * a * 0.6, 1.0);
}
`

const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vBright;
void main() {
  gl_FragColor = vec4(vColor * min(vBright, 1.2), 1.0);
}
`

const DISC_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const DISC_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uFade;
varying vec2 vUv;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * uFade;
  if (a < 0.05 || a < bayer4(gl_FragCoord.xy) * 0.9) discard;
  gl_FragColor = vec4(t.rgb * uTint, 1.0);
}
`

const RING_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  if (texture2D(uMap, vec2(fract(vUv.x * 3.0), vUv.y)).a < 0.5) discard;
  gl_FragColor = vec4(uColor, 1.0);
}
`

export function createSkyView({ treelineCanvas }) {
  const group = new THREE.Group()
  const disposables = []
  const keep = (x) => {
    disposables.push(x)
    return x
  }
  const behind = (material, order) => {
    Object.assign(material, { depthTest: false, depthWrite: false })
    return order
  }

  // dome
  const milkyTex = keep(new THREE.CanvasTexture(paintMilkyWay()))
  const domeU = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, -1, 0) },
    uSunGlow: { value: new THREE.Color() },
    uSunGlowStrength: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uMoonGlow: { value: 0 },
    uWorldToEqj: { value: new THREE.Matrix3() },
    uMilky: { value: milkyTex },
    uMilkyStrength: { value: 0 },
  }
  const domeMat = keep(new THREE.ShaderMaterial({ uniforms: domeU, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide }))
  const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(DOME_R, 32, 16)), domeMat)
  dome.renderOrder = behind(domeMat, -5)
  group.add(dome)

  // stars (J2000 vectors, rotated into the sky by uToWorld)
  const positions = []
  const mags = []
  const colors = []
  for (const [ra, dec, mag, bv] of starData.stars) {
    positions.push(...raDecToVector(ra, dec))
    mags.push(mag)
    colors.push(...starColor(bv))
  }
  const starGeo = keep(new THREE.BufferGeometry())
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  starGeo.setAttribute('aMag', new THREE.Float32BufferAttribute(mags, 1))
  starGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3))
  const starU = {
    uToWorld: { value: new THREE.Matrix3() },
    uVisibility: { value: 0 },
    uLimit: { value: 6 },
    uTime: { value: 0 },
  }
  const starMat = keep(new THREE.ShaderMaterial({ uniforms: starU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, blending: THREE.AdditiveBlending }))
  const stars = new THREE.Points(starGeo, starMat)
  stars.frustumCulled = false
  stars.renderOrder = behind(starMat, -4)
  group.add(stars)

  // the northern lights, over the north (see setAurora)
  const auroraU = { uTime: { value: 0 }, uStrength: { value: 0 } }
  const auroraMat = keep(
    new THREE.ShaderMaterial({ uniforms: auroraU, vertexShader: AURORA_VERT, fragmentShader: AURORA_FRAG, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, transparent: true }),
  )
  // an arc of curtain round the north (-z), from just above the horizon up toward the zenith
  const aurora = new THREE.Mesh(keep(new THREE.CylinderGeometry(DOME_R - 30, DOME_R - 30, 220, 48, 1, true, Math.PI - 1.15, 2.3)), auroraMat)
  aurora.position.y = 130
  aurora.frustumCulled = false
  aurora.renderOrder = behind(auroraMat, -3)
  aurora.visible = false
  group.add(aurora)

  // tonight's lines between stars, shared by everyone (see setLines)
  const lineGeo = keep(new THREE.BufferGeometry())
  const lineMat = keep(new THREE.ShaderMaterial({ uniforms: starU, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, blending: THREE.AdditiveBlending }))
  const lines = new THREE.LineSegments(lineGeo, lineMat)
  lines.frustumCulled = false
  lines.renderOrder = behind(lineMat, -3)
  lines.visible = false
  group.add(lines)

  // planets: world directions, updated with the sky
  const planetGeo = keep(new THREE.BufferGeometry())
  planetGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3))
  planetGeo.setAttribute('aMag', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1))
  planetGeo.setAttribute('aColor', new THREE.Float32BufferAttribute([1, 1, 0.92, 1, 0.72, 0.55, 1, 0.95, 0.85, 1, 0.92, 0.72], 3))
  const planetU = {
    uToWorld: { value: new THREE.Matrix3() }, // identity: positions are already world directions
    uVisibility: { value: 0 },
    uLimit: { value: 10 },
    uTime: starU.uTime,
  }
  const planetMat = keep(new THREE.ShaderMaterial({ uniforms: planetU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, blending: THREE.AdditiveBlending }))
  const planets = new THREE.Points(planetGeo, planetMat)
  planets.frustumCulled = false
  planets.renderOrder = behind(planetMat, -4)
  group.add(planets)

  // Moon and Sun: camera-facing discs
  const disc = (canvas, order) => {
    const tex = keep(pixelTexture(canvas, { flipY: true })) // painted top row up
    const mat = keep(new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 } },
      vertexShader: DISC_VERT,
      fragmentShader: DISC_FRAG,
      side: THREE.DoubleSide,
    }))
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), mat)
    mesh.renderOrder = behind(mat, order)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
    return mesh
  }
  const moon = disc(paintMoon(90, 0), -3)
  const sun = disc(paintSun(), -3)
  let moonKey = ''

  // far treeline ring at the horizon
  const ringTex = keep(pixelTexture(treelineCanvas, { flipY: true }))
  const ringMat = keep(new THREE.ShaderMaterial({
    uniforms: { uMap: { value: ringTex }, uColor: { value: new THREE.Color() } },
    vertexShader: DISC_VERT,
    fragmentShader: RING_FRAG,
    side: THREE.BackSide,
  }))
  const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(460, 460, 46, 96, 1, true)), ringMat)
  ring.position.y = 14 // silhouettes rise just above the horizon
  ring.renderOrder = behind(ringMat, -2)
  group.add(ring)

  // (the group itself follows the camera, so discs are placed relative to it)
  const placeDisc = (mesh, dir, degrees) => {
    const d = new THREE.Vector3(...dir)
    let right = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0))
    if (right.lengthSq() < 1e-8) right = new THREE.Vector3(1, 0, 0)
    right.normalize()
    const up = new THREE.Vector3().crossVectors(right, d)
    const size = 2 * (DOME_R - 40) * Math.tan(((degrees / 2) * Math.PI) / 180)
    mesh.matrix.makeBasis(right.multiplyScalar(size), up.multiplyScalar(size), d.clone().negate())
    mesh.matrix.setPosition(d.multiplyScalar(DOME_R - 40))
    mesh.matrixWorldNeedsUpdate = true
  }

  return {
    group,
    /** The northern lights: 0 (none) to 1 (bright). */
    setAurora(strength) {
      auroraU.uStrength.value = strength
      aurora.visible = strength > 0.01
    },
    /** Lines drawn in tonight's sky: [{a, b, count}] (catalogue rows). The more often, the brighter. */
    setLines(list) {
      const pos = []
      const bright = []
      for (const { a, b, count } of list) {
        const sa = starData.stars[a]
        const sb = starData.stars[b]
        if (!sa || !sb) continue
        pos.push(...raDecToVector(sa[0], sa[1]), ...raDecToVector(sb[0], sb[1]))
        const k = Math.min(0.55, 0.14 + 0.1 * Math.log2(1 + count))
        bright.push(k, k)
      }
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      lineGeo.setAttribute('aBright', new THREE.Float32BufferAttribute(bright, 1))
      lines.visible = pos.length > 0
    },
    /** sky: from skyAt(); light: from lightingFor(); fog: the air colour actually in use. */
    update(sky, light, cam, time, fog) {
      group.position.copy(cam)
      const set3 = (u, arr) => u.value.setRGB(arr[0], arr[1], arr[2])
      set3(domeU.uZenith, light.zenith)
      set3(domeU.uHorizon, light.horizon)
      set3(domeU.uFog, fog)
      set3(domeU.uSunGlow, light.sunGlow)
      domeU.uSunGlowStrength.value = light.sunGlowStrength
      domeU.uSunDir.value.set(...sky.sun.dir)
      domeU.uMoonDir.value.set(...sky.moon.dir)
      domeU.uMoonGlow.value = sky.moon.alt > -2 ? sky.moon.fraction * (1 - light.day * 0.8) : 0
      domeU.uMilkyStrength.value = light.milkyWay
      const [c0, c1, c2] = sky.eqjToWorld
      starU.uToWorld.value.set(c0[0], c1[0], c2[0], c0[1], c1[1], c2[1], c0[2], c1[2], c2[2])
      domeU.uWorldToEqj.value.copy(starU.uToWorld.value).transpose()
      starU.uVisibility.value = light.starVisibility
      starU.uLimit.value = light.limitingMag
      starU.uTime.value = time
      auroraU.uTime.value = time
      planetU.uVisibility.value = Math.min(1, light.starVisibility * 1.6 + 0.15 * (1 - light.day))
      sky.planets.forEach((p, k) => {
        planetGeo.attributes.position.setXYZ(k, ...p.dir)
        planetGeo.attributes.aMag.setX(k, p.mag)
      })
      planetGeo.attributes.position.needsUpdate = true
      planetGeo.attributes.aMag.needsUpdate = true

      // Moon: repaint when its phase or tilt has visibly changed
      const key = `${Math.round(sky.moon.phaseAngle)}:${Math.round((sky.moon.limb * 180) / Math.PI / 3)}`
      if (key !== moonKey) {
        moonKey = key
        const tex = moon.material.uniforms.uMap.value
        tex.image = paintMoon(sky.moon.phaseAngle, sky.moon.limb)
        tex.needsUpdate = true
      }
      moon.visible = sky.moon.alt > -3
      placeDisc(moon, sky.moon.dir, MOON_DEG)
      moon.material.uniforms.uFade.value = 1 - light.day * 0.45
      moon.material.uniforms.uTint.value.setRGB(1, 1, 1).lerp(new THREE.Color(...light.horizon), light.day * 0.4)

      sun.visible = sky.sun.alt > -3
      placeDisc(sun, sky.sun.dir, SUN_DEG)
      const low = Math.max(0, Math.min(1, sky.sun.alt / 12))
      sun.material.uniforms.uTint.value.setRGB(1.4, 0.75 + 0.6 * low, 0.45 + 0.8 * low)

      ringMat.uniforms.uColor.value.setRGB(...fog.map((v, i) => v * 0.55 + light.horizon[i] * 0.25))
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}
