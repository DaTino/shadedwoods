/**
 * Stepping Stones (the stream's stepping-stone crossings, on days the stream has one). Played on the
 * real crossing, in the woods: the current pushes the stones about, rocking and sliding them up and
 * down the stream. Hop from stone to stone, timing each hop for when the next one swings close, and
 * pick up whatever the stream has carried down. Get across and back as often as you can before the
 * stones are washed out of reach.
 *
 * The haunting: a leaf boat floats past you, upstream.
 *
 * deps: {terrain, woods, crossings (the scene's [{bridge, group}]), sound, finish, rng}
 */
import { reactive } from 'vue'
import { note } from './kit.js'

const EYE = 1.5
const REACH = 0.95 // how far up or down the stream the next stone may be, and still be reached
const HOP = 0.35

export const STEPPING_STONES = {
  id: 'steppingstones',
  title: 'Stepping Stones',
  fieldNote: 'A stream moves its stones most in spring, when the snowmelt runs high.',
  help: 'Space (or ↑, or tap) to hop to the next stone when it swings close · across and back, as often as you can · Esc to stop',
  sounds: ['lapping', 'splash', 'leaf'],

  /** The keepsake: your best run across and back. */
  drawKeepsake(g, { crossings = 0, finds = 0 }, w, h) {
    g.fillStyle = '#2a3a4a'
    g.fillRect(2, h / 2 - 6, w - 4, 12)
    g.fillStyle = '#6a6a70'
    for (let k = 0; k < 4; k += 1) g.fillRect(12 + k * 13, h / 2 - 3 + (k % 2) * 2, 7, 4)
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(`${crossings} across${finds ? ` · ${finds} finds` : ''}`, 3, h - 3)
  },
}

export function createSteppingStones({ terrain, woods, crossings = [], sound, finish, rng = Math.random }) {
  const hud = reactive({ phase: 'off', lines: [], meter: null, end: null })
  const stones = crossings.filter((c) => c.bridge.kind === 'stones')
  let run = null

  const waterAt = (x, z) => {
    let best = 0
    let bd = Infinity
    woods.stream.points.forEach(([px, pz], i) => {
      const d = Math.hypot(px - x, pz - z)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return { level: terrain.streamLevels?.[best] ?? terrain.height(x, z), i: best }
  }

  /** Where index k is right now (−1 the near bank, 0–3 the stones, 4 the far bank), in the world. */
  function placeOf(k) {
    const r = run
    const b = r.bridge
    const ax = [Math.cos(b.angle), Math.sin(b.angle)]
    const az = [-Math.sin(b.angle), Math.cos(b.angle)]
    let lx
    let lz = 0
    let y = r.water + 0.37
    if (k < 0) {
      lx = -b.span / 2 - 1.2
      y = terrain.height(b.x + ax[0] * lx, b.z + ax[1] * lx)
    } else if (k > 3) {
      lx = b.span / 2 + 1.2
      y = terrain.height(b.x + ax[0] * lx, b.z + ax[1] * lx)
    } else {
      const m = r.meshes[k]
      lx = m.position.x
      lz = m.position.z
    }
    return { x: b.x + ax[0] * lx + az[0] * lz, z: b.z + ax[1] * lx + az[1] * lz, y, lz }
  }

  async function end(message) {
    const r = run
    hud.phase = 'over'
    const score = r.crossings * 20 + r.finds * 5
    const result = await finish({ score, keepsake: { crossings: r.crossings, finds: r.finds } })
    hud.end = { score, message, ...(result || {}) }
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    /** Standing at a stepping-stone crossing? -> {place, crossing} or null. */
    spotAt(x, z) {
      const c = stones.find((s) => Math.hypot(s.bridge.x - x, s.bridge.z - z) < s.bridge.span / 2 + 2)
      return c ? { place: `stones-${woods.bridges.indexOf(c.bridge)}`, crossing: c } : null
    },

    start(spot) {
      const { bridge, group } = spot.crossing
      const meshes = group.children.slice(0, 4)
      const water = waterAt(bridge.x, bridge.z)
      const pts = woods.stream.points
      const i = Math.min(pts.length - 2, water.i)
      const flow = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]]
      const fl = Math.hypot(...flow) || 1
      run = {
        bridge,
        group,
        meshes,
        rest: meshes.map((m) => ({ x: m.position.x, z: m.position.z, rz: m.rotation.z })),
        water: group.position.y,
        motion: meshes.map(() => ({ w: 0.9 + rng() * 0.8, phase: rng() * 6 })),
        at: -1,
        dir: 1,
        hop: null,
        t: 0,
        crossings: 0,
        finds: 0,
        items: [],
        nextItem: 3,
        fell: false,
        flow: [flow[0] / fl, flow[1] / fl],
        ghost: rng() < 0.5 ? { at: 8 + rng() * 25, t: -1 } : null,
      }
      Object.assign(hud, { phase: 'play', end: null })
      sound.loop('lapping', { volume: 0.35 })
    },

    stop() {
      // the stones go back to where they lie
      run?.meshes.forEach((m, k) => {
        m.position.x = run.rest[k].x
        m.position.z = run.rest[k].z
        m.rotation.z = run.rest[k].rz
      })
      run = null
      hud.phase = 'off'
      sound.stopLoop('lapping')
    },

    /** Where the camera stands: on your stone, looking across. */
    get view() {
      if (!run) return null
      const r = run
      let p = placeOf(r.at)
      if (r.hop) {
        const q = placeOf(r.hop.to)
        const u = Math.min(1, r.hop.t / HOP)
        p = { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, y: p.y + (q.y - p.y) * u + Math.sin(u * Math.PI) * 0.5 }
      }
      if (r.fell) p = { ...p, y: r.water - 0.6 }
      const b = r.bridge
      const ax = [Math.cos(b.angle) * r.dir, Math.sin(b.angle) * r.dir]
      return { from: [p.x, p.y + EYE, p.z], at: [p.x + ax[0] * 6, p.y + EYE - 1.4, p.z + ax[1] * 6] }
    },

    /** input: {pressed, taps} */
    update(dt, input, dyn) {
      if (!run) return
      const r = run
      // the current moves the stones: sliding up and down the stream, rocking, more as time goes on
      const amp = Math.min(2.2, 0.25 + r.t * 0.016)
      r.meshes.forEach((m, k) => {
        const mo = r.motion[k]
        m.position.z = r.rest[k].z + Math.sin(r.t * mo.w + mo.phase) * amp
        m.rotation.z = Math.sin(r.t * mo.w * 2 + mo.phase) * 0.06 * amp
      })
      for (const it of r.items) {
        const p = placeOf(it.on)
        dyn?.add(it.kind === 'leaf' ? 'leaf_small' : 'spirit', p.x, p.y + 0.02, p.z, it.kind === 'leaf' ? 0.35 : 0.14, it.kind === 'leaf' ? {} : { tint: [1, 0.9, 0.6] })
      }
      // the haunting: a leaf boat, floating upstream past you
      const gh = r.ghost
      if (gh && gh.t >= 0 && gh.t < 14) {
        const d = 7 - gh.t
        dyn?.add('leaf_small', r.bridge.x + r.flow[0] * d, r.water + 0.05, r.bridge.z + r.flow[1] * d, 0.4, { opacity: 0.8 })
      }
      if (gh) {
        if (gh.t < 0 && r.t > gh.at) gh.t = 0
        else if (gh.t >= 0) gh.t += dt
      }
      if (hud.phase !== 'play') return
      r.t += dt
      if (r.hop) {
        r.hop.t += dt
        if (r.hop.t >= HOP) {
          r.at = r.hop.to
          r.hop = null
          sound.play('leaf', { volume: 0.15, rate: 0.7 })
          const found = r.items.findIndex((it) => it.on === r.at)
          if (found >= 0) {
            r.items.splice(found, 1)
            r.finds += 1
            sound.chime(note(r.finds + 2), { volume: 0.04 })
          }
          if (r.at === 4 || (r.at === -1 && r.crossings > 0)) {
            r.crossings += 1
            r.dir = -r.dir
            sound.chime(note(r.crossings + 4), { volume: 0.05, duration: 0.7 })
          }
        }
      } else if (input.pressed || input.taps?.has('up')) {
        const to = r.at + r.dir
        const here = placeOf(r.at)
        const there = placeOf(to)
        if (Math.abs(there.lz - here.lz) < REACH) r.hop = { to, t: 0 }
        else {
          // too far: into the stream
          r.fell = true
          sound.play('splash', { volume: 0.6 })
          end(`Into the stream. ${r.crossings} crossings${r.finds ? `, ${r.finds} things found` : ''}.`)
          return
        }
      }
      // what the stream carries down, left on a stone
      if ((r.nextItem -= dt) <= 0) {
        const on = Math.floor(rng() * 4)
        if (!r.items.some((it) => it.on === on) && on !== r.at) r.items.push({ on, kind: rng() < 0.6 ? 'leaf' : 'seed' })
        r.nextItem = 4 + rng() * 4
      }
      hud.lines = [`${r.crossings} crossing${r.crossings === 1 ? '' : 's'} · ${r.finds} found`, amp > 1.6 ? 'The stones are swinging wide now' : 'Hop when the next stone swings close']
      hud.meter = null
      if (amp >= 2.2 && !r.hop) end(`The stones washed out of reach. ${r.crossings} crossings.`)
    },

    get debug() {
      return run
    },

    dispose() {
      this.stop()
    },
  }
}
