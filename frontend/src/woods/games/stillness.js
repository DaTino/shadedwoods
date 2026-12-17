/**
 * Stillness (A Quiet Bench, at dusk or night). Played in the woods themselves: sit on the bench, and
 * keep still. While you wait, the woods go about their business in front of you: a hare, a deer at
 * the edge of the trees, a fox, an owl on a branch. Keep still long enough and the fireflies rise out
 * of the grass and gather into pictures, one after another: a tale, told in light, the same tale for
 * everyone on a given night (tales.js: four stories of the western Great Lakes peoples, credited).
 * Turn your head and they scatter into the grass; sit still again and they rise and go on. Sit
 * through the whole tale and it has a page in your journal: its last picture, and whose story it is.
 *
 * The haunting (only while you wait, never during a tale): someone sits down on the bench beside
 * you. When you turn to look, there's no one.
 *
 * deps: {scene, terrain, woods, sound, finish(result) -> Promise<{newBest, newToday, tonight}>, day, heard() -> tale ids, rng}
 */
import * as THREE from 'three'
import { reactive } from 'vue'
import { note } from './kit.js'
import { match, sample, TALE_IDS, TALES, taleFor } from './tales.js'

const EYE = 1.15
export const STILL_FOR = 15 // seconds of stillness before the fireflies rise
export const SETTLE = 6 // and, scattered, before they rise again
const RISE = 4.5
const MORPH = 3.5
export const HOLD = 15 // each picture, held
const LINGER = 5
const LEAVE = 6
export const FIREFLIES = 220
const FRAME = { scale: 0.14, ahead: 11, lift: 1.1 } // the pictures: 14 by 7 across, 11 out in front of the bench

export const ANIMALS = {
  hare: { sprite: 'hare', w: 0.55, stillness: 0, stay: [3, 5], weight: 4 },
  deer: { sprite: 'deer', w: 1.9, stillness: 4, stay: [4, 7], weight: 3 },
  fox: { sprite: 'fox', w: 1.1, stillness: 8, stay: [2.5, 4], weight: 2 },
  owl: { sprite: 'owl_perched', w: 0.6, stillness: 11, stay: [4, 6], weight: 1, perch: 2.6 },
}

/** How long a whole tale takes, from the fireflies rising to their going (seconds). */
export const TALE_LENGTH = RISE + 6 * HOLD + 5 * MORPH + LINGER + LEAVE

export const STILLNESS = {
  id: 'stillness',
  title: 'Stillness',
  fieldNote: 'Sit still in the woods for twenty minutes and the animals start going about their business again.',
  help: 'Sit still, and wait · don’t turn your head (← →), or the fireflies scatter · Esc to get up',
  sounds: ['night', 'leaf'],
  showScore: (n) => `${Math.max(0, Math.floor(n / 100))} of ${TALE_IDS.length} tales`,
  /** Under the keepsake: whose story each tale you've heard is. */
  keepsakeLines: ({ tales = [] } = {}) => tales.filter((id) => TALES[id]).map((id) => `${TALES[id].title}: ${TALES[id].credit}`),

  /** The keepsake: the last picture of each tale you've sat through, in firefly light. */
  drawKeepsake(g, { tales = [], seen = null }, w, h) {
    if (!tales.length && seen) {
      // (an older page: the creatures seen)
      g.fillStyle = '#3a2414'
      g.font = '8px Georgia, serif'
      Object.entries(seen)
        .filter(([, n]) => n)
        .slice(0, 4)
        .forEach(([kind, n], i) => g.fillText(`${n} ${kind}${n === 1 ? '' : kind === 'deer' ? '' : 's'}`, 4, 10 + i * 10))
      return
    }
    g.fillStyle = '#10141c'
    g.fillRect(0, 0, w, h)
    const cells = tales.filter((id) => TALES[id]).slice(0, 4)
    const cw = cells.length > 1 ? w / 2 : w
    const ch = cells.length > 2 ? h / 2 : h
    cells.forEach((id, i) => {
      const scenes = TALES[id].scenes
      const ox = (i % 2) * cw
      const oy = Math.floor(i / 2) * ch
      // fitted to the picture itself (not the empty sky round it)
      const pts = sample(scenes[scenes.length - 1], 140)
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const k = Math.min((cw - 6) / (x1 - x0 || 1), (ch - 6) / (y1 - y0 || 1))
      const dx = ox + (cw - (x1 - x0) * k) / 2
      const dy = oy + (ch + (y1 - y0) * k) / 2
      g.fillStyle = '#e6ff9e'
      for (const [x, y] of pts) g.fillRect(Math.round(dx + (x - x0) * k), Math.round(dy - (y - y0) * k), 1, 1)
    })
  },
}

const VERT = /* glsl */ `
attribute float aBright;
varying float vBright;
uniform float uScale;
void main() {
  vBright = aBright;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, uScale * (0.55 + aBright * 0.6) / -mv.z);
}
`
const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vBright;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float a = (r < 0.22 ? 1.0 : 0.45) * vBright;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`

export function createStillness({ scene = null, terrain, woods, sound, finish, day = 'today', heard = () => [], rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, end: null })
  let run = null

  // the fireflies, all of them in one set of points
  const pos = new Float32Array(FIREFLIES * 3)
  const bright = new Float32Array(FIREFLIES)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aBright', new THREE.BufferAttribute(bright, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0.9, 1.0, 0.62) }, uScale: { value: 30 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false, // (a tale is never hidden behind a trunk)
    blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.visible = false
  scene?.add(points)

  /** Facing away from the nearest path, into the woods. */
  function facing(site) {
    let best = null
    for (const e of woods.edges) {
      for (const [x, z] of e.points) {
        const d = Math.hypot(x - site.x, z - site.z)
        if (!best || d < best.d) best = { d, x, z }
      }
    }
    return best ? Math.atan2(site.z - best.z, site.x - best.x) : 0
  }

  /** A point of a picture (frame x, y), out in front of the bench. */
  function inFront(r, fx, fy) {
    const c = Math.cos(r.yaw)
    const s = Math.sin(r.yaw)
    const cx = r.at.x + c * FRAME.ahead
    const cz = r.at.z + s * FRAME.ahead
    const across = (fx - 50) * FRAME.scale
    return [cx - s * across, r.eye + FRAME.lift + (fy - 25) * FRAME.scale, cz + c * across]
  }

  function spawn() {
    const r = run
    const options = Object.entries(ANIMALS).filter(([, a]) => r.still >= a.stillness)
    const total = options.reduce((t, [, a]) => t + a.weight, 0)
    let u = rng() * total
    const [kind, a] = options.find(([, o]) => (u -= o.weight) <= 0) ?? options[0]
    const bearing = r.yaw + (rng() - 0.5) * 0.9
    const dist = (a.perch ? 7 : 9) + rng() * 10
    const x = r.at.x + Math.cos(bearing) * dist
    const z = r.at.z + Math.sin(bearing) * dist
    r.animals.push({ kind, x, z, y: terrain.height(x, z) + (a.perch ?? 0), t: 0, stay: a.stay[0] + rng() * (a.stay[1] - a.stay[0]), hiding: false, flip: rng() < 0.5 })
  }

  /** Each firefly's place in the grass, in front of the bench. */
  function grassSpots(r) {
    const c = Math.cos(r.yaw)
    const s = Math.sin(r.yaw)
    return Array.from({ length: FIREFLIES }, () => {
      const along = FRAME.ahead + (rng() - 0.5) * 6
      const across = (rng() - 0.5) * 16
      const x = r.at.x + c * along - s * across
      const z = r.at.z + s * along + c * across
      return [x, terrain.height(x, z) + 0.15, z]
    })
  }

  /** The fireflies go to a picture (from wherever they are). */
  function aim(r, k) {
    const pic = sample(TALES[r.tale.id].scenes[k], FIREFLIES)
    const now = r.flies.map((f) => f.frame ?? [50 + (rng() - 0.5) * 100, -10])
    const to = match(now, pic)
    r.flies.forEach((f, i) => {
      f.frame = to[i]
      f.target = inFront(r, ...to[i])
    })
  }

  function scatter(r) {
    const t = r.tale
    if (t.scattered) return
    t.scattered = true
    t.settle = 0
    t.paused = { state: t.state, t: t.t }
    r.flies.forEach((f, i) => (f.target = r.grass[i]))
    r.message = 'The fireflies scatter into the grass. Sit still.'
    sound.play('leaf', { volume: 0.2, rate: 0.7 })
  }

  async function complete() {
    const r = run
    const id = r.tale.id
    hud.phase = 'over'
    const tales = [...new Set([...(heard() || []), id])]
    const result = await finish({ score: 100 * tales.length, keepsake: { tales, last: id } })
    hud.end = { ...(result || {}), score: 100 * tales.length, quiet: true, kept: 'It’s in your journal.', message: `${TALES[id].title}. ${TALES[id].credit}.`, again: 'Space to sit a while longer · Esc to get up' }
  }

  function tellTale(dt) {
    const r = run
    const t = r.tale
    const last = TALES[t.id].scenes.length - 1
    t.t += dt
    if (t.scattered) {
      // in the grass, waiting for you to be still again
      if (r.still >= SETTLE) {
        t.scattered = false
        t.resume = { ...t.paused }
        t.state = 'rising'
        t.t = 0
        aim(r, t.scene)
        r.message = ''
      }
      return
    }
    if (t.state === 'rising' && t.t > RISE) {
      if (t.resume) Object.assign(t, t.resume, { resume: null })
      else Object.assign(t, { state: 'hold', t: 0 })
      if (t.state === 'rising') Object.assign(t, { state: 'hold', t: 0 })
    } else if (t.state === 'hold' && t.t > HOLD) {
      if (t.scene < last) {
        t.scene += 1
        aim(r, t.scene)
        Object.assign(t, { state: 'morph', t: 0 })
      } else Object.assign(t, { state: 'linger', t: 0 })
    } else if (t.state === 'morph' && t.t > MORPH) Object.assign(t, { state: 'hold', t: 0 })
    else if (t.state === 'linger' && t.t > LINGER) {
      // and away, up into the trees
      r.flies.forEach((f) => (f.target = [f.target[0] + (rng() - 0.5) * 8, f.target[1] + 4 + rng() * 6, f.target[2] + (rng() - 0.5) * 8]))
      Object.assign(t, { state: 'leaving', t: 0 })
      sound.chime(note(4), { volume: 0.03, duration: 2 })
    } else if (t.state === 'leaving' && t.t > LEAVE) {
      t.state = 'done'
      complete()
    }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    start(spot) {
      const site = spot.site
      const at = { x: site.x, z: site.z }
      run = {
        at,
        yaw: facing(site),
        eye: terrain.height(site.x, site.z) + EYE,
        t: 0,
        still: 0,
        hush: 0,
        next: 2.5,
        animals: [],
        tale: { id: taleFor(day), state: 'grass', scene: 0, t: 0, scattered: false },
        beside: rng() < 0.4 ? { at: 5 + rng() * 7, shown: false, gone: false, t: 0 } : null,
        message: 'Sit still, and wait.',
      }
      const r = run
      r.grass = grassSpots(r)
      r.flies = r.grass.map((g) => ({ p: [...g], target: g, frame: null, phase: rng() * 6.28, rate: 1.5 + rng() * 2 }))
      Object.assign(hud, { phase: 'play', end: null })
      points.visible = true
      sound.loop('night', { volume: 0.3 })
    },

    stop() {
      run = null
      hud.phase = 'off'
      points.visible = false
      sound.stopLoop('night')
    },

    /** Where the camera sits: on the bench, looking out. */
    get view() {
      if (!run) return null
      const y = run.eye
      return { from: [run.at.x, y, run.at.z], at: [run.at.x + Math.cos(run.yaw) * 10, y - 0.4, run.at.z + Math.sin(run.yaw) * 10] }
    },

    /** input: {pressed, taps, held: {left, right}} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
      const telling = r.tale.state !== 'grass'
      for (const a of r.animals) {
        const kind = ANIMALS[a.kind]
        const fade = a.hiding ? Math.max(0, 1 - a.t * 3) : Math.min(1, a.t / 1.2) * Math.min(1, (a.stay - a.t) / 0.8 + 1)
        if (fade > 0.02) dyn?.add(kind.sprite, a.x, a.y, a.z, kind.w, { opacity: Math.max(0, Math.min(1, fade)), flip: a.flip })
      }
      if (r.beside?.shown && !r.beside.gone) {
        // someone, sitting beside you, at the edge of your sight
        const side = r.yaw + 0.62
        dyn?.add('hooded', r.at.x + Math.cos(side) * 1.6, terrain.height(r.at.x, r.at.z), r.at.z + Math.sin(side) * 1.6, 0.9, { opacity: Math.min(0.55, r.beside.t), tint: [0.75, 0.78, 0.9] })
      }
      // the fireflies: each drifting to where it's going, wavering, blinking
      const t = r.tale
      const speed = t.state === 'leaving' ? 0.5 : t.scattered ? 1.6 : t.state === 'rising' ? 1.1 : 1.4
      r.flies.forEach((f, i) => {
        const k = Math.min(1, dt * speed)
        for (let a = 0; a < 3; a += 1) f.p[a] += (f.target[a] - f.p[a]) * k
        const wob = t.state === 'grass' || t.scattered ? 0.25 : 0.05
        pos[i * 3] = f.p[0] + Math.sin(r.t * 0.9 + f.phase) * wob
        pos[i * 3 + 1] = f.p[1] + Math.sin(r.t * 1.3 + f.phase * 2) * wob
        pos[i * 3 + 2] = f.p[2] + Math.cos(r.t * 0.8 + f.phase) * wob
        const blink = 0.5 + 0.5 * Math.sin(r.t * f.rate + f.phase)
        const level = t.state === 'grass' || t.scattered ? 0.12 + 0.25 * blink ** 4 : t.state === 'leaving' ? Math.max(0, 1 - t.t / LEAVE) * (0.6 + 0.4 * blink) : t.state === 'done' ? 0 : 0.7 + 0.3 * blink
        bright[i] = level
      })
      geo.attributes.position.needsUpdate = true
      geo.attributes.aBright.needsUpdate = true

      if (hud.phase !== 'play') return
      r.t += dt
      r.hush = Math.max(0, r.hush - dt)
      r.still = r.hush > 0 ? 0 : r.still + dt
      const turned = input.held?.left || input.held?.right
      if (turned) {
        if (r.beside?.shown && !r.beside.gone) {
          r.beside.gone = true
          r.message = 'You turn to look. There’s no one there.'
        } else {
          if (r.hush <= 0) sound.play('leaf', { volume: 0.25, rate: 0.8 })
          if (!telling && r.hush <= 0) r.message = 'You turned your head. Everything went still.'
          for (const a of r.animals) if (!a.hiding) Object.assign(a, { hiding: true, t: 0 })
          if (telling && t.state !== 'leaving' && t.state !== 'done') scatter(r)
        }
        r.hush = telling ? 1 : 3 // (the animals take longer to come back than the fireflies)
        r.still = 0
      }

      if (!telling) {
        // waiting: the woods go about their business; still enough, and the fireflies rise
        if (r.hush <= 0 && (r.next -= dt) <= 0) {
          spawn()
          r.next = Math.max(1.6, 4.5 - r.still / 8) * (0.7 + rng() * 0.6)
        }
        const b = r.beside
        if (b && !b.gone) {
          if (!b.shown && r.t > b.at) {
            b.shown = true
            r.message = 'Someone sits down on the bench beside you.'
            sound.play('leaf', { volume: 0.15, rate: 0.6 })
          }
          if (b.shown && (b.t += dt) > 7) b.gone = true
        }
        if (r.still >= STILL_FOR) {
          // the woods go quiet, and the lights come up out of the grass
          for (const a of r.animals) if (!a.hiding) Object.assign(a, { hiding: true, t: 0 })
          if (r.beside && !r.beside.gone) r.beside.gone = true
          Object.assign(t, { state: 'rising', t: 0, scene: 0 })
          aim(r, 0)
          r.message = ''
        }
      } else tellTale(dt)

      for (const a of r.animals) {
        a.t += dt
        if (!a.hiding && a.t > a.stay) Object.assign(a, { hiding: true, t: 0 })
      }
      r.animals = r.animals.filter((a) => !(a.hiding && a.t > 0.5))
      // pictures only: while a tale's told, nothing to read but the light
      hud.lines = telling && !t.scattered ? [] : [r.message || (telling ? '' : 'Sit still, and wait.')]
      hud.meter = telling ? null : Math.min(1, r.still / STILL_FOR)
    },

    get debug() {
      return run
    },

    dispose() {
      this.stop()
      scene?.remove(points)
      geo.dispose()
      mat.dispose()
    },
  }
}
