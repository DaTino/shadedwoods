/**
 * Who else is in the woods. The woods view draws whatever company it's given:
 *
 * - live: real shades, from the server. You see the shades in the clearing you're in, gathered round
 *   its fire, pool or lantern, and hear what they say. Other clearings show only how many are there
 *   (a brighter fire, unnamed lights). Walking in and out of glades joins and leaves their rooms.
 *   Out on the road, raised lanterns see each other by name and can greet each other (road.js);
 *   everyone else is a faint light in the distance.
 * - demo: simulated spirits, for trying the woods without a server.
 *
 * Both have the same shape:
 *   spirits                 drawn round the gathering points, or out on the road (road: true):
 *                           {key, shadeId?, name, color, fade, said, road?, wave?}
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
 *   lantern()               yours: {raised, relightIn} (seconds before a lowered one can be raised)
 *   setLantern(raised)      true if it went
 *   greet(phrase, roomId)   one of the set greetings (road.js), out on the road; true if it went
 *   onGreeting              ref: {seq, ...}: the last greeting someone gave you (for a sound, say)
 *   boats()                 boats on the shore: [{id, bearing, mine}] (yours, and other visitors')
 *   live                    true when the company is real (scores go to tonight's best for everyone)
 *   runebreakNet()          the Stone Circle's game: {open, close, paddle(angle), onState(fn), tick?}
 *   toadstoolNet()          the Mushroom Ring's game: {open, close, hop(dir), onState(fn), tick?}
 *   foxfireNet()            Foxfire Clearing's game: {open, close, turn(dir), onState(fn), tick?}
 *   bounced                 ref: {id, text} when the server refused something you said
 */
import { ref } from 'vue'
import { shadeColor } from '../utils/colors.js'
import { makeRng } from './map/rng.js'
import { createSpirits } from './spirits.js'
import { createLocalTable } from './games/runebreak-sim.js'
import { createLocalPond } from './games/toadstool-sim.js'
import { createLocalLog } from './games/threads-sim.js'
import { createTravelSync } from './travel.js'
import { byAGlade, createFarLights, GREET_GAP_SECONDS, GREET_RANGE, RELIGHT_SECONDS, WHERE_EVERY_MS } from './road.js'

const SAY_SECONDS = 7 // how long words hang above a spirit
const WAVE_SECONDS = 1.8 // how long a wave swings a lantern
const ROAD_EASE = 6 // how quickly a lantern on the road catches up with where the server says it is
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

/** A lantern on the road: where it is, bobbing as it's carried, and swinging while it waves. */
function onTheRoad(s, time) {
  const w = s.wave != null ? time - s.wave : Infinity
  const swing = w < WAVE_SECONDS ? Math.sin(w * 9) * 0.5 * (1 - w / WAVE_SECONDS) : 0
  return { x: s.rx + swing, z: s.rz, y: 1.25 + Math.sin(time * 2.1 + s.phase) * 0.1 + Math.abs(swing) * 0.4 }
}

/** How much a lantern is brightened by its wave: 0 … 1. */
export function waveGlow(s, time) {
  const w = s.wave != null ? time - s.wave : Infinity
  return w < WAVE_SECONDS ? Math.sin((w / WAVE_SECONDS) * Math.PI) : 0
}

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
  const far = createFarLights()
  const greeted = ref(null)
  let greetSeq = 0
  let time = 0
  let lastWhere = null // {x, z, at}: what we last told the server
  let lastGreet = -Infinity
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

  // someone near you on the road greeted you
  const stopGreetings = rt.onGreeting((g) => {
    const s = spiritFor(g)
    const words = world.speak?.(g.phrase, g.room_id) ?? null
    if (words) s.said = { text: words, at: time }
    else s.wave = time
    greetSeq += 1
    greeted.value = { seq: greetSeq, shadeId: g.shade_id, name: g.name, phrase: g.phrase, words }
  })

  /** Tell the server where we're walking, a few times a second while on the road (only when we've moved, or now and then). */
  function reportWhere(player) {
    if (!player || rt.status.value !== 'open' || !rt.whereKnown.value || serverRoom()) {
      lastWhere = null
      return
    }
    const t = Date.now()
    if (lastWhere && t - lastWhere.at < WHERE_EVERY_MS) return
    const moved = !lastWhere || Math.hypot(player.x - lastWhere.x, player.z - lastWhere.z) > 0.05
    if (!moved && t - lastWhere.at < 2000) return
    if (rt.sendWhere(player.x, player.z, byAGlade(world.woods.clearings, player.x, player.z))) lastWhere = { x: player.x, z: player.z, at: t }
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
    onGreeting: greeted,

    lantern() {
      const l = rt.lantern.value
      return { raised: l.raised, relightIn: l.raised ? 0 : Math.max(0, (l.relightAt - Date.now()) / 1000) }
    },

    setLantern(raised) {
      return rt.sendLantern(raised)
    },

    greet(phrase, roomId) {
      if (serverRoom() || !rt.lantern.value.raised || time - lastGreet < GREET_GAP_SECONDS) return false
      if (!rt.sendGreet(phrase, roomId)) return false
      lastGreet = time
      return true
    },

    /** Anyone close enough on the road to greet (their names are showing). */
    nearby(player) {
      if (serverRoom() || !player) return false
      return spirits.some((s) => s.road && s.fade > 0.5 && Math.hypot(s.rx - player.x, s.rz - player.z) < GREET_RANGE)
    },

    dispose() {
      stopGreetings()
    },

    me(hereId) {
      const s = hereId && serverRoom() === hereId ? selfSpirit() : null
      if (s) s.clearing = hereId
      return s
    },

    people(hereId) {
      if (!hereId || serverRoom() !== hereId) return []
      return rt.presence.value.filter((p) => p.shade_id !== myId()).map((p) => ({ key: p.shade_id, shadeId: p.shade_id, name: p.name, color: shadeColor(p.shade_id) }))
    },

    toadstoolNet() {
      let stop = null
      return {
        open: () => rt.sendGame('toadstool', 'open'),
        close() {
          rt.sendGame('toadstool', 'close')
          stop?.()
        },
        hop: (dir) => rt.sendGame('toadstool', 'hop', dir),
        onState(fn) {
          stop = rt.onGameState((s) => s.game === 'toadstool' && fn(s))
        },
      }
    },

    foxfireNet() {
      let stop = null
      return {
        open: () => rt.sendGame('foxfire', 'open'),
        close() {
          rt.sendGame('foxfire', 'close')
          stop?.()
        },
        turn: (dir) => rt.sendGame('foxfire', 'turn', dir),
        onState(fn) {
          stop = rt.onGameState((s) => s.game === 'foxfire' && fn(s))
        },
      }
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
      reportWhere(player)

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
          s.road = false
          present.add(s)
        }
      } else {
        // out on the road: the raised lanterns you can see
        const k = Math.min(1, dt * ROAD_EASE)
        for (const p of rt.road.value.near) {
          const s = spiritFor(p)
          if (!s.road) Object.assign(s, { road: true, clearing: null, rx: p.x, rz: p.z })
          s.name = p.name
          s.rx += (p.x - s.rx) * k
          s.rz += (p.z - s.rz) * k
          present.add(s)
        }
      }
      far.set(rt.road.value.far)
      far.step(dt)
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
        s.glow = s.road ? waveGlow(s, time) : 0
        if (s.said && time - s.said.at > SAY_SECONDS) s.said = null
        if (!stay && s.fade === 0) {
          spirits.splice(i, 1)
          index.delete(s.key)
        }
      }
    },

    placeOf(s, gather) {
      if (s.road) return s.fade > 0 ? onTheRoad(s, time) : null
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

    lights(at) {
      return far.visible(at)
    },

    boats() {
      const mine = rt.myBoat.value?.id
      return rt.boats.value.map((b) => ({ ...b, mine: b.id === mine }))
    },
  }
}

// ---------------------------------------------------------------- demo

const SEE_RANGE = 300 // (as the server: raised lanterns see each other this far)
const LIT_SHARE = 0.7 // most simulated spirits walk with their lanterns raised

/** Simulated spirits wandering between the clearings (no server). */
export function createDemoCompany(world, seed) {
  const sim = createSpirits(world.net, seed)
  const rng = makeRng(`${seed}/lanterns`) // which lanterns are raised, and who greets you
  sim.spirits.forEach((s) => {
    s.npc.lit = rng.next() < LIT_SHARE
    s.roadFade = 0
  })
  const lantern = { raised: true, loweredAt: -Infinity }
  const greeted = ref(null)
  const answers = [] // {spirit, phrase, at}: greetings on their way back to you
  let greetSeq = 0
  let lastGreet = -Infinity
  let player = null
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
  const near = (s, range) => player && Math.hypot(s.rx - player.x, s.rz - player.z) < range

  /** A simulated spirit greets you: a wave, or a few words. */
  function greetFrom(s, phrase) {
    const words = world.speak?.(phrase, null) ?? null
    if (words) s.said = { text: words, at: time }
    else s.wave = time
    greetSeq += 1
    greeted.value = { seq: greetSeq, name: s.name, phrase, words }
  }

  /** The road: travelling spirits whose lanterns are raised, while yours is. */
  function walkTheRoad(dt) {
    const k = Math.min(1, dt * ROAD_EASE)
    for (const s of sim.spirits) {
      const { npc } = s
      const seen = lantern.raised && npc.lit && !s.clearing && !hereId && player && Math.hypot(npc.x - player.x, npc.z - player.z) < SEE_RANGE
      s.roadFade = Math.max(0, Math.min(1, s.roadFade + (seen ? dt : -dt) * FADE_PER_SECOND))
      if (!s.roadFade) {
        s.road = false
        s.glow = 0
        continue
      }
      if (!s.road) Object.assign(s, { road: true, rx: npc.x, rz: npc.z, metYou: false })
      s.rx += (npc.x - s.rx) * k
      s.rz += (npc.z - s.rz) * k
      s.fade = s.roadFade
      s.glow = waveGlow(s, time)
      // passing close, some say hello
      if (seen && !s.metYou && near(s, 16)) {
        s.metYou = true
        if (rng.chance(0.5)) answers.push({ spirit: s, phrase: rng.pick([0, 1, 5]), at: time + rng.range(0.3, 1.5) })
      }
    }
    for (let i = answers.length - 1; i >= 0; i -= 1) {
      if (time < answers[i].at) continue
      const { spirit, phrase } = answers.splice(i, 1)[0]
      if (spirit.road && spirit.roadFade > 0.5) greetFrom(spirit, phrase)
    }
  }

  function push(clearing, name, color, text, mine = false) {
    seq += 1
    log.value = [...log.value.filter((m) => Date.now() - m.ts < 180_000), { id: seq, clearing, name, color, text, ts: Date.now(), mine }]
  }

  return {
    spirits: sim.spirits,
    bounced,
    myName: null,
    onGreeting: greeted,

    lantern() {
      return { raised: lantern.raised, relightIn: lantern.raised ? 0 : Math.max(0, RELIGHT_SECONDS - (time - lantern.loweredAt)) }
    },
    setLantern(raised) {
      if (!raised && lantern.raised) Object.assign(lantern, { raised: false, loweredAt: time })
      else if (raised && !lantern.raised && time - lantern.loweredAt >= RELIGHT_SECONDS) lantern.raised = true
      return true
    },
    greet() {
      if (hereId || !lantern.raised || time - lastGreet < GREET_GAP_SECONDS) return false
      lastGreet = time
      for (const s of sim.spirits) {
        if (s.road && s.roadFade > 0.5 && near(s, 30) && rng.chance(0.8)) answers.push({ spirit: s, phrase: rng.pick([0, 1, 5]), at: time + rng.range(1.5, 3.5) })
      }
      return true
    },
    nearby: (at) => !hereId && sim.spirits.some((s) => s.road && s.fade > 0.5 && at && Math.hypot(s.rx - at.x, s.rz - at.z) < GREET_RANGE),
    dispose() {},

    me(id) {
      self.clearing = id
      self.name = this.myName || 'You'
      return id ? self : null
    },
    people: (id) => (id ? sim.spirits.filter((s) => s.clearing === id).map((s) => ({ key: s.key, name: s.name, color: s.color })) : []),

    update(dt, here, at) {
      time += dt
      player = at ?? null
      self.angle += self.drift * dt
      if (self.said && time - self.said.at > SAY_SECONDS) self.said = null
      hereId = here?.id ?? null
      sim.update(dt, hereId, ({ name, color, text, spirit }) => push(spirit.clearing, name, color, text))
      walkTheRoad(dt)
    },
    placeOf: (s, gather) => (s.road ? onTheRoad(s, time) : sim.placeOf(s, gather)),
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
    // lanterns you can see properly aren't faint lights too
    lights: (at) => sim.sim.visibleFrom(at, (npc) => lantern.raised && npc.lit && !hereId && Math.hypot(npc.x - at.x, npc.z - at.z) < SEE_RANGE),
    boats: () => boats,
    live: false,
    runebreakNet: () => createLocalTable('me'),
    toadstoolNet: () => createLocalPond('me', { day: seed.slice(0, 10) }),
    foxfireNet: () => createLocalLog('me', { day: seed.slice(0, 10) }),
  }
}
