/**
 * Still Water (The Drowned Wood). Fishing from the beaver dam among the drowned trees, seen in a
 * cross-section of the pond: the sky and the grey trunks above, the dark water and the fish below.
 *
 *   1. Cast: hold to swing the rod back, let go to cast. Further out is deeper, with bigger fish,
 *      and more of the drowned trees' branches in the way. ↑ ↓ raise and lower the bait.
 *   2. Wait: nibbles twitch the bobber; a real bite pulls it under. Strike then (Space or tap).
 *      Strike at a nibble and the fish is gone.
 *   3. Play the fish: hold to reel, and ease off before the line's strain snaps it. Raise or lower
 *      the rod (↑ ↓) to keep the fish clear of the drowned branches, or it wraps the line round one.
 *
 * Each kind fights its own way, and some come only at certain hours. Every fish goes back. A session
 * lasts until your lantern burns down; your score is the biggest fish you landed.
 *
 * Together: tonight's biggest fish here, as a length, with no name.
 * The haunting: the heron that never moves is still standing in the shallows when you land your
 * biggest of the night. Look again and it has one too, the same size.
 */
import { banded, canvas, clamp, glow, note, paint, px, seeded, timeOfDay } from './kit.js'

const W = 160
const H = 120
const SURFACE = 50
const DAM = 26 // the dam's edge
const LANTERN = 150 // seconds of light for a session
const GUIDE_KEY = 'shadedwoods.fishing.guide'

/** The kinds, by depth (0 the surface, 1 the bottom) and hour. len in inches. */
export const FISH = [
  { name: 'bluegill', len: [5, 9], strength: 0.3, depth: [0, 0.5], hours: 'any', weight: 28, color: '#4e7064', belly: '#c89a4a', nibbles: [2, 3] },
  { name: 'pumpkinseed', len: [4, 8], strength: 0.28, depth: [0, 0.4], hours: 'any', weight: 20, color: '#5e7042', belly: '#d8a040', nibbles: [2, 3] },
  { name: 'yellow perch', len: [6, 12], strength: 0.42, depth: [0.2, 0.9], hours: 'any', weight: 22, color: '#7a7a34', belly: '#d8c870', bars: true, nibbles: [1, 2] },
  { name: 'largemouth bass', len: [10, 20], strength: 0.68, depth: [0.15, 0.7], hours: 'dusk', weight: 12, color: '#435234', belly: '#a8b080', nibbles: [0, 1] },
  { name: 'brown bullhead', len: [8, 14], strength: 0.5, depth: [0.55, 1], hours: 'night', weight: 16, color: '#443424', belly: '#8a7a5a', nibbles: [1, 3] },
  { name: 'northern pike', len: [18, 36], strength: 0.88, depth: [0.3, 0.9], hours: 'any', weight: 6, color: '#46623a', belly: '#c8d0a0', spots: true, nibbles: [0, 0] },
  { name: 'muskellunge', len: [30, 48], strength: 1.0, depth: [0.55, 1], hours: 'any', weight: 0.4, color: '#62623e', belly: '#d0c8a0', bars: true, nibbles: [0, 1] },
]

/** The pond's floor: shallow by the dam and the far bank, deep in the middle. */
export const bottomAt = (x) => SURFACE + 14 + 50 * Math.sin(Math.PI * clamp((x - DAM) / (W - DAM), 0, 1))

/** Today's drowned trees, the same for everyone: their x, and their branches under the water. */
export function drownedTrees(day) {
  const r = seeded(day, 'still-water')
  const trees = []
  let x = 44 + r() * 10
  while (x < W - 14) {
    const bottom = bottomAt(x)
    const branches = Array.from({ length: 2 + Math.floor(r() * 2) }, () => ({ y: SURFACE + 8 + r() * (bottom - SURFACE - 14), dir: r() < 0.5 ? -1 : 1, len: 4 + Math.floor(r() * 5) }))
    trees.push({ x: Math.round(x), branches, top: 10 + Math.floor(r() * 16) })
    x += 22 + r() * 16
  }
  return trees
}

function readGuide(storage) {
  try {
    return JSON.parse(storage?.getItem(GUIDE_KEY) || '{}')
  } catch {
    return {}
  }
}

function fishSprite(kind, len) {
  const L = Math.round(clamp(5 + len * 0.42, 6, 26))
  const h = Math.max(3, Math.round(L * (kind.name === 'northern pike' || kind.name === 'muskellunge' ? 0.22 : 0.38)))
  return canvas(L + 4, h + 2, (g) => {
    for (let x = 0; x < L; x += 1) {
      const u = x / L
      const half = Math.max(1, Math.round((h / 2) * Math.sin(Math.PI * clamp(u * 1.05, 0, 1))))
      for (let y = -half; y <= half; y += 1) {
        let c = y > half * 0.3 ? kind.belly : kind.color
        if (kind.bars && x % 4 === 0 && y < half * 0.3) c = '#2a2a1a'
        if (kind.spots && (x * 3 + y * 5) % 7 === 0) c = '#c8d8a0'
        g.fillStyle = c
        g.fillRect(x + 4, Math.round(h / 2) + y + 1, 1, 1)
      }
    }
    // the tail, and an eye
    g.fillStyle = kind.color
    g.fillRect(1, Math.round(h / 2) - 1, 3, 1)
    g.fillRect(0, Math.round(h / 2) - 2, 2, 1)
    g.fillRect(0, Math.round(h / 2) + 2, 2, 1)
    g.fillRect(1, Math.round(h / 2) + 3, 3, 1)
    g.fillStyle = '#f0ecd8'
    g.fillRect(L + 1, Math.round(h / 2), 1, 1)
  })
}

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y < SURFACE) {
      const star = (x * 37 + y * 13) % 191 === 0
      if (star && y < 30) return [190, 196, 214]
      // the far bank's treeline
      const bank = 38 - Math.abs(Math.sin(x * 0.21) * 4 + Math.sin(x * 0.07) * 3)
      if (y > bank) return banded([[0, '#0b100e'], [1, '#060908']], (y - bank) / 12, x, y)
      return banded([[0, '#06070f'], [1, '#141a2c']], y / SURFACE, x, y)
    }
    if (y >= bottomAt(x)) return banded([[0, '#1a1712'], [1, '#0e0c0a']], (y - bottomAt(x)) / 10, x, y)
    return banded([[0, '#0f2430'], [0.6, '#0a1820'], [1, '#050c10']], (y - SURFACE) / 64, x, y, { spread: 0.15 })
  })
}

export const STILL_WATER = {
  id: 'fishing',
  title: 'Still Water',
  size: [W, H],
  controls: 'dirs',
  help: 'Hold Space (or press) to swing, let go to cast · strike when the bobber goes under · hold to reel, ease off before it snaps · ↑↓ rod',
  fieldNote: 'Muskellunge are called the fish of ten thousand casts.',
  sounds: ['lapping', 'splash', 'skip', 'throw'],
  /** Scores are the biggest fish's length in tenths of an inch. */
  showScore: (n) => (n ? `${Math.round(n) / 10} in` : '—'),

  create({ sound, finish, day = 'today', storage, now = () => Date.now(), dayLight, rng = Math.random }) {
    const trees = drownedTrees(day)
    const back = backdrop()
    const sprites = new Map()
    const spriteOf = (kind, len) => {
      const k = `${kind.name}:${Math.round(len)}`
      if (!sprites.has(k)) sprites.set(k, fishSprite(kind, len))
      return sprites.get(k)
    }
    let s
    sound.loop('lapping', { volume: 0.28 })

    function reset() {
      s = {
        oil: LANTERN,
        phase: 'ready', // ready | cast | waiting | fight | landed | lost | over
        phaseT: 0,
        power: 0,
        swinging: false,
        lure: null, // {x, y, flight}
        fish: [],
        spawnT: 1.5,
        hooked: null,
        tension: 0,
        slackT: 0,
        rod: 0, // -1 up … 1 down
        caught: [],
        biggest: null,
        heron: null, // the haunting: {len, t}
        message: '',
        jig: 0,
      }
    }
    reset()

    const hour = () => timeOfDay(now, dayLight)

    function chooseKind(depthFrac) {
      const h = hour()
      const options = FISH.map((k) => {
        if (depthFrac < k.depth[0] - 0.1 || depthFrac > k.depth[1] + 0.1) return 0
        if (k.hours === 'night' && h !== 'night') return 0
        if (k.hours === 'dusk') return k.weight * (h === 'day' ? 0.5 : 2)
        return k.weight
      })
      const total = options.reduce((a, b) => a + b, 0)
      if (!total) return FISH[0]
      let u = rng() * total
      for (let i = 0; i < FISH.length; i += 1) if ((u -= options[i]) <= 0) return FISH[i]
      return FISH[0]
    }

    function spawnFish() {
      if (!s.lure || s.fish.length >= 3) return
      const depthFrac = (s.lure.y - SURFACE) / (bottomAt(s.lure.x) - SURFACE)
      const kind = chooseKind(depthFrac + (rng() - 0.5) * 0.2)
      // it comes out of the murk a little way off, at about the bait's depth
      const side = s.lure.x > W - 40 ? -1 : s.lure.x < DAM + 40 ? 1 : rng() < 0.5 ? -1 : 1
      const x = clamp(s.lure.x + side * (24 + rng() * 22), DAM + 8, W - 4)
      const y = clamp(s.lure.y + (rng() - 0.5) * 22, SURFACE + 4, bottomAt(x) - 3)
      const len = kind.len[0] + (kind.len[1] - kind.len[0]) * rng() ** 1.6
      s.fish.push({ kind, len, x, y, vx: -side * (4 + rng() * 5), state: 'swim', t: 0, curious: rng() < 0.75, nibblesLeft: kind.nibbles[0] + Math.floor(rng() * (kind.nibbles[1] - kind.nibbles[0] + 1)), dip: 0 })
    }

    function lose(why) {
      s.phase = 'lost'
      s.phaseT = 0
      s.hooked = null
      s.lure = null
      s.fish = []
      s.message = why
    }

    function land() {
      const f = s.hooked
      const len = Math.round(f.len * 10) / 10
      s.caught.push({ name: f.kind.name, len })
      const best = !s.biggest || len > s.biggest.len
      if (best) s.biggest = { name: f.kind.name, len }
      // into the field guide (kept on this device)
      const guide = readGuide(storage)
      guide[f.kind.name] = Math.max(guide[f.kind.name] || 0, len)
      try {
        storage?.setItem(GUIDE_KEY, JSON.stringify(guide))
      } catch {
        // fine
      }
      s.message = `A ${len}-inch ${f.kind.name}. Back it goes.`
      s.phase = 'landed'
      s.phaseT = 0
      s.landedFish = { kind: f.kind, len }
      s.hooked = null
      s.lure = null
      s.fish = []
      sound.play('splash', { volume: 0.5 })
      ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + Math.min(5, Math.floor(len / 8))), { volume: 0.06, duration: 0.8, delay: i * 0.1 }))
      // the haunting: the heron has one too, the same size
      if (best && len >= 12) s.heron = { len, kind: f.kind, t: 0 }
    }

    function end() {
      s.phase = 'over'
      const score = s.biggest ? Math.round(s.biggest.len * 10) : 0
      s.message = s.biggest ? `The lantern's out. Your biggest: a ${s.biggest.len}-inch ${s.biggest.name}.` : "The lantern's out. Nothing tonight."
      finish({ score, keepsake: { guide: readGuide(storage), biggest: s.biggest }, message: s.message })
    }

    return {
      update(dt, input) {
        if (s.phase === 'over') return
        let steer = (input.down ? 1 : 0) - (input.up ? 1 : 0)
        if (input.pointer?.active && input.pointer.y > SURFACE) steer = clamp((input.pointer.y - (SURFACE + 30)) / 20, -1, 1)
        const press = input.pressed || input.taps.has('button')
        const held = input.held

        if (s.phase !== 'landed') s.oil -= dt
        if (s.oil <= 0) return end()
        s.phaseT += dt
        if (s.heron && (s.heron.t += dt) > 5) s.heron = null

        if (s.phase === 'landed' || s.phase === 'lost') {
          if (s.phaseT > 2.4 || (press && s.phaseT > 0.6)) {
            s.phase = 'ready'
            s.phaseT = 0
            s.message = ''
          }
          return
        }

        if (s.phase === 'ready') {
          if (held) {
            s.swinging = true
            s.power = 0.5 - 0.5 * Math.cos(s.phaseT * 2.6)
          } else if (s.swinging) {
            s.swinging = false
            const x = DAM + 10 + s.power * (W - DAM - 16)
            s.lure = { x, y: SURFACE, flight: 0, from: { x: 30, y: SURFACE - 18 } }
            s.phase = 'cast'
            s.phaseT = 0
            sound.play('throw', { volume: 0.35 })
          } else {
            s.phaseT = 0
          }
          return
        }

        if (s.phase === 'cast') {
          s.lure.flight = Math.min(1, s.phaseT / 0.6)
          if (s.lure.flight >= 1) {
            sound.play('splash', { volume: 0.25, rate: 1.6 })
            s.lure.y = SURFACE + (bottomAt(s.lure.x) - SURFACE) * 0.5
            s.phase = 'waiting'
            s.phaseT = 0
            s.spawnT = 0.8 + rng() * 1.5
          }
          return
        }

        if (s.phase === 'waiting') {
          const L = s.lure
          L.y = clamp(L.y + steer * 16 * dt, SURFACE + 4, bottomAt(L.x) - 3)
          s.jig = Math.max(0, s.jig - dt)
          if ((s.spawnT -= dt) <= 0) {
            s.spawnT = 1.5 + rng() * 2.5
            spawnFish()
          }
          const biting = s.fish.find((f) => f.state === 'bite')
          if (press) {
            if (biting) {
              s.hooked = { ...biting, x: L.x, y: L.y, run: 0, pull: 0.5, targetY: L.y }
              s.fish = []
              s.phase = 'fight'
              s.phaseT = 0
              s.tension = 0.35
              s.slackT = 0
              s.snag = 0
              sound.play('splash', { volume: 0.3, rate: 1.2 })
              return
            }
            const nibbling = s.fish.find((f) => f.state === 'nibble')
            if (nibbling) {
              nibbling.state = 'flee'
              nibbling.t = 0
              s.message = 'Too soon.'
            } else {
              // a jig: twitch the bait toward you, and maybe draw a fish
              L.x = Math.max(DAM + 6, L.x - 3)
              L.y = Math.max(SURFACE + 4, L.y - 2)
              s.jig = 1.5
              if (L.x <= DAM + 6) {
                s.phase = 'ready'
                s.lure = null
                s.fish = []
                return
              }
            }
          }
          for (let i = s.fish.length - 1; i >= 0; i -= 1) {
            const f = s.fish[i]
            f.t += dt
            f.dip = Math.max(0, f.dip - dt)
            const dx = L.x - f.x
            const dy = L.y - f.y
            const range = 30 + (s.jig > 0 ? 14 : 0)
            if (f.state === 'swim') {
              f.x += f.vx * dt
              f.y = Math.min(f.y, bottomAt(f.x) - 3)
              if ((f.x < DAM + 6 && f.vx < 0) || (f.x > W - 4 && f.vx > 0)) f.vx = -f.vx
              if (f.curious && Math.abs(dx) < range && Math.abs(dy) < 14) f.state = 'come'
              if (f.t > 12) {
                f.state = 'flee'
                f.t = 0
              }
            } else if (f.state === 'come') {
              const d = Math.hypot(dx, dy) || 1
              f.x += (dx / d) * 9 * dt
              f.y += (dy / d) * 9 * dt
              if (d < 3) {
                f.state = f.nibblesLeft > 0 ? 'nibble' : 'bite'
                f.t = 0
                f.next = 0.5 + rng() * 0.6
              }
            } else if (f.state === 'nibble') {
              if (f.t > f.next) {
                f.nibblesLeft -= 1
                f.dip = 0.15
                f.t = 0
                f.next = 0.5 + rng() * 0.7
                sound.play('skip', { volume: 0.06, rate: 2 })
                if (f.nibblesLeft <= 0) f.state = 'bite'
              }
            } else if (f.state === 'bite') {
              f.dip = 1
              if (f.t > 0.75) {
                // it took the bait, and went
                f.state = 'flee'
                s.message = 'It took the bait. Cast again.'
                s.phase = 'ready'
                s.lure = null
                s.fish = []
                return
              }
            } else if (f.state === 'flee') {
              // back into the murk
              f.x += 24 * dt
              f.y = Math.min(f.y + 6 * dt, bottomAt(f.x) - 3)
              if (f.t > 1 || f.x > W + 10) s.fish.splice(i, 1)
            }
          }
          return
        }

        if (s.phase === 'fight') {
          const f = s.hooked
          const k = f.kind
          // the fish runs, and rests, and runs again
          f.run -= dt
          if (f.run <= 0) {
            const running = f.pull < 0.4
            f.pull = running ? (0.55 + rng() * 0.45) * k.strength : 0.12 * k.strength
            f.run = running ? 0.8 + rng() * 1.4 : 0.6 + rng() * 1.2
            if (running) f.targetY = clamp(f.y + (rng() - 0.45) * 30, SURFACE + 4, bottomAt(f.x) - 3)
          }
          s.tension = clamp(s.tension + dt * (held ? 0.35 + f.pull * 0.9 : -0.9 + f.pull * 0.3), 0, 1.2)
          if (s.tension >= 1) return lose('The line snapped.')
          s.slackT = s.tension < 0.06 ? s.slackT + dt : 0
          if (s.slackT > 2) return lose('It threw the hook.')
          if (held && s.tension < 0.97) f.x -= 26 * (1 - f.pull * 0.6) * dt
          else if (!held) f.x += f.pull * 10 * dt
          f.x = Math.min(W - 4, f.x)
          // you steer it with the rod: up brings it shallower, down sends it deeper
          s.rod = steer
          const want = clamp(f.targetY + s.rod * 18, SURFACE + 3, bottomAt(f.x) - 2)
          f.y += (want - f.y) * 1.6 * dt
          // brushing a drowned branch starts it wrapping the line round; steer it off in time
          s.snagged = null
          for (const t of trees) {
            for (const b of t.branches) {
              const bx = t.x + (b.dir * (b.len + 1)) / 2
              if (Math.abs(f.x - bx) < b.len / 2 + 1 && Math.abs(f.y - b.y) < 2.5) s.snagged = b
            }
          }
          s.snag = s.snagged ? s.snag + dt : Math.max(0, s.snag - dt * 0.5)
          if (s.snag > 0.7) return lose('It wrapped the line round a drowned branch.')
          if (f.x <= DAM + 4) land()
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        // the lantern's light on the water by the dam
        glow(g, DAM + 4, SURFACE, 18, [255, 200, 120], 0.45)
        for (let i = 0; i < 8; i += 1) px(g, DAM + 2 + ((i * 7 + Math.floor(time * 2)) % 30), SURFACE + 1 + (i % 3), 'rgba(255,210,140,0.35)', 2, 1)
        // the drowned trees: grey trunks standing up out of the water, their branches below
        for (const t of trees) {
          px(g, t.x, t.top, '#6a6e74', 1, bottomAt(t.x) - t.top)
          px(g, t.x + 1, t.top + 2, '#43464c', 1, bottomAt(t.x) - t.top - 2)
          px(g, t.x - 4, t.top + 6, '#6a6e74', 4, 1)
          px(g, t.x + 2, t.top + 10, '#6a6e74', 4, 1)
          for (const b of t.branches) {
            const x0 = b.dir > 0 ? t.x + 1 : t.x - b.len
            px(g, x0, b.y, '#3e4a4c', b.len, 1)
            px(g, b.dir > 0 ? t.x + b.len : t.x - b.len, b.y - 1, '#3e4a4c')
          }
        }
        // ripples on the surface
        for (let x = DAM; x < W; x += 6) px(g, x + Math.round(Math.sin(time + x) * 2), SURFACE, 'rgba(140,170,200,0.35)', 3, 1)
        // the heron, in the shallows by the far bank (with a fish of its own, for a moment)
        const hx = W - 10
        px(g, hx, SURFACE - 4, '#56606c', 1, 8)
        px(g, hx + 2, SURFACE - 4, '#56606c', 1, 8)
        px(g, hx - 1, SURFACE - 10, '#848c98', 5, 6)
        px(g, hx + 2, SURFACE - 14, '#b2bac4', 1, 4)
        px(g, hx + 1, SURFACE - 15, '#b2bac4', 2, 1)
        px(g, hx - 1, SURFACE - 15, '#b8a060', 2, 1)
        if (s.heron) {
          const img = spriteOf(s.heron.kind, s.heron.len)
          g.globalAlpha = Math.min(1, (5 - s.heron.t) * 2)
          g.drawImage(img, hx - img.width - 1, SURFACE - 17)
          g.globalAlpha = 1
        }
        // a fish sprite faces right; flip it to face left
        const drawFish = (img, x, y, faceLeft, alpha = 1) => {
          g.save()
          g.globalAlpha = alpha
          g.translate(Math.round(x), Math.round(y))
          if (faceLeft) g.scale(-1, 1)
          g.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2))
          g.restore()
        }
        // fish under the water
        for (const f of s.fish) {
          const toward = f.state === 'come' || f.state === 'nibble' || f.state === 'bite' ? (s.lure ? s.lure.x < f.x : true) : f.vx < 0
          const fade = f.state === 'flee' ? 1 - f.t : f.state === 'swim' ? Math.min(1, f.t / 0.6) : 1
          drawFish(spriteOf(f.kind, f.len), f.x, f.y, f.state === 'flee' ? false : toward, 0.75 * clamp(fade, 0, 1))
        }
        // the dam, and you on it with your rod
        for (let y = SURFACE - 6; y < SURFACE + 14; y += 1) {
          for (let x = 0; x < DAM + 4 - Math.max(0, y - SURFACE) * 0.3; x += 1) px(g, x, y, (x * 7 + y * 3) % 5 ? '#2a2018' : '#3a2a1c')
        }
        px(g, 10, SURFACE - 16, '#cfc6b4', 4, 10)
        px(g, 10, SURFACE - 17, '#e0d8c8', 3, 1)
        px(g, 4, SURFACE - 9, '#4d3a47', 3, 1)
        px(g, 4, SURFACE - 8, '#ffd99a', 3, 3) // the lantern on the dam, burning down
        glow(g, 5, SURFACE - 7, 4 + (s.oil / LANTERN) * 6, [255, 200, 120], 0.6)
        const bend = s.phase === 'fight' ? s.tension * 8 : 0
        const swing = s.swinging ? s.power : 0
        const tip = { x: 34 - swing * 22, y: SURFACE - 26 + swing * 4 + bend }
        for (let i = 0; i <= 40; i += 1) {
          const u = i / 40
          px(g, 14 + (tip.x - 14) * u, SURFACE - 14 + (tip.y - (SURFACE - 14)) * u + bend * u * u * 1.5, u < 0.3 ? '#5a3d22' : '#a07a4a', 1, u < 0.3 ? 2 : 1)
        }
        // the line, the bobber, the bait
        let end = null
        if (s.lure && s.phase === 'cast') {
          const u = s.lure.flight
          end = { x: tip.x + (s.lure.x - tip.x) * u, y: tip.y + (SURFACE - tip.y) * u - Math.sin(u * Math.PI) * 26 }
        } else if (s.lure) end = { x: s.lure.x, y: SURFACE }
        else if (s.phase === 'fight') end = { x: s.hooked.x, y: s.hooked.y }
        if (end) {
          const n = Math.max(Math.abs(end.x - tip.x), Math.abs(end.y - tip.y), 1)
          const sag = s.phase === 'fight' ? (1 - s.tension) * 6 : 4
          for (let i = 0; i <= n; i += 2) {
            const u = i / n
            px(g, tip.x + (end.x - tip.x) * u, tip.y + (end.y - tip.y) * u + Math.sin(u * Math.PI) * sag, 'rgba(220,220,230,0.5)')
          }
        }
        if (s.lure && s.phase === 'waiting') {
          const dip = s.fish.reduce((m, f) => Math.max(m, f.dip >= 1 ? 4 : f.dip > 0 ? 1 : 0), 0)
          px(g, s.lure.x, SURFACE - 2 + dip, '#e04030', 2, 2) // the bobber
          px(g, s.lure.x, SURFACE - 3 + dip, '#f0ece0', 2, 1)
          for (let y = SURFACE + 1; y < s.lure.y; y += 2) px(g, s.lure.x, y, 'rgba(200,200,210,0.3)')
          px(g, s.lure.x, s.lure.y, '#c8a060')
        }
        if (s.phase === 'fight') {
          const f = s.hooked
          const img = spriteOf(f.kind, f.len)
          const thrash = Math.sin(time * 18) * (f.pull > 0.3 ? 1 : 0.3)
          drawFish(img, f.x, f.y + thrash, false) // pulling away from you
          if (s.snagged) for (const dx of [-1, 1]) px(g, f.x + dx * 3, f.y - 3, Math.floor(time * 10) % 2 ? '#e0a040' : '#e05030')
          // the strain on the line
          px(g, W - 36, 4, '#1a1410', 32, 3)
          px(g, W - 36, 4, s.tension > 0.8 ? '#e05030' : s.tension > 0.55 ? '#e0a040' : '#8ab080', Math.round(32 * clamp(s.tension, 0, 1)), 3)
        }
        if (s.swinging) {
          px(g, 4, 4, '#1a1410', 32, 3)
          px(g, 4, 4, '#ffd99a', Math.round(32 * s.power), 3)
        }
        if (s.phase === 'landed') {
          // your catch, held up for a moment before it goes back
          const img = spriteOf(s.landedFish.kind, s.landedFish.len)
          glow(g, 80, 30, 14, [255, 220, 160], 0.4)
          g.drawImage(img, Math.round(80 - img.width / 2), Math.round(30 - img.height / 2))
        }
        // the lantern's oil
        px(g, 4, H - 5, '#1a1410', 40, 2)
        px(g, 4, H - 5, '#ffd99a', Math.round(40 * clamp(s.oil / LANTERN, 0, 1)), 2)
      },

      status: () => ({
        score: s.biggest ? Math.round(s.biggest.len * 10) : 0,
        over: s.phase === 'over',
        message:
          s.message && (s.phase === 'landed' || s.phase === 'lost' || s.phase === 'over' || s.message === 'Too soon.' || s.message.startsWith('It took'))
            ? s.message
            : s.phase === 'ready'
              ? 'Hold to swing the rod back, let go to cast.'
              : s.phase === 'waiting'
                ? s.fish.some((f) => f.state === 'bite')
                  ? 'Strike!'
                  : s.fish.some((f) => f.state === 'nibble')
                    ? 'Something’s nibbling…'
                    : 'Wait for the bobber to go under. ↑↓ raise or lower the bait.'
                : s.phase === 'fight'
                  ? s.snagged
                    ? 'It’s going round a branch! ↑↓'
                    : 'Hold to reel · ease off before it snaps · ↑↓ keep it off the branches'
                  : '',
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

  /** The keepsake: a field-guide page, a sketch of each kind you've caught, with the biggest. */
  drawKeepsake(g, { guide = {} }, w, h) {
    FISH.forEach((kind, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = 3 + col * (w / 2)
      const y = 4 + row * 11
      const len = guide[kind.name]
      const img = fishSprite(kind, len ? Math.min(len, 20) : 10)
      if (len) g.drawImage(img, x, y)
      else {
        g.fillStyle = 'rgba(58, 36, 20, 0.25)'
        g.fillRect(x + 4, y + Math.floor(img.height / 2), img.width - 6, 1) // not caught yet: a faint line
      }
    })
  },
}
