/**
 * What the Wind Uncovers (Ghost Forest). You're the wind along the shore, seen from the side: the
 * lake on the left, the beach and the dune, and behind it the ghost forest, silver trees the dunes
 * once buried. Storms come in off the lake one after another, each pushing the water higher. Build
 * the dune before each one: sweep along the beach holding the wind to gather sand, and let go to let
 * it fall. Sand slumps to its own slope, so a tall dune needs a wide one. The storm's waves eat at
 * the dune's face; if the water gets over the top, it pours into the forest. Three floods and the
 * round is over. In the calm between storms the lake washes a little sand back up the beach.
 *
 * Beach grass sprouts on sand left alone a while, and holds it: grassy sand stands steeper and the
 * waves take it more slowly; gathering sand from under it tears it up. Driftwood on the beach catches
 * sand you carry over it, and sand piled against a log stands steeper; storms push logs about.
 *
 * Buried in the sand are Petoskey stones, old glass worn smooth, and the silver roots of buried trees.
 * Take the sand off one (above the water) and it's yours: points, but sand from where it can be spared.
 *
 * The haunting: once, the wind uncovers a line of footprints going into the dune, and fills them in.
 */
import { banded, clamp, glow, note, paint, px, seeded, TAU } from './kit.js'

const W = 160
const H = 120
const GROUND = 116 // the screen row where height 0 is
export const CALM = 14 // the lake's level, in calm weather
export const FOREST = 134 // the forest starts here
export const FLOODS = 3
export const CAPACITY = 60 // as much sand as the wind can carry
const GATHER = 45 // sand a second, when gathering
const REACH = 4 // columns either side of the wind that it gathers from
const SIFT = 0.04 // of what it carries, sifting out each second
const MOVE = 62
const SLOPE = 0.7 // sand's own slope, rise per column
const DEEP = 8 // the open lake, at the left: sand that gets out here is gone
const SUPPLY = 14 // new sand the lake brings up the beach in calm weather, a second
const KINDS = {
  petoskey: { points: 30, color: '#8a8478' },
  glass: { points: 20, color: '#6ab0a0' },
  root: { points: 10, color: '#c8ccd0' },
}

/** The shore at the start: the lake bed rising to the beach, a low dune, a hollow, the forest floor. */
export function shoreProfile() {
  return Array.from({ length: W }, (_, x) => {
    if (x < 40) return 4 + (x / 40) * 10 // the lake bed, up to the water's edge
    if (x < 96) return 14 + ((x - 40) / 56) * 8 // the beach
    if (x < 112) return 22 + Math.sin(((x - 96) / 16) * Math.PI) * 4 // a low dune
    if (x < FOREST) return 22 - ((x - 112) / 22) * 5 // the hollow behind it
    return 17 // the forest floor
  })
}

/** Storm k (1 the first): how high the surge comes, how big the waves, how hard they bite. */
export function stormOf(k) {
  return {
    k,
    surge: CALM + 11 + 2.2 * (k - 1), // the water level at its height
    waves: 2 + 0.4 * k,
    bite: 0.6 + 0.12 * k, // erosion, px a second, where the waves break
    calm: Math.max(18, 30 - 2 * (k - 1)), // seconds to build before it
    length: 16,
  }
}

/** Let sand slump until no slope is steeper than it can stand (steeper where grass or a log holds it). */
export function settle(h, { grass = null, logs = [], passes = 3 } = {}) {
  const limit = (i) => {
    let m = SLOPE + (grass ? 0.6 * Math.min(grass[i], grass[i + 1]) : 0)
    for (const l of logs) if (i + 0.5 >= l.x - l.w / 2 && i + 0.5 <= l.x + l.w / 2) m += 0.8
    return m
  }
  for (let p = 0; p < passes; p += 1) {
    for (let i = 0; i < h.length - 1; i += 1) {
      const d = h[i] - h[i + 1]
      const m = limit(i)
      if (Math.abs(d) <= m) continue
      const move = ((Math.abs(d) - m) / 2) * 0.9
      h[i] -= Math.sign(d) * move
      h[i + 1] += Math.sign(d) * move
    }
  }
}

/** The water's surface at time u into storm st (0 when it's calm). */
export function surgeAt(st, u) {
  const rise = 5
  const fall = 5
  const k = u < rise ? u / rise : u > st.length - fall ? (st.length - u) / fall : 1
  return CALM + (st.surge - CALM) * clamp(k, 0, 1)
}

function sky() {
  return paint(W, H, (x, y) => banded([[0, '#1a2030'], [0.6, '#3a4458'], [1, '#6a6a70']], y / 90, x, y, { spread: 0.05 }))
}

export const WIND_UNCOVERS = {
  id: 'windsand',
  title: 'What the Wind Uncovers',
  size: [W, H],
  controls: 'dirs',
  help: '← → move along the shore (or tap) · hold Space (or a finger) to gather sand, let go to drop it · build the dune before each storm',
  fieldNote: 'Petoskey stones are fossil coral from a warm sea that covered Michigan about 350 million years ago.',
  sounds: ['leaf', 'knock', 'lapping'],

  create({ sound, finish, day = 'today', rng = Math.random }) {
    const back = sky()
    let s
    sound.loop('lapping', { volume: 0.15 })

    function bury(n, r = rng) {
      const out = []
      for (let k = 0; k < n; k += 1) {
        const u = r()
        const kind = u < 0.25 ? 'petoskey' : u < 0.55 ? 'glass' : 'root'
        const x = Math.round(44 + r() * 84)
        out.push({ kind, x, depth: 2 + r() * 12, found: 0 })
      }
      return out
    }

    function reset() {
      const r = seeded(day, 'windsand')
      const h = shoreProfile()
      const items = bury(9, r).map((it) => ({ ...it, y: h[it.x] - it.depth }))
      s = {
        t: 0,
        h,
        grass: h.map(() => 0),
        calmFor: h.map(() => 0), // how long each column's sand has been left alone
        logs: [0, 1].map(() => ({ x: 50 + r() * 40, w: 10 + r() * 6, push: 0 })),
        items,
        wind: { x: 70, load: 0, target: null, gathering: false },
        storm: 0, // how many have come
        phase: 'calm',
        phaseT: 0,
        st: stormOf(1),
        water: CALM,
        wave: 0,
        floods: 0,
        flooding: 0, // the forest under water, fading
        floodedThis: false,
        held: 0,
        score: 0,
        found: { petoskey: 0, glass: 0, root: 0 },
        said: '',
        saidT: 0,
        sparkles: [],
        prints: rng() < 0.6 ? { at: 25 + rng() * 40, t: -1, x: 0 } : null,
        over: false,
        message: '',
      }
    }
    reset()

    const say = (text, t = 2.5) => {
      s.said = text
      s.saidT = t
    }
    const surface = () => s.water + s.wave
    /** Where the water reaches from the lake: the first column it doesn't cover. */
    const shoreline = () => {
      const top = surface()
      let i = 0
      while (i < W - 1 && s.h[i] < top) i += 1
      return i
    }

    function end() {
      s.over = true
      const f = s.found
      s.message = `The lake came through a third time. ${s.held} storm${s.held === 1 ? '' : 's'} held; ${f.petoskey} Petoskey stones, ${f.glass} bits of glass, ${f.root} roots.`
      finish({ score: s.score, keepsake: { score: s.score, petoskey: f.petoskey }, message: s.message })
    }

    function gather(dt) {
      const w = s.wind
      const c = Math.round(w.x)
      const room = CAPACITY - w.load
      if (room <= 0) return
      let want = Math.min(room, GATHER * dt)
      const dry = []
      for (let i = c - REACH; i <= c + REACH; i += 1) if (i >= 0 && i < W && s.h[i] > s.water + 0.5 && s.h[i] > 1) dry.push(i)
      if (!dry.length) return
      const each = want / dry.length
      for (const i of dry) {
        const take = Math.min(each, s.h[i] - Math.max(1, s.water + 0.5))
        if (take <= 0) continue
        s.h[i] -= take
        w.load += take
        s.grass[i] = 0 // torn up
        s.calmFor[i] = 0
      }
    }

    function drop(amount, at) {
      // it falls in a narrow heap, then slumps
      const c = Math.round(at)
      const spread = [0.15, 0.2, 0.3, 0.2, 0.15]
      spread.forEach((f, k) => {
        const i = clamp(c - 2 + k, 0, W - 1)
        s.h[i] += amount * f
        s.calmFor[i] = 0
      })
    }

    function uncover(dt) {
      for (const it of s.items) {
        if (it.found) continue
        if (s.h[it.x] <= it.y + 0.5 && s.h[it.x] > s.water) {
          it.found = 1
          s.score += KINDS[it.kind].points
          s.found[it.kind] += 1
          for (let k = 0; k < 6; k += 1) s.sparkles.push({ x: it.x + (rng() - 0.5) * 6, y: it.y + rng() * 4, t: 0 })
          sound.chime(note(it.kind === 'petoskey' ? 6 : it.kind === 'glass' ? 4 : 2), { volume: 0.05, duration: 0.4 })
        }
      }
      for (const it of s.items) if (it.found) it.found += dt
      s.items = s.items.filter((it) => !it.found || it.found < 1.6)
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.phaseT += dt
        s.saidT = Math.max(0, s.saidT - dt)
        const w = s.wind

        // the wind: arrows, a finger held (and gathering), or a tap to glide there
        const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null
        if (tap) w.target = tap.x
        let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (dir) w.target = null
        else if (input.touching && input.pointer) dir = Math.abs(input.pointer.x - w.x) > 2 ? Math.sign(input.pointer.x - w.x) : 0
        else if (w.target != null) {
          dir = Math.abs(w.target - w.x) > 2 ? Math.sign(w.target - w.x) : 0
          if (!dir) w.target = null
        }
        w.x = clamp(w.x + dir * MOVE * dt, 2, W - 3)
        const gathering = !!input.held
        if (gathering) gather(dt)
        else if (w.load > 0) {
          drop(w.load, w.x)
          w.load = 0
          sound.play('leaf', { volume: 0.15, rate: 0.7 })
        }
        w.gathering = gathering
        if (w.load > 0) {
          // a little sifts out as you carry it, and more where driftwood catches it
          let sift = w.load * SIFT * dt
          const log = s.logs.find((l) => Math.abs(l.x - w.x) < l.w / 2 + 2)
          if (log) sift += w.load * 0.25 * dt
          w.load -= sift
          drop(sift, log ? log.x + dir * (log.w / 2 + 1) : w.x) // in the shelter behind the log
        }

        // the weather
        if (s.phase === 'calm') {
          s.water = CALM
          s.wave = Math.max(0, Math.sin(s.t * 1.3)) * 0.6
          if (s.phaseT > s.st.calm - 6 && s.phaseT - dt <= s.st.calm - 6) say('A storm is coming in off the lake.', 4)
          if (s.phaseT >= s.st.calm) {
            s.phase = 'storm'
            s.phaseT = 0
            s.storm += 1
            s.floodedThis = false
            sound.play('knock', { volume: 0.2, rate: 0.5 })
          }
          // the lake washes sand back up the beach, and brings new sand too
          const edge = shoreline()
          for (let i = Math.max(DEEP, edge - 24); i < edge; i += 1) {
            const move = Math.min(0.25 * dt, Math.max(0, s.h[i] - 2))
            s.h[i] -= move
            s.h[Math.min(W - 1, edge + 1)] += move
          }
          for (let i = edge + 2; i <= edge + 11 && i < FOREST; i += 1) s.h[i] += (SUPPLY / 10) * dt
        } else {
          const st = s.st
          s.water = surgeAt(st, s.phaseT)
          s.wave = Math.max(0, Math.sin(s.t * 2.4)) * st.waves * clamp((s.water - CALM) / (st.surge - CALM), 0, 1)
          // the waves bite at the dune's face, and carry the sand out into the lake
          const top = surface()
          const edge = shoreline()
          for (let i = edge; i < W && s.h[i] < top + st.waves; i += 1) {
            const bite = Math.min(s.h[i] - 1, st.bite * (1 - 0.7 * s.grass[i]) * dt)
            if (bite <= 0) continue
            s.h[i] -= bite
            s.grass[i] *= 1 - dt
            const to = clamp(edge - 4 - Math.floor(rng() * 12), DEEP, W - 1)
            s.h[to] += bite
          }
          // over the top, and into the forest
          let crest = 0
          for (let i = edge; i < FOREST; i += 1) crest = Math.max(crest, s.h[i])
          if (edge >= FOREST || top > crest) {
            if (!s.floodedThis) {
              s.floodedThis = true
              s.floods += 1
              say('The lake is over the dune!', 3)
              sound.play('knock', { volume: 0.4, rate: 0.4 })
            }
            s.flooding = 1
            // the water pouring over drags sand down the back of the dune
            let ci = Math.min(edge, FOREST - 1)
            for (let i = ci; i < FOREST; i += 1) if (s.h[i] > s.h[ci]) ci = i
            const take = Math.max(0, Math.min(0.8 * dt, s.h[ci] - 1))
            s.h[ci] -= take
            s.h[Math.min(W - 1, ci + 3)] += take
          }
          // storms push the driftwood about
          for (const l of s.logs) if (s.h[Math.round(clamp(l.x, 0, W - 1))] < top) l.x = clamp(l.x + 4 * dt, 0, FOREST - 4)
          if (s.phaseT >= st.length) {
            if (!s.floodedThis) {
              s.held += 1
              s.score += 100 * s.storm
              say('The dune held.', 3)
              sound.chime(note(7), { volume: 0.06, duration: 1 })
            } else say(s.floods >= FLOODS ? '' : 'The lake got through to the forest.', 3)
            if (s.floods >= FLOODS) return end()
            s.phase = 'calm'
            s.phaseT = 0
            s.st = stormOf(s.storm + 1)
            // the storm turned the sand over: a few new things buried
            s.items.push(...bury(3).map((it) => ({ ...it, y: s.h[it.x] - it.depth })))
          }
        }
        s.flooding = Math.max(0, s.flooding - dt * (s.phase === 'calm' ? 0.12 : 0))

        // sand slumps (and what slides into the deep water is gone); beach grass sprouts where sand is left alone
        settle(s.h, { grass: s.grass, logs: s.logs })
        for (let i = 0; i < DEEP; i += 1) s.h[i] = Math.min(s.h[i], 4 + i * 0.25)
        for (let i = 0; i < W; i += 1) {
          s.calmFor[i] += dt
          if (s.h[i] > CALM + 2 && s.calmFor[i] > 3 && i < FOREST) s.grass[i] = Math.min(1, s.grass[i] + dt / 6)
        }
        uncover(dt)
        s.sparkles = s.sparkles.filter((p) => (p.t += dt) < 0.8)

        // the haunting: footprints going into the dune, then filled in
        const p = s.prints
        if (p && p.t < 0 && s.t > p.at && s.phase === 'calm') {
          let ci = 60
          for (let i = 60; i < FOREST; i += 1) if (s.h[i] > s.h[ci]) ci = i
          p.x = ci
          p.t = 0
        }
        if (p && p.t >= 0) p.t += dt
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // storm clouds, darkening as one comes
        const dark = s.phase === 'storm' ? 1 : clamp((s.phaseT - (s.st.calm - 8)) / 8, 0, 1)
        if (dark > 0) for (let k = 0; k < 6; k += 1) glow(g, ((k * 37 + time * 6) % 200) - 20, 10 + (k % 3) * 6, 22, [20, 24, 32], 0.5 * dark)
        // the ghost forest: silver trees on the low ground behind the dune
        for (let k = 0; k < 6; k += 1) {
          const x = FOREST + 4 + k * 4 + (k % 2)
          const top = GROUND - s.h[Math.min(W - 1, x)] - 30 + (k % 3) * 6
          px(g, x, top, '#b8bcc0', 1, GROUND - s.h[Math.min(W - 1, x)] - top)
          px(g, x - 2, top + 6 + (k % 2) * 3, '#a8acb0', 2, 1)
          px(g, x + 1, top + 10, '#a8acb0', 2, 1)
        }
        // the sand, column by column, with its grass
        for (let i = 0; i < W; i += 1) {
          const top = GROUND - s.h[i]
          px(g, i, top, '#d8c49a', 1, 1)
          px(g, i, top + 1, (i * 7 + Math.floor(top)) % 5 ? '#b8a07a' : '#a8906a', 1, H - top)
          if (s.grass[i] > 0.15 && i % 2 === 0) px(g, i, top - Math.round(s.grass[i] * 3), s.grass[i] > 0.6 ? '#7a9a48' : '#9aaa60', 1, Math.round(s.grass[i] * 3))
        }
        // buried things, showing as the sand comes off them
        for (const it of s.items) {
          const depth = s.h[it.x] - it.y
          const y = GROUND - it.y
          if (depth > 2.5 && !it.found) continue
          g.globalAlpha = it.found ? clamp(1.6 - it.found, 0, 1) : clamp(1 - depth / 2.5, 0.25, 1)
          const c = KINDS[it.kind].color
          if (it.kind === 'petoskey') {
            px(g, it.x - 2, y - 2, c, 5, 3)
            px(g, it.x - 1, y - 1, '#5a5650')
            px(g, it.x + 1, y - 2, '#5a5650')
          } else if (it.kind === 'glass') {
            px(g, it.x - 1, y - 2, c, 3, 2)
            px(g, it.x, y - 2, '#c8f0e8')
          } else for (let d = -3; d <= 3; d += 1) px(g, it.x + d, y - 1 + Math.round(Math.sin(d * 0.9)), c)
          g.globalAlpha = 1
        }
        for (const p of s.sparkles) px(g, p.x, GROUND - p.y - p.t * 10, `rgba(255,245,210,${(1 - p.t / 0.8).toFixed(2)})`)
        // driftwood
        for (const l of s.logs) {
          const y = GROUND - s.h[Math.round(clamp(l.x, 0, W - 1))]
          px(g, l.x - l.w / 2, y - 3, '#6a5238', l.w, 3)
          px(g, l.x - l.w / 2, y - 3, '#8a7050', l.w, 1)
          px(g, l.x + l.w / 2 - 1, y - 3, '#4a3828', 1, 3)
        }
        // the haunting
        const p = s.prints
        if (p && p.t >= 0 && p.t < 3) {
          g.globalAlpha = p.t < 2 ? 0.8 : 0.8 * (3 - p.t)
          for (let k = 0; k < 6; k += 1) {
            const x = p.x - 22 + k * 4
            px(g, x, GROUND - s.h[x] + (k % 2), '#6a5a3e', 2, 1)
          }
          g.globalAlpha = 1
        }
        // the lake, and in a flood the water in the forest
        const top = surface()
        const edge = shoreline()
        for (let i = 0; i < edge; i += 1) {
          const y = GROUND - (s.water + s.wave * Math.max(0, Math.sin(i * 0.25 - time * 4)))
          const bed = GROUND - s.h[i]
          px(g, i, y, s.phase === 'storm' ? '#c8d4dc' : '#8aa0b0', 1, 1)
          px(g, i, y + 1, 'rgba(40,64,84,0.85)', 1, Math.max(0, bed - y - 1))
        }
        if (s.flooding > 0) {
          const level = Math.max(...s.h.slice(FOREST)) + 3
          for (let i = FOREST - 10; i < W; i += 1) {
            const bed = GROUND - s.h[i]
            const y = GROUND - level
            if (bed > y) px(g, i, y, `rgba(50,80,104,${(0.75 * s.flooding).toFixed(2)})`, 1, bed - y)
          }
        }
        // you, the wind: a swirl over the sand, sandier the more you carry
        const w = s.wind
        const ground = GROUND - s.h[Math.round(w.x)]
        for (let k = 0; k < 7; k += 1) {
          const a = time * 6 + (k / 7) * TAU
          const r = 4 + (k % 3)
          px(g, w.x + Math.cos(a) * r, ground - 9 + Math.sin(a) * r * 0.6, 'rgba(235,240,245,0.55)', 2, 1)
        }
        const grains = Math.round((w.load / CAPACITY) * 14)
        for (let k = 0; k < grains; k += 1) {
          const a = time * 7 + k * 1.9
          px(g, w.x + Math.cos(a) * (2 + (k % 4)), ground - 9 + Math.sin(a) * 2.5, '#d8c49a')
        }
        if (w.gathering) for (let k = 0; k < 4; k += 1) px(g, w.x - 4 + k * 3, ground - 1 - ((time * 20 + k * 3) % 6), 'rgba(216,196,154,0.8)')
        // floods so far, and the calm left before the next storm
        for (let k = 0; k < FLOODS; k += 1) px(g, 4 + k * 5, 4, k < s.floods ? '#3a5068' : '#d8c49a', 3, 3)
        if (s.phase === 'calm') {
          px(g, W - 44, 4, '#3a3428', 40, 2)
          px(g, W - 44, 4, '#f0e8d8', Math.round(40 * clamp(1 - s.phaseT / s.st.calm, 0, 1)), 2)
        }
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over
          ? s.message
          : s.saidT
            ? s.said
            : s.phase === 'storm'
              ? `Storm ${s.storm}: the surge is coming in.`
              : s.wind.load > 0
                ? 'Let go to drop the sand.'
                : `Build the dune · ${s.held} storm${s.held === 1 ? '' : 's'} held`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('lapping')
      },
    }
  },

  /** The keepsake: a Petoskey stone, its six-sided pattern drawn from your score. */
  drawKeepsake(g, { score = 0 }, w, h) {
    const r = seeded('petoskey', score)
    const cx = w / 2
    const cy = h / 2
    const off = Math.floor(r() * 6) // each score its own stone
    for (let y = -16; y <= 16; y += 1) {
      for (let x = -24; x <= 24; x += 1) {
        if ((x / 24) ** 2 + (y / 16) ** 2 > 1) continue
        // hexagonal cells, each with a dark eye
        const xx = x + off
        const q = Math.round(xx / 6)
        const rr = Math.round((y - (q % 2) * 3) / 6)
        const ex = xx - q * 6
        const ey = y - (q % 2) * 3 - rr * 6
        const d = Math.hypot(ex, ey)
        g.fillStyle = d < 1.2 ? '#3a3630' : d > 2.6 ? '#6a6458' : '#9a9282'
        g.fillRect(cx + x, cy + y, 1, 1)
      }
    }
  },
}
