/**
 * Through the Gate, played out in the woods. Look through the arch from its back and the Far Bluff
 * is there in the opening; walk through and you're on it (alone: no one else is). Walk back through
 * its gate and you're in the woods again; step off the edge and you fall, past the sandstone, into
 * mist, and you're standing in front of the gate. Each visit there's one thing to find, of the
 * season over there; it changes as it crosses. And now and then, looking back through the gate from
 * the bluff, a shade stands where you stood, looking in.
 *
 * The woods (TwilightWoods.vue) asks this, each frame: are you over there (active, walk), where your
 * eyes are (groundAt, view), and to draw (render).
 */
import * as THREE from 'three'
import {
  ARCH,
  BLUFF_GATE,
  bluffFor,
  createBluffWalk,
  crossed,
  findFor,
  findScore,
  findSpot,
  FINDS,
  gateFacing,
  gateLocal,
  momentWords,
  otherMoment,
  seasonOf,
  toBluff,
  toWoods,
} from './beyond.js'
import { archCanvas } from './beyondArt.js'
import { createArch, createBluffWorld, createPortal, gateMatrix } from './beyondView.js'
import { EYE_HEIGHT } from './controller.js'
import { createUniforms } from './shading.js'
import { lightingFor, skyAt } from './sky/astro.js'

const NEAR = 70 // within this of the gate, it's worth looking through
const BUILD = 90 // and within this, have the bluff ready
const FALL = 2.7 // seconds from the edge to standing in front of the gate

/**
 * world: the built woods; uniforms: the woods'; res: the low-res size (a Vector2, kept current);
 * hooks: {banner(title, subtitle, ms, minor), veil(opacity), sound, finish({score, keepsake}), kindsEver(),
 * found()}.
 */
export function createGateway({ world, uniforms, res, hooks, rng = Math.random }) {
  const site = world.layout.sites.find((s) => s.kind === 'arch')
  if (!site) return null
  const seed = world.woods.seed
  const H = world.terrain.height
  const gate = { x: site.x, z: site.z, yaw: site.yaw ?? gateFacing(seed, site.id) }
  const gateY = H(gate.x, gate.z)
  const portal = createPortal()
  const woodsArch = createArch({ canvas: archCanvas(seed), uniforms, portalTexture: portal.target.texture, res, gate, y: gateY })
  world.view.scene.add(woodsArch.group)

  // woods → bluff, and back, as transforms of the whole world
  const toThere = new THREE.Matrix4().multiplyMatrices(gateMatrix(BLUFF_GATE, 0), gateMatrix(gate, gateY).invert())
  const toHere = toThere.clone().invert()
  const woodsGatePoint = new THREE.Vector3(gate.x, gateY, gate.z)
  const woodsBack = new THREE.Vector3(-Math.cos(gate.yaw), 0, -Math.sin(gate.yaw)) // keep the woods behind its gate
  const bluffGatePoint = new THREE.Vector3(0, 0, 0)
  const bluffFront = new THREE.Vector3(0, 0, -1) // keep the bluff out in front of its gate

  const bluffUniforms = createUniforms()
  let bluff = null // the lay of it (today's)
  let view = null // its scene, in its season
  let season = null
  let other = null // {date, sky, light}
  let otherAt = -Infinity

  const state = {
    active: false,
    walk: null,
    find: null, // this visit's: {kind, x, z, carried}
    ghost: null, // the shade where you stood: {x, z, seen, gone}
    fall: null, // {t, x, y, z, vx, vz, vy, yaw, pitch, carried}
    view: null, // {from, at}: the camera, while you fall
    jumped: false, // you've just crossed over (the eye shouldn't ease from where you were)
    veil: 0,
  }

  let forced = null
  function ensureBluff(when) {
    const s = forced || seasonOf(otherMoment(new Date(when)))
    if (view && s === season) return
    bluff ||= bluffFor(seed)
    view?.dispose()
    season = s
    view = createBluffWorld({ bluff, season, uniforms: bluffUniforms, portalTexture: portal.target.texture, res })
  }

  function otherSky(when, place) {
    if (other && Math.abs(when - otherAt) < 5000) return other
    otherAt = when
    const date = otherMoment(new Date(when))
    const sky = skyAt(date, place)
    other = { date, sky, light: lightingFor(sky) }
    return other
  }

  /** You've stepped through from the woods. */
  function enter(woodsState, when, place) {
    ensureBluff(when)
    otherSky(when, place)
    const at = toBluff(gate, woodsState.x, woodsState.z, woodsState.yaw)
    state.walk = createBluffWalk(bluff, { ...at, pitch: woodsState.pitch })
    state.active = true
    state.jumped = true
    // this visit's find, and (sometimes) the shade that will stand where you stood
    const night = (other?.light.day ?? 1) < 0.25
    const kind = findFor(season, night, rng)
    state.find = { kind, ...findSpot(bluff, kind, rng), carried: false }
    const back = gateLocal(gate, woodsState.x, woodsState.z)
    state.ghost = rng() < 0.3 ? { x: gate.x - Math.cos(gate.yaw) * 1.8 + -Math.sin(gate.yaw) * back.across, z: gate.z - Math.sin(gate.yaw) * 1.8 + Math.cos(gate.yaw) * back.across, seen: 0, away: 0, gone: false } : null
    hooks.found()
    hooks.sound.chime?.(330, { volume: 0.04, duration: 1.6 })
    const words = momentWords(other.date, other.sky.sun.alt)
    hooks.banner('The Far Bluff', `${words}, half a year and half a day away`, 5200)
  }

  /** Back in the woods: walked through, or fallen. */
  function leave(how, woodsState) {
    const carried = state.find?.carried ? state.find.kind : null
    state.active = false
    state.jumped = true
    state.ghost = null
    state.find = null
    if (how === 'walk') {
      const at = toWoods(gate, state.walk.state.x, state.walk.state.z, state.walk.state.yaw)
      Object.assign(woodsState, at, { pitch: state.walk.state.pitch })
    } else {
      // in front of the gate, facing it, as if you'd never left
      Object.assign(woodsState, { x: gate.x + Math.cos(gate.yaw) * 2.8, z: gate.z + Math.sin(gate.yaw) * 2.8, yaw: gate.yaw + Math.PI, pitch: 0 })
    }
    if (carried) {
      const f = FINDS[carried]
      const kinds = [...new Set([...hooks.kindsEver(), carried])]
      hooks.finish({ score: findScore(kinds.length, carried), keepsake: { kinds } })
      hooks.banner(f.name, f.changed, 6400)
    } else if (how === 'fall') hooks.banner('The Gate to Nowhere', 'you are standing in front of it, as if you’d never left', 4800, true)
  }

  return {
    gate,
    get active() {
      return state.active
    },
    get walk() {
      return state.walk
    },
    /** The camera, while you fall (or null). */
    get view() {
      return state.view
    },
    get veil() {
      return state.veil
    },
    /** Just crossed over? (asked once a frame) */
    takeJump() {
      const j = state.jumped
      state.jumped = false
      return j
    },
    groundAt(x, z) {
      return bluff ? bluff.heightAt(x, z) : 0
    },
    /** Where your eyes would be in the woods, while you're over there (for the woods' sky). */
    woodsEye(camera) {
      return camera.position.clone().applyMatrix4(toHere)
    },

    /**
     * After you've moved: did you step through, off the edge? woodsState: the woods controller's
     * state; before: where you were in the woods (or on the bluff) a moment ago.
     */
    afterMove(dt, woodsState, before, { when, place }) {
      if (state.fall) {
        const f = state.fall
        f.t += dt
        f.vy -= 24 * dt
        f.x += f.vx * dt
        f.z += f.vz * dt
        f.y += f.vy * dt
        // you turn as you go over, back toward the cliff: the sandstone streams up past you, the rim
        // draws away against the sky
        const k = Math.min(1, f.t / 1.3)
        const ease = k * k * (3 - 2 * k)
        f.yaw = f.yaw0 + Math.PI * 0.9 * ease
        f.pitch = f.pitch0 + (0.42 - f.pitch0) * ease
        state.view = { from: [f.x, f.y, f.z], at: [f.x + Math.cos(f.yaw) * Math.cos(f.pitch) * 4, f.y + Math.sin(f.pitch) * 4, f.z + Math.sin(f.yaw) * Math.cos(f.pitch) * 4] }
        state.veil = Math.min(1, Math.max(0, (f.t - 1.1) / 1.1))
        if (f.t >= FALL) {
          state.fall = null
          state.view = null
          if (f.carried) state.find = { kind: f.carried, carried: true }
          leave('fall', woodsState)
          state.veil = 1
        }
        return
      }
      if (!state.active) {
        state.veil = Math.max(0, state.veil - dt * 0.9)
        if (Math.hypot(woodsState.x - gate.x, woodsState.z - gate.z) < BUILD) ensureBluff(when)
        if (crossed(gate, before, woodsState, 1)) enter(woodsState, when, place)
        return
      }
      state.veil = Math.max(0, state.veil - dt * 0.9)
      const st = state.walk.state
      if (st.event === 'gate') return leave('walk', woodsState)
      if (st.event === 'fall') {
        const out = Math.atan2(st.z - before.z, st.x - before.x)
        state.fall = { t: 0, x: st.x, y: bluff.heightAt(st.x, st.z) + EYE_HEIGHT, z: st.z, vx: Math.cos(out) * 3, vz: Math.sin(out) * 3, vy: 1, yaw: st.yaw, yaw0: out, pitch: st.pitch, pitch0: st.pitch, carried: state.find?.carried ? state.find.kind : null }
        hooks.sound.play?.('leaf', { volume: 0.3, rate: 0.5 })
        return
      }
      // the find: walk up to it and it's yours
      const f = state.find
      if (f && !f.carried && Math.hypot(st.x - f.x, st.z - f.z) < 1.3) {
        f.carried = true
        hooks.sound.chime?.(523, { volume: 0.05, duration: 1 })
        hooks.banner(FINDS[f.kind].name, FINDS[f.kind].line, 4200, true)
      }
    },

    /** The woods' moving sprites: the shade where you stood, while you're over there. */
    drawWoods(dyn, time) {
      const g = state.ghost
      if (!state.active || !g || g.gone) return
      dyn.add('spirit', g.x, H(g.x, g.z) + 0.9 + Math.sin(time * 1.4) * 0.05, g.z, 0.75, { tint: [0.82, 0.86, 0.92], opacity: 0.85 })
    },

    /**
     * Draw this frame: the other world in the gate's opening (if you can see it), then the world
     * you're in, into target. Returns the scene drawn. place: where the sky is (the woods' sky's
     * place); light: the woods' lighting; time; dt.
     */
    render(renderer, camera, target, { when, place, sky, light, fog, time, dt }) {
      const o = otherSky(when, place)
      if (view) {
        const b = bluffUniforms
        b.uAmbient.value.setRGB(...o.light.ambient)
        b.uFog.value.setRGB(...o.light.fog)
        b.uFar.value = o.light.far * 3.2 + 60
        b.uMoonDir.value.set(...o.light.keyLight)
        b.uKeyStrength.value = o.light.keyStrength
        b.uTime.value = time
        const night = 1 - o.light.day * 0.8
        b.uLights.value[0].set(camera.position.x, camera.position.y - 0.3, camera.position.z, 8)
        b.uLightColors.value[0].setRGB(0.18 * night, 0.22 * night, 0.3 * night)
      }
      camera.updateMatrixWorld()
      if (state.active || state.fall) {
        view.update(o.sky, o.light, camera, time, o.light.fog)
        // the find, glinting now and then to catch your eye
        const dyn = view.dynamic
        dyn.reset()
        const f = state.find
        if (f && !f.carried) {
          const y = bluff.heightAt(f.x, f.z)
          dyn.add(`find_${f.kind}`, f.x, y + 0.02, f.z, 0.5)
          const blink = Math.max(0, Math.sin(time * 2.3 + f.x)) ** 6
          if (blink > 0.05) dyn.add('glint', f.x, y + 0.45, f.z, 0.22, { opacity: blink })
        }
        dyn.commit()
        // looking back at the gate from out in front of it: the woods, through it
        const along = gateLocal(BLUFF_GATE, camera.position.x, camera.position.z).along
        let looking = false
        if (!state.fall && along > -0.05 && Math.hypot(camera.position.x, camera.position.z) < NEAR && portal.sees(camera, 0, 0, 0)) {
          world.view.sky.update(sky, light, camera.position.clone().applyMatrix4(toHere), time, fog)
          portal.render(renderer, world.view.scene, camera, toHere, woodsGatePoint, woodsBack, uniforms)
          view.arch.show(along - 0.15)
          looking = true
        } else view.arch.hide()
        const g = state.ghost
        if (g && !g.gone) {
          // seen, and then looked away from: gone
          if (looking) g.seen += dt
          else if (g.seen > 0.3) g.away += dt
          if (g.away > 0.4) g.gone = true
        }
        renderer.setRenderTarget(target)
        renderer.render(view.scene, camera)
        return view.scene
      }
      // in the woods: from behind the gate, the bluff, through it
      const local = gateLocal(gate, camera.position.x, camera.position.z)
      if (view && local.along < 0.05 && Math.hypot(local.along, local.across) < NEAR && portal.sees(camera, gate.x, gateY, gate.z)) {
        const there = camera.position.clone().applyMatrix4(toThere)
        view.update(o.sky, o.light, { position: there }, time, o.light.fog)
        portal.render(renderer, view.scene, camera, toThere, bluffGatePoint, bluffFront, bluffUniforms)
        woodsArch.show(local.along + 0.15)
      } else woodsArch.hide()
      renderer.setRenderTarget(target)
      renderer.render(world.view.scene, camera)
      return world.view.scene
    },

    /** See the bluff in a season (spring, summer, autumn, winter), whatever the date: for checking it. */
    showSeason(s) {
      forced = s
      ensureBluff(0)
    },
    resize(w, h) {
      portal.resize(w, h)
    },
    dispose() {
      woodsArch.group.removeFromParent()
      woodsArch.dispose()
      view?.dispose()
      portal.dispose()
    },
    /** For the browser checks: the state, and where things are. */
    get debug() {
      return { state, gate, bluff, season, other, arch: woodsArch, ARCH }
    },
  }
}
