/**
 * Skipping Stones, played out in the woods themselves: on a sandy or shingle beach facing the lake,
 * or at the edge of Dimwater Reach's pool. Three taps make a throw (power, tilt, spin); then the
 * stone skips across the real water, leaving rings, over floating leaves (bonus) and, some nights,
 * through a ring of lantern-light (double). Every throw counts toward your best and tonight's best
 * on this beach.
 *
 * The haunting: on still nights, now and then, a stone comes skipping back out of the dark from the
 * other side of the lake. Only you see it.
 */
import * as THREE from 'three'
import { reactive } from 'vue'
import { makeRng } from '../map/rng.js'
import { LAKE_LEVEL } from '../shore.js'
import { createThrow, tiltQuality } from './skip-physics.js'

export const SKIPPING = {
  id: 'skipping',
  title: 'Skipping Stones',
  help: 'Space (or tap) to set the power · again to set the tilt (flat-ish is best) · then tap, tap, tap for spin · Esc or walk away to stop',
  fieldNote: 'Stones skip best tilted about 20° to the water.',
  sounds: ['throw', 'skip', 'splash', 'lapping'],
  /** The keepsake: the stone that made your best skip, and how many. */
  drawKeepsake(g, { skips = 0, flatness = 0.7, seed = 1 }, w, h) {
    let x = seed
    const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647)
    const rx = w * 0.32
    const ry = h * (0.12 + (1 - flatness) * 0.12)
    g.fillStyle = '#2b1a10'
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const k = 1 + (rand() - 0.5) * 0.08
      g.fillRect(Math.round(w / 2 + Math.cos(a) * rx * k), Math.round(h * 0.45 + Math.sin(a) * ry * k), 1, 1)
    }
    g.font = 'italic 10px Georgia, serif'
    g.textAlign = 'center'
    g.fillText(`${skips} skip${skips === 1 ? '' : 's'}`, w / 2, h * 0.9)
  },
}

/**
 * deps: {scene, terrain, layout, woods, sound, light() -> {day}, finish(result), place}
 */
export function createSkipping(deps) {
  const { scene, terrain, layout, woods, sound } = deps
  const shore = layout.shore
  const group = new THREE.Group()
  scene.add(group)
  const ringGeo = new THREE.RingGeometry(0.85, 1, 28).rotateX(-Math.PI / 2)
  const leafGeo = new THREE.PlaneGeometry(0.55, 0.38).rotateX(-Math.PI / 2)
  const lanternGeo = new THREE.RingGeometry(1.35, 1.65, 32).rotateX(-Math.PI / 2)
  const disposables = [ringGeo, leafGeo, lanternGeo]
  const ripples = [] // {mesh, t, life}
  const dimwater = woods.clearings.find((c) => c.id === 'clearing_9')
  const pond = dimwater && layout.ponds.find((p) => Math.hypot(p.x - dimwater.x, p.z - dimwater.z) < dimwater.r)

  const hud = reactive({ phase: 'off', power: 0, tilt: 0, taps: 0, skips: 0, score: 0, bonus: '', message: '', best: null, tonight: null })
  let spot = null
  let flight = null
  let stone = null
  let targets = []
  let ring = null
  let multiplier = 1
  let leavesHit = 0
  let clock = 0
  let phaseT = 0
  let throwN = 0
  let ghost = null
  let flatness = 0.7

  const center = woods.size / 2
  const waterAt = (x, z) => {
    if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r) return terrain.pondLevel(pond)
    if (spot?.kind === 'pond') return null // a pool is small: past its edge is land
    return terrain.height(x, z) < LAKE_LEVEL - 0.02 ? LAKE_LEVEL : null
  }

  function ripple(x, z, { size = 1, life = 2.2, color = 0xc8d0f0, level = null } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })
    const mesh = new THREE.Mesh(ringGeo, mat)
    mesh.position.set(x, (level ?? waterAt(x, z) ?? LAKE_LEVEL) + 0.04, z)
    mesh.scale.setScalar(0.2)
    group.add(mesh)
    ripples.push({ mesh, t: 0, life, size })
  }

  function placeTargets() {
    targets.forEach((t) => group.remove(t.mesh))
    targets = []
    if (ring) group.remove(ring.mesh)
    ring = null
    const rng = makeRng(`${woods.seed}/skip/${spot.place}/${throwN}`)
    const span = spot.kind === 'pond' ? [2, pond.r * 1.6] : [6, 26]
    for (let i = 0; i < 3; i += 1) {
      const d = rng.range(...span)
      const side = rng.range(-1, 1) * (spot.kind === 'pond' ? 1 : 3)
      const x = spot.x + Math.cos(spot.heading) * d - Math.sin(spot.heading) * side
      const z = spot.z + Math.sin(spot.heading) * d + Math.cos(spot.heading) * side
      const level = waterAt(x, z)
      if (level === null) continue
      const mat = new THREE.MeshBasicMaterial({ color: rng.pick([0x93492c, 0xc9ab45, 0xa64038]), transparent: true, opacity: 0.95 })
      const mesh = new THREE.Mesh(leafGeo, mat)
      mesh.position.set(x, level + 0.03, z)
      mesh.rotation.y = rng.range(0, Math.PI)
      group.add(mesh)
      targets.push({ mesh, x, z, level, phase: rng.range(0, 6) })
    }
    // some nights, a ring of lantern-light drifts on the water
    if (deps.light().day < 0.3 && rng.chance(0.5) && spot.kind === 'lake') {
      const d = rng.range(10, 20)
      const x = spot.x + Math.cos(spot.heading) * d
      const z = spot.z + Math.sin(spot.heading) * d
      if (waterAt(x, z) !== null) {
        const mesh = new THREE.Mesh(lanternGeo, new THREE.MeshBasicMaterial({ color: 0xffd99a, transparent: true, opacity: 0.75, depthWrite: false }))
        mesh.position.set(x, LAKE_LEVEL + 0.05, z)
        group.add(mesh)
        ring = { mesh, x, z, used: false }
      }
    }
  }

  function beginAim() {
    hud.phase = 'power'
    hud.message = ''
    hud.bonus = ''
    hud.skips = 0
    hud.score = 0
    hud.taps = 0
    phaseT = 0
    multiplier = 1
    leavesHit = 0
    flatness = 0.45 + Math.random() * 0.55
    placeTargets()
  }

  function release() {
    hud.phase = 'flight'
    const spin = Math.min(1, hud.taps / 7)
    const y = terrain.height(spot.x, spot.z) + 1.15
    flight = createThrow({
      x: spot.x + Math.cos(spot.heading) * 0.6,
      y,
      z: spot.z + Math.sin(spot.heading) * 0.6,
      heading: spot.heading,
      power: hud.power,
      tilt: hud.tilt,
      spin,
      flatness,
      water: waterAt,
      ground: terrain.height,
    })
    stone = flight.state
    sound.play('throw', { volume: 0.5 })
  }

  function settle(end) {
    hud.phase = 'result'
    phaseT = 0
    const score = (hud.skips + leavesHit * 2) * multiplier
    hud.score = score
    hud.message =
      end === 'landed' ? 'It clattered onto the stones.' : hud.skips === 0 ? 'Plop.' : hud.skips >= 10 ? 'Look at it go.' : hud.skips >= 6 ? 'A good one.' : ''
    stone = null
    throwN += 1
    deps.finish({ score, keepsake: { skips: hud.skips, flatness, seed: (throwN * 48271) % 2147483647 || 1 } }).then((r) => {
      if (r) Object.assign(hud, r)
    })
    // the haunting: from out in the dark, something skips back
    if (deps.light().day < 0.3 && spot.kind === 'lake' && Math.random() < 1 / 8) {
      ghost = { n: 0, t: -2.2 }
    }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    /** Can you skip a stone from here, facing this way? -> {place, kind, x, z, heading} or null. */
    spotAt(x, z, yaw) {
      const hx = Math.cos(yaw)
      const hz = Math.sin(yaw)
      if (pond) {
        const d = Math.hypot(x - pond.x, z - pond.z)
        if (d > pond.r && d < pond.r + 5 && ((pond.x - x) * hx + (pond.z - z) * hz) / d > 0.5) {
          return { place: 'dimwater', kind: 'pond', x, z, heading: yaw }
        }
      }
      const s = shore.at(x, z)
      if (s.kind === 'boulders' || s.od < s.water - 9 || s.od > s.water) return null
      const ox = x - center
      const oz = z - center
      const len = Math.hypot(ox, oz) || 1
      if ((ox * hx + oz * hz) / len < 0.35) return null // you have to face the water
      const sector = Math.floor(((s.theta + Math.PI) / (Math.PI * 2)) * 16) % 16
      return { place: `beach-${sector}`, kind: 'lake', x, z, heading: yaw }
    },

    start(at) {
      spot = at
      throwN = 0
      sound.wake()
      if (at.kind === 'lake') sound.loop('lapping', { volume: 0.4 })
      beginAim()
    },

    stop() {
      hud.phase = 'off'
      flight = null
      stone = null
      ghost = null
      targets.forEach((t) => group.remove(t.mesh))
      targets = []
      if (ring) group.remove(ring.mesh)
      ring = null
      sound.stopLoop('lapping')
    },

    /** input: {pressed} (a tap or Space, this frame). */
    update(dt, input) {
      clock += dt
      phaseT += dt
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i]
        r.t += dt
        const k = r.t / r.life
        r.mesh.scale.setScalar(0.3 + k * 3.4 * r.size)
        r.mesh.material.opacity = 0.8 * (1 - k)
        if (k >= 1) {
          group.remove(r.mesh)
          r.mesh.material.dispose()
          ripples.splice(i, 1)
        }
      }
      targets.forEach((t) => (t.mesh.position.y = t.level + 0.03 + Math.sin(clock * 1.7 + t.phase) * 0.02))
      if (ring) ring.mesh.material.opacity = ring.used ? Math.max(0, ring.mesh.material.opacity - dt) : 0.55 + 0.2 * Math.sin(clock * 3)

      if (ghost) {
        ghost.t += dt
        if (ghost.t > 0 && ghost.n < 5 && ghost.t > ghost.n * 0.45) {
          const d = 40 - ghost.n * 8
          const x = spot.x + Math.cos(spot.heading) * d
          const z = spot.z + Math.sin(spot.heading) * d
          if (waterAt(x, z) !== null) {
            ripple(x, z, { color: 0x9fb4ff })
            sound.play('skip', { volume: 0.22 - ghost.n * 0.03, rate: 0.8 })
          }
          ghost.n += 1
        }
        if (ghost.n >= 5) ghost = null
      }

      if (hud.phase === 'power') {
        hud.power = 0.5 - 0.5 * Math.cos((phaseT * Math.PI * 2) / 1.6)
        if (input.pressed) {
          hud.phase = 'tilt'
          phaseT = 0
        }
      } else if (hud.phase === 'tilt') {
        hud.tilt = 30 + 30 * Math.sin((phaseT * Math.PI * 2) / 1.8 - Math.PI / 2) // rocks 0..60°
        if (input.pressed) {
          hud.phase = 'spin'
          phaseT = 0
          hud.taps = 0
        }
      } else if (hud.phase === 'spin') {
        if (input.pressed) hud.taps += 1
        if (phaseT > 1.4) release()
      } else if (hud.phase === 'flight' && flight) {
        for (const e of flight.step(dt)) {
          if (e.e === 'skip') {
            hud.skips = e.n
            ripple(e.x, e.z)
            sound.play('skip', { volume: 0.5, rate: 0.9 + Math.min(0.5, e.n * 0.04) })
            for (const t of targets) {
              if (!t.hit && Math.hypot(t.x - e.x, t.z - e.z) < 1.3) {
                t.hit = true
                leavesHit += 1
                hud.bonus = `+${leavesHit * 2} for the leaves`
                group.remove(t.mesh)
                sound.chime(523, { volume: 0.06 })
              }
            }
            if (ring && !ring.used && Math.hypot(ring.x - e.x, ring.z - e.z) < 1.7) {
              ring.used = true
              multiplier = 2
              hud.bonus = `${hud.bonus ? `${hud.bonus} · ` : ''}through the lantern ring: ×2`
              ;[659, 784].forEach((f, i) => sound.chime(f, { volume: 0.06, delay: i * 0.1 }))
            }
          } else if (e.e === 'sink') {
            ripple(e.x, e.z, { size: 0.6, life: 1.2 })
            sound.play('splash', { volume: 0.55 })
            settle('sank')
          } else if (e.e === 'land') {
            settle('landed')
          }
        }
      } else if (hud.phase === 'result') {
        if (phaseT > 1.2 && input.pressed) beginAim()
      }
    },

    /** Draw the stone in flight (a tiny billboard). */
    draw(dyn) {
      if (stone) dyn.add('boulder_0', stone.x, stone.y - 0.08, stone.z, 0.2)
    },

    get quality() {
      return tiltQuality(hud.tilt)
    },

    dispose() {
      this.stop()
      ripples.forEach((r) => r.mesh.material.dispose())
      scene.remove(group)
      disposables.forEach((d) => d.dispose())
    },
  }
}
