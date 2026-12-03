/**
 * Simulated spirits for the prototype (stand-ins for real shades, so the woods aren't empty).
 * They travel between clearings on the paths (the same simulation as the 2D prototype's distant
 * lights), gather around a clearing's fire while they're there, and say something now and then,
 * sometimes in answer to you.
 */
import { createWispSim } from './map/wisps.js'
import { makeRng } from './map/rng.js'
import { PALETTE } from './palette.js'

const ADJECTIVES = ['Pale', 'Ash', 'Dim', 'Hollow', 'Quiet', 'Mossy', 'Silver', 'Dusky', 'Faint', 'Misty', 'Umber', 'Gloam', 'Still', 'Wan', 'Hushed', 'Lichen', 'Cinder', 'Frost', 'Slate', 'Willow']
const NOUNS = ['Moth', 'Wren', 'Owl', 'Fox', 'Hare', 'Newt', 'Heron', 'Vole', 'Lantern', 'Ember', 'Acorn', 'Thistle', 'Raven', 'Reed', 'Brook', 'Root', 'Wisp', 'Candle', 'Finch', 'Sedge']

const LINES = [
  'the stream is loud tonight',
  'has anyone found the old well?',
  'i followed a light here',
  'first time wandering. it is so quiet',
  'the fire is warm',
  'i keep hearing an owl',
  'the stones were humming earlier',
  'which way to the bridge?',
  'i like it here',
  'the paths moved since yesterday',
  'did you see the mushrooms glowing?',
  'just resting a while',
  'the moon is low',
  '...',
]

const REPLIES = [
  'hello, wanderer',
  'welcome to the fire',
  'mm',
  'same here',
  'stay a while',
  'good to see another light',
  'the woods are kind tonight',
  'where did you come from?',
  '...',
]

const SAY_MS = 7000 // how long words hang above a spirit

export function createSpirits(net, seed, count = 14) {
  // Spirits sit by a fire a good while (as people chatting would) before wandering on.
  const sim = createWispSim(net, seed, count, undefined, { linger: [45, 160] })
  const rng = makeRng(`${seed}/spirits`)
  // A few are already gathered at the first fire, so you arrive to company.
  const first = [...net.clearings.values()][0]
  sim.npcs.slice(0, 3).forEach((npc) => {
    npc.at = first.id
    npc.x = first.x
    npc.z = first.z
    npc.wait = rng.range(60, 150)
  })
  const spirits = sim.npcs.map((npc) => ({
    npc,
    name: `${rng.pick(ADJECTIVES)} ${rng.pick(NOUNS)}`,
    color: rng.pick(PALETTE.spirit),
    angle: rng.range(0, Math.PI * 2),
    radius: rng.range(3, 5.5),
    drift: rng.range(-0.06, 0.06),
    phase: rng.range(0, 10),
    nextLine: rng.range(6, 25),
    clearing: null,
    fade: 0, // 0 gone … 1 fully present (they fade in and out at the glade)
    said: null, // {text, at}
  }))
  const pending = []
  let time = 0

  function say(spirit, text, onSay) {
    spirit.said = { text, at: time }
    onSay?.({ name: spirit.name, color: spirit.color, text, spirit })
  }

  return {
    sim,
    spirits,

    /** listening: id of the clearing you're in (spirits there talk), or null. */
    update(dt, listening, onSay) {
      time += dt
      sim.update(dt)
      for (const s of spirits) {
        s.clearing = s.npc.steps ? null : s.npc.at
        if (s.clearing) s.lastClearing = s.clearing // (npc.at switches to the destination on departure)
        s.fade = Math.max(0, Math.min(1, s.fade + (s.clearing ? dt : -dt) * 1.2))
        s.angle += s.drift * dt
        if (s.said && time - s.said.at > SAY_MS / 1000) s.said = null
        if (s.clearing && s.clearing === listening && (s.nextLine -= dt) <= 0) {
          s.nextLine = rng.range(20, 55)
          say(s, rng.pick(LINES), onSay)
        }
      }
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        if (time < pending[i].at) continue
        const { spirit, text } = pending.splice(i, 1)[0]
        if (spirit.clearing === listening) say(spirit, text, onSay)
      }
    },

    /** You said something in a clearing; someone there may answer. */
    hear(clearingId) {
      const present = spirits.filter((s) => s.clearing === clearingId)
      if (!present.length || !rng.chance(0.75)) return
      pending.push({ spirit: rng.pick(present), text: rng.pick(REPLIES), at: time + rng.range(2, 5) })
    },

    /**
     * Where a spirit hovers around its clearing's gathering point (the fire, pool or lantern),
     * or null while it's travelling. gather: clearing id -> {x, z}. y is height above the ground.
     */
    placeOf(s, gather) {
      const id = s.clearing || (s.fade > 0 ? s.lastClearing : null)
      const c = id ? gather.get(id) : null
      if (!c) return null
      return {
        x: c.x + Math.cos(s.angle) * s.radius,
        z: c.z + Math.sin(s.angle) * s.radius,
        y: 1.25 + Math.sin(time * 1.4 + s.phase) * 0.12,
      }
    },

    occupancy(clearingId) {
      return spirits.reduce((n, s) => n + (s.clearing === clearingId ? 1 : 0), 0)
    },
  }
}
