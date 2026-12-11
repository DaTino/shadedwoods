/**
 * Be the Scarecrow (The Scarecrow, at dusk). Played in the woods themselves: step inside the
 * scarecrow and look out through its eyes. Crows come in from all sides to land in the old field.
 * Turn to face each before it lands (your gaze scares it off); listen for the wings of the ones
 * behind you. They come thicker, and from behind. Five landed and the field is theirs.
 *
 * The haunting: as you walk away, look back: it has turned to watch you go.
 *
 * deps: {terrain, sound, finish(result) -> Promise<{newBest, newToday, tonight}>, rng}
 */
import { reactive } from 'vue'
import { note } from './kit.js'

const EYE = 2.1
const LANDED = 5
const GAZE = 0.42 // radians either side of where you look
const TURN = 2.3

export const BE_THE_SCARECROW = {
  id: 'scarecrow',
  title: 'Be the Scarecrow',
  fieldNote: 'Crows can recognise a human face, and remember it for years.',
  help: '← → turn to face each crow before it lands · listen for the ones behind you · Esc to step out',
  sounds: ['flutter', 'leaf', 'night'],

  /** The keepsake: the crows you kept off. */
  drawKeepsake(g, { kept = 0 }, _w, h) {
    g.fillStyle = '#101014'
    for (let k = 0; k < Math.min(40, kept); k += 1) g.fillRect(4 + (k % 10) * 7, 6 + Math.floor(k / 10) * 9, 4, 2)
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(String(kept), 4, h - 3)
  },
}

const wrap = (a) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI

export function createScarecrow({ terrain, sound, finish, rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, end: null })
  let run = null
  let watching = null // after you leave: {x, z, t}

  function spawn() {
    const r = run
    // later on, more of them come from behind you
    const behind = r.t > 25 && rng() < Math.min(0.6, r.t / 120)
    const bearing = behind ? r.yaw + Math.PI + (rng() - 0.5) * 1.6 : rng() * Math.PI * 2
    const from = 30
    const land = 3 + rng() * 4
    const landAt = bearing + (rng() - 0.5) * 0.8
    r.crows.push({
      from: { x: r.at.x + Math.cos(bearing) * from, z: r.at.z + Math.sin(bearing) * from, y: 9 + rng() * 5 },
      to: { x: r.at.x + Math.cos(landAt) * land, z: r.at.z + Math.sin(landAt) * land },
      t: 0,
      dur: Math.max(2.6, 5 - r.t / 40) * (0.85 + rng() * 0.3),
      seen: 0,
      state: 'coming',
    })
    const rel = wrap(bearing - r.yaw)
    sound.play('flutter', { volume: 0.25, rate: 0.9 + rng() * 0.2, pan: Math.max(-1, Math.min(1, Math.sin(rel))) })
  }

  const crowAt = (c) => {
    const u = Math.min(1, c.t / c.dur)
    if (c.state === 'leaving') {
      // straight back out and up, from where your gaze caught it
      const k = 1 - u
      return { x: c.to.x + (c.from.x - c.to.x) * k, z: c.to.z + (c.from.z - c.to.z) * k, y: c.to.y + (c.from.y - c.to.y) * k }
    }
    const x = c.from.x + (c.to.x - c.from.x) * u
    const z = c.from.z + (c.to.z - c.from.z) * u
    const ground = terrain.height(x, z)
    return { x, z, y: ground + 0.2 + (c.from.y * (1 - u) + Math.sin(u * Math.PI) * 1.5) * (1 - u * u) }
  }

  async function end() {
    const r = run
    hud.phase = 'over'
    watching = { x: r.at.x, z: r.at.z, t: 0 }
    const score = r.kept * 10
    const result = await finish({ score, keepsake: { kept: r.kept } })
    hud.end = { score, message: `The crows took the field. You kept ${r.kept} off it.`, ...(result || {}) }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    start(spot) {
      const site = spot.site
      run = { at: { x: site.x, z: site.z }, yaw: spot.yaw ?? 0, t: 0, next: 1.5, crows: [], kept: 0, landed: 0 }
      Object.assign(hud, { phase: 'play', end: null })
      watching = null
      sound.loop('night', { volume: 0.25 })
    },

    stop() {
      if (run && hud.phase === 'play') watching = { x: run.at.x, z: run.at.z, t: 0 }
      run = null
      hud.phase = 'off'
      sound.stopLoop('night')
    },

    /** Looking out through the scarecrow's eyes. */
    get view() {
      if (!run) return null
      const y = terrain.height(run.at.x, run.at.z) + EYE
      return { from: [run.at.x, y, run.at.z], at: [run.at.x + Math.cos(run.yaw) * 10, y - 0.9, run.at.z + Math.sin(run.yaw) * 10] }
    },

    /** input: {held: {left, right}} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
      for (const c of r.crows) {
        const p = crowAt(c)
        if (c.state === 'landed') dyn?.add('crow_sit', c.to.x, terrain.height(c.to.x, c.to.z), c.to.z, 0.8)
        else dyn?.add(Math.floor((c.t + c.dur) * 8) % 2 ? 'crow_0' : 'crow_1', p.x, p.y, p.z, 1.5, { flip: c.state === 'leaving' ? c.from.x < r.at.x : c.from.x > r.at.x })
      }
      if (hud.phase !== 'play') return
      r.t += dt
      r.yaw += ((input.held?.right ? 1 : 0) - (input.held?.left ? 1 : 0)) * TURN * dt
      if ((r.next -= dt) <= 0) {
        spawn()
        if (r.t > 50 && rng() < 0.3) spawn()
        r.next = Math.max(0.9, 2.8 - r.t / 35) * (0.7 + rng() * 0.6)
      }
      for (const c of r.crows) {
        if (c.state === 'coming') {
          c.t += dt
          const p = crowAt(c)
          const rel = wrap(Math.atan2(p.z - r.at.z, p.x - r.at.x) - r.yaw)
          const d = Math.hypot(p.x - r.at.x, p.z - r.at.z)
          if (Math.abs(rel) < GAZE && d < 24) c.seen += dt
          if (c.seen > 0.25) {
            // your gaze: it veers off, and away
            c.state = 'leaving'
            c.from = { x: p.x + (p.x - r.at.x) * 3, z: p.z + (p.z - r.at.z) * 3, y: p.y + 12 }
            c.to = { x: p.x, z: p.z, y: p.y }
            c.t = c.dur // and flies back out along the way it came (u runs from 1 down)
            r.kept += 1
            sound.play('flutter', { volume: 0.3, rate: 1.3 })
            if (r.kept % 10 === 0) sound.chime(note(r.kept / 10 + 3), { volume: 0.05 })
          } else if (c.t >= c.dur) {
            c.state = 'landed'
            r.landed += 1
            sound.play('leaf', { volume: 0.2, rate: 0.7 })
          }
        } else if (c.state === 'leaving') c.t -= dt * 1.5
      }
      r.crows = r.crows.filter((c) => !(c.state === 'leaving' && c.t <= 0))
      hud.lines = [`${r.kept} kept off · ${r.landed} of ${LANDED} landed`, r.landed ? 'They’re settling in the field…' : 'Turn to face them']
      hud.meter = null
      if (r.landed >= LANDED) end()
    },

    /** After you've stepped out: as you walk away, it has turned to watch you go. */
    ambient(dt, dyn, cam) {
      if (!watching || run) return
      watching.t += dt
      const d = Math.hypot(cam.x - watching.x, cam.z - watching.z)
      if (watching.t > 30 || d > 40) {
        watching = null
        return
      }
      if (d > 6) {
        const y = terrain.height(watching.x, watching.z) + 2.15
        const toward = Math.atan2(cam.z - watching.z, cam.x - watching.x)
        for (const s of [-1, 1]) {
          const side = toward + (s * Math.PI) / 2
          dyn?.add('spirit', watching.x + Math.cos(side) * 0.1 + Math.cos(toward) * 0.2, y, watching.z + Math.sin(side) * 0.1 + Math.sin(toward) * 0.2, 0.06, { tint: [0.9, 0.85, 0.6] })
        }
      }
    },

    get debug() {
      return run
    },

    dispose() {
      this.stop()
      watching = null
    },
  }
}
