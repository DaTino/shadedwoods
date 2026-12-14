/**
 * Stillness (A Quiet Bench, at dusk). Played in the woods themselves: sit on the bench and the view
 * stays where it is. Keep still; the longer you do, the more comes out of the woods in front of you:
 * a hare, a deer at the edge of the trees, a fox, an owl on a branch. Press Space (or tap) as you
 * notice each. Press at nothing, or turn your head, and everything goes back into hiding for a while.
 *
 * The haunting: someone sits down on the bench beside you. When you turn to look, there's no one.
 *
 * deps: {terrain, woods, sound, finish(result) -> Promise<{newBest, newToday, tonight}>, rng}
 */
import { reactive } from 'vue'
import { note } from './kit.js'

const SIT = 75 // seconds, until the dusk has gone
const EYE = 1.15
export const ANIMALS = {
  hare: { sprite: 'hare', w: 0.55, points: 10, stillness: 0, stay: [3, 5], weight: 4 },
  deer: { sprite: 'deer', w: 1.9, points: 15, stillness: 4, stay: [4, 7], weight: 3 },
  fox: { sprite: 'fox', w: 1.1, points: 25, stillness: 10, stay: [2.5, 4], weight: 2 },
  owl: { sprite: 'owl_perched', w: 0.6, points: 40, stillness: 18, stay: [4, 6], weight: 1, perch: 2.6 },
}

export const STILLNESS = {
  id: 'stillness',
  title: 'Stillness',
  fieldNote: 'Sit still in the woods for twenty minutes and the animals start going about their business again.',
  help: 'Keep still · Space (or tap) when you notice something · don’t turn your head (← →) · Esc to get up',
  sounds: ['night', 'leaf'],

  /** The keepsake: everything you saw, as a list. */
  drawKeepsake(g, { seen = {} }) {
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    Object.entries(seen)
      .filter(([, n]) => n)
      .slice(0, 4)
      .forEach(([kind, n], i) => g.fillText(`${n} ${kind}${n === 1 ? '' : kind === 'deer' ? '' : 's'}`, 4, 10 + i * 10))
  },
}

export function createStillness({ terrain, woods, sound, finish, rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, end: null })
  let run = null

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

  function spawn() {
    const r = run
    const options = Object.entries(ANIMALS).filter(([, a]) => r.still >= a.stillness)
    const total = options.reduce((t, [, a]) => t + a.weight, 0)
    let u = rng() * total
    const [kind, a] = options.find(([, o]) => (u -= o.weight) <= 0) ?? options[0]
    const bearing = r.yaw + (rng() - 0.5) * 0.8
    const dist = (a.perch ? 7 : 9) + rng() * 10
    const x = r.at.x + Math.cos(bearing) * dist
    const z = r.at.z + Math.sin(bearing) * dist
    r.animals.push({ kind, x, z, y: terrain.height(x, z) + (a.perch ?? 0), t: 0, stay: a.stay[0] + rng() * (a.stay[1] - a.stay[0]), seen: false, hiding: false, flip: rng() < 0.5 })
  }

  async function end() {
    const r = run
    hud.phase = 'over'
    const score = r.score
    const total = Object.values(r.seen).reduce((a, b) => a + b, 0)
    const message = total ? `The dusk is gone. You saw ${total} creature${total === 1 ? '' : 's'}.` : 'The dusk is gone. Nothing came out tonight.'
    const result = await finish({ score, keepsake: { seen: { ...r.seen } } })
    hud.end = { score, message, ...(result || {}) }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    start(spot) {
      const site = spot.site
      run = {
        at: { x: site.x, z: site.z },
        yaw: facing(site),
        t: 0,
        still: 0,
        hush: 0,
        next: 2.5,
        animals: [],
        seen: { hare: 0, deer: 0, fox: 0, owl: 0 },
        score: 0,
        beside: rng() < 0.55 ? { at: 18 + rng() * 30, shown: false, gone: false, t: 0 } : null,
        message: 'Sit still, and watch.',
      }
      Object.assign(hud, { phase: 'play', end: null })
      sound.loop('night', { volume: 0.3 })
    },

    stop() {
      run = null
      hud.phase = 'off'
      sound.stopLoop('night')
    },

    /** Where the camera sits: on the bench, looking out. */
    get view() {
      if (!run) return null
      const y = terrain.height(run.at.x, run.at.z) + EYE
      return { from: [run.at.x, y, run.at.z], at: [run.at.x + Math.cos(run.yaw) * 10, y - 0.6, run.at.z + Math.sin(run.yaw) * 10] }
    },

    /** input: {pressed, taps, held: {left, right}} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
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
      if (hud.phase !== 'play') return
      r.t += dt
      r.hush = Math.max(0, r.hush - dt)
      r.still = r.hush > 0 ? 0 : r.still + dt
      const turned = input.held?.left || input.held?.right
      const disturb = (why) => {
        r.hush = 4
        r.still = 0
        r.message = why
        for (const a of r.animals) if (!a.hiding) Object.assign(a, { hiding: true, t: 0 })
        sound.play('leaf', { volume: 0.25, rate: 0.8 })
      }
      if (turned) {
        if (r.beside?.shown && !r.beside.gone) {
          r.beside.gone = true
          r.message = 'You turn to look. There’s no one there.'
        } else if (r.hush <= 0) disturb('You turned your head. Everything went still.')
        else r.hush = 4
      }
      if (input.pressed) {
        const out = r.animals.filter((a) => !a.hiding && !a.seen && a.t > 0.6 && a.t < a.stay)
        if (out.length) {
          for (const a of out) {
            a.seen = true
            r.seen[a.kind] += 1
            r.score += ANIMALS[a.kind].points
            sound.chime(note(Object.keys(ANIMALS).indexOf(a.kind) * 2 + 3), { volume: 0.04, duration: 0.6 })
          }
          r.message = out.length > 1 ? `${out.length} at once.` : `A ${out[0].kind}.`
        } else disturb('Nothing there. Everything went back into hiding.')
      }
      if (r.hush <= 0 && (r.next -= dt) <= 0) {
        spawn()
        r.next = Math.max(1.6, 4.5 - r.still / 12) * (0.7 + rng() * 0.6)
      }
      for (const a of r.animals) {
        a.t += dt
        if (!a.hiding && a.t > a.stay) Object.assign(a, { hiding: true, t: 0 })
      }
      r.animals = r.animals.filter((a) => !(a.hiding && a.t > 0.5))
      const b = r.beside
      if (b && !b.gone) {
        if (!b.shown && r.t > b.at) {
          b.shown = true
          r.message = 'Someone sits down on the bench beside you.'
          sound.play('leaf', { volume: 0.15, rate: 0.6 })
        }
        if (b.shown && (b.t += dt) > 7) b.gone = true
      }
      const total = Object.values(r.seen).reduce((x, y) => x + y, 0)
      hud.lines = [r.message, `${total} seen · ${r.still > 10 ? 'very still' : r.hush > 0 ? 'hiding' : 'still'}`]
      hud.meter = 1 - r.t / SIT
      if (r.t >= SIT) end()
    },

    get debug() {
      return run
    },

    dispose() {
      this.stop()
    },
  }
}
