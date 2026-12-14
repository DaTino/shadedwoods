/**
 * Who else is in the woods. The woods view draws whatever company it's given:
 *
 * - live: real shades, from the server. You see the shades in the clearing you're in, gathered round
 *   its fire, pool or lantern, and hear what they say. Other clearings show only how many are there
 *   (a brighter fire, unnamed lights). Walking in and out of glades joins and leaves their rooms.
 * - demo: simulated spirits, for trying the woods without a server.
 *
 * Both have the same shape:
 *   spirits                 drawn round the gathering points: {key, shadeId?, name, color, fade, said}
 *   update(dt, here)        here: the clearing you're standing in, or null
 *   placeOf(spirit, gather) where a spirit hovers ({x, z, y above ground}), or null
 *   me(hereId)              you, as the others there see you (a spirit, for placeOf), or null
 *   people(hereId)          who else is there: [{key, shadeId?, name, color}]
 *   lines(hereId)           chat lines to show: {id, shadeId?, name, color, text, ts, mine}
 *   chat(hereId)            {open, note}: can you talk here, and if not, why
 *   say(text)               true if it went
 *   occupancy(clearingId)   how many others are there (lights the fire)
 *   glows(clearingId)       unnamed company to draw there (clearings you're not in)
 *   lights(at)              faint travellers on the paths: [{x, z, alpha}]
 *   boats()                 boats on the shore: [{id, bearing, mine}] (yours, and other visitors')
 *   live                    true when the company is real (scores go to tonight's best for everyone)
 *   runebreakNet()          the Stone Circle's game: {open, close, paddle(angle), onState(fn), tick?}
 *   bounced                 ref: {id, text} when the server refused something you said
 */
import { ref } from 'vue'
import { shadeColor } from '../utils/colors.js'
import { makeRng } from './map/rng.js'
import { createSpirits } from './spirits.js'
import { createLocalTable } from './games/runebreak-sim.js'
import { createTravelSync } from './travel.js'

const SAY_SECONDS = 7 // how long words hang above a spirit
const LINGER_DISTANCE = 30 // after you leave, the shades you were with stay in view this far
const FADE_PER_SECOND = 1.2
const NOTES = {
  arriving: 'Stepping into the clearing…',
  clearing_full: 'This clearing is crowded. Wait at its edge, or walk on.',
  offline: 'The path has gone dark… finding it again.',
}

function hashUnit(s, salt) {
  let h = 2166136261 ^ salt
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10007) / 10007
}

/** A shade's own place in the circle, from its id: so everyone sees it (and it sees itself) there. */
const ownPlace = (id) => ({
  angle: hashUnit(id, 1) * Math.PI * 2,
  radius: 3 + hashUnit(id, 2) * 2.5,
  drift: (hashUnit(id, 3) - 0.5) * 0.12,
  phase: hashUnit(id, 4) * 10,
})

/** Where a shade sits round a gathering point: steady for that shade, drifting slowly. */
function hoverAround(s, c, time) {
  return {
    x: c.x + Math.cos(s.angle + time * s.drift) * s.radius,
    z: c.z + Math.sin(s.angle + time * s.drift) * s.radius,
    y: 1.25 + Math.sin(time * 1.4 + s.phase) * 0.12,
  }
}

// ---------------------------------------------------------------- live

/** rt: the realtime session (useRealtime()); world: the built woods (for clearing positions). */
export function createLiveCompany(world, rt) {
  const byId = new Map(world.woods.clearings.map((c) => [c.id, c]))
  const spirits = []
  const index = new Map() // shade id -> spirit
  const seenMessages = new Set()
  const sync = createTravelSync({ depart: rt.sendDepart, arrive: rt.sendArrive })
  let time = 0
  let lastRoom = null // the clearing we were last in (its shades linger in view as we walk away)
  let lastRefusal = 0
  let wasOpen = false
  let full = null // clearing id we were turned away from as crowded
  let self = null // you, as a spirit in the circle

  const serverRoom = () => rt.room.value?.room_id ?? null
  const myId = () => rt.me.value?.shade_id

  function spiritFor(p) {
    let s = index.get(p.shade_id)
    if (!s) {
      s = {
        key: p.shade_id,
        shadeId: p.shade_id,
        name: p.name,
        color: shadeColor(p.shade_id),
        clearing: null,
        fade: 0,
        said: null,
        ...ownPlace(p.shade_id),
      }
      index.set(p.shade_id, s)
      spirits.push(s)
    }
    return s
  }

  function selfSpirit() {
    const id = myId()
    if (!id) return null
    if (self?.key !== id) self = { key: id, color: shadeColor(id), clearing: null, fade: 1, said: null, ...ownPlace(id) }
    self.name = rt.me.value.name
    return self
  }

  return {
    spirits,
    bounced: rt.bounced,
    live: true,

    me(hereId) {
      const s = hereId && serverRoom() === hereId ? selfSpirit() : null
      if (s) s.clearing = hereId
      return s
    },

    people(hereId) {
      if (!hereId || serverRoom() !== hereId) return []
      return rt.presence.value.filter((p) => p.shade_id !== myId()).map((p) => ({ key: p.shade_id, shadeId: p.shade_id, name: p.name, color: shadeColor(p.shade_id) }))
    },

    runebreakNet() {
      let stop = null
      return {
        open: () => rt.sendGame('runebreak', 'open'),
        close() {
          rt.sendGame('runebreak', 'close')
          stop?.()
        },
        paddle: (angle) => rt.sendGame('runebreak', 'paddle', angle),
        onState(fn) {
          stop = rt.onGameState((s) => s.game === 'runebreak' && fn(s))
        },
      }
    },

    update(dt, here, player) {
      time += dt
      const open = rt.status.value === 'open'
      if (open && !wasOpen) sync.reset() // a fresh connection: nothing in flight
      wasOpen = open
      if (rt.refusal.value && rt.refusal.value.seq !== lastRefusal) {
        lastRefusal = rt.refusal.value.seq
        sync.refused(rt.refusal.value)
        if (rt.refusal.value.code === 'clearing_full') full = rt.refusal.value.room_id
      }
      if (open) sync.step(here?.id ?? null, { known: rt.whereKnown.value, room: serverRoom() })

      const room = serverRoom()
      if (room) {
        lastRoom = room
        if (full === room) full = null
      }
      const present = new Set()
      if (room) {
        for (const p of rt.presence.value) {
          if (p.shade_id === myId()) continue
          const s = spiritFor(p)
          s.clearing = room
          present.add(s)
        }
      }
      // words float above whoever said them
      for (const m of rt.messages.value) {
        if (seenMessages.has(m.id)) continue
        seenMessages.add(m.id)
        const s = m.shade_id === myId() ? selfSpirit() : index.get(m.shade_id)
        if (s) s.said = { text: m.text, at: time }
      }
      if (self?.said && time - self.said.at > SAY_SECONDS) self.said = null
      const lingerAt = !room && lastRoom ? byId.get(lastRoom) : null
      const lingering = lingerAt && player && Math.hypot(player.x - lingerAt.x, player.z - lingerAt.z) < LINGER_DISTANCE
      for (let i = spirits.length - 1; i >= 0; i -= 1) {
        const s = spirits[i]
        const stay = present.has(s) || (lingering && s.clearing === lastRoom && rt.status.value === 'open')
        s.fade = Math.max(0, Math.min(1, s.fade + (stay ? dt : -dt) * FADE_PER_SECOND))
        if (s.said && time - s.said.at > SAY_SECONDS) s.said = null
        if (!stay && s.fade === 0) {
          spirits.splice(i, 1)
          index.delete(s.key)
        }
      }
    },

    placeOf(s, gather) {
      const c = s.clearing ? gather.get(s.clearing) : null
      return c && s.fade > 0 ? hoverAround(s, c, time) : null
    },

    lines(hereId) {
      if (!hereId || serverRoom() !== hereId) return []
      return rt.messages.value.map((m) => ({
        id: m.id,
        shadeId: m.shade_id,
        name: m.name,
        color: shadeColor(m.shade_id),
        text: m.text,
        ts: Date.parse(m.ts) || Date.now(),
        mine: m.shade_id === myId(),
      }))
    },

    chat(hereId) {
      if (rt.status.value !== 'open') return { open: false, note: NOTES.offline }
      if (hereId && serverRoom() === hereId) return { open: true, note: null }
      return { open: false, note: full === hereId ? NOTES.clearing_full : NOTES.arriving }
    },

    say(text) {
      return rt.sendSay(text)
    },

    occupancy(clearingId) {
      if (clearingId === serverRoom()) return rt.presence.value.filter((p) => p.shade_id !== myId()).length
      return rt.occupancy.value[clearingId] || 0
    },

    glows(clearingId) {
      return clearingId === serverRoom() ? 0 : rt.occupancy.value[clearingId] || 0
    },

    lights() {
      return [] // TODO: real travellers' faint lights (design §6–7: `where` / `wisps`)
    },

    boats() {
      const mine = rt.myBoat.value?.id
      return rt.boats.value.map((b) => ({ ...b, mine: b.id === mine }))
    },
  }
}

// ---------------------------------------------------------------- demo

/** Simulated spirits wandering between the clearings (no server). */
export function createDemoCompany(world, seed) {
  const sim = createSpirits(world.net, seed)
  const log = ref([])
  // your boat, and a few others' pulled up round the shore
  const boatRng = makeRng(`${seed}/boats`)
  const boats = [
    { id: 'mine', bearing: world.landing ?? 0, mine: true },
    ...Array.from({ length: 4 }, (_, i) => ({ id: `other-${i}`, bearing: boatRng.range(0, Math.PI * 2), mine: false })),
  ]
  const bounced = ref(null)
  let seq = 0
  let hereId = null
  let time = 0
  sim.spirits.forEach((s, i) => (s.key = i))
  const self = { key: 'me', name: 'You', color: '#ecfff3', clearing: null, fade: 1, said: null, ...ownPlace('me') }

  function push(clearing, name, color, text, mine = false) {
    seq += 1
    log.value = [...log.value.filter((m) => Date.now() - m.ts < 180_000), { id: seq, clearing, name, color, text, ts: Date.now(), mine }]
  }

  return {
    spirits: sim.spirits,
    bounced,
    myName: null,

    me(id) {
      self.clearing = id
      self.name = this.myName || 'You'
      return id ? self : null
    },
    people: (id) => (id ? sim.spirits.filter((s) => s.clearing === id).map((s) => ({ key: s.key, name: s.name, color: s.color })) : []),

    update(dt, here) {
      time += dt
      self.angle += self.drift * dt
      if (self.said && time - self.said.at > SAY_SECONDS) self.said = null
      hereId = here?.id ?? null
      sim.update(dt, hereId, ({ name, color, text, spirit }) => push(spirit.clearing, name, color, text))
    },
    placeOf: (s, gather) => sim.placeOf(s, gather),
    lines: (id) => log.value.filter((m) => m.clearing === id),
    chat: (id) => ({ open: !!id, note: null }),
    say(text) {
      if (!hereId) return false
      self.said = { text, at: time }
      push(hereId, this.myName || 'You', self.color, text, true)
      sim.hear(hereId)
      return true
    },
    occupancy: (id) => sim.occupancy(id),
    glows: () => 0,
    lights: (at) => sim.sim.visibleFrom(at),
    boats: () => boats,
    live: false,
    runebreakNet: () => createLocalTable('me'),
  }
}
