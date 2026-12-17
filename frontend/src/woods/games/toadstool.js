/**
 * Toadstool Hop (Dimwater Reach, at night). Twenty-one toadstools stand in the Reach's still pool,
 * each kind its own colour and pattern: four kinds to begin with, and new ones coming up as the rounds
 * go on (gold scaled at round 6, blue speckled at 12, green warted at 20), so fewer stay up each time.
 * You're a small frog. Each round a firefly lands on one kind, and a moment later every other kind
 * sinks: be on one of that kind, or go in with the rest. Three splashes and you're out. The warning
 * gets shorter each round, and the toadstools that sank come back up as other kinds.
 *
 * Played together: everyone in the Reach hops the same rounds on the same toadstools. The rounds run
 * elsewhere (the server, or on this device in the arcade and the offline demo): this draws them,
 * and hops your frog.
 *
 * The haunting: now and then, as the toadstools come back up, there's one frog more than there
 * should be, pale, on a far cap. Then there isn't. Nobody else sees it.
 */
import { shadeColor } from '../../utils/colors.js'
import { banded, canvas, clamp, glow, note, paint, px, seeded } from './kit.js'
import { CELLS, createLocalPond, DIRS, HOP, LIVES, neighbour } from './toadstool-sim.js'

const W = 144
const H = 144
const TOP = 19 // the band along the top
const cx = (c) => 72 + (c - 2) * 25
const cy = (r) => 86 + (r - 2) * 22
const at = (i) => ({ x: cx(CELLS[i][0]), y: cy(CELLS[i][1]) })

export const KIND_NAMES = { red: 'Red spotted', brown: 'Brown ringed', violet: 'Violet striped', pale: 'Pale glowing', gold: 'Gold scaled', blue: 'Blue speckled', green: 'Green warted' }
const LOOKS = {
  red: { cap: '#c4322a', rim: '#7e1a16', light: '#e8564a' },
  brown: { cap: '#8c5a2c', rim: '#5a3818', light: '#b07a42', band: '#d0a462' },
  violet: { cap: '#7a4aaa', rim: '#4a2670', light: '#9c6ccc', stripe: '#4e2a78' },
  pale: { cap: '#e2d8be', rim: '#a89c7e', light: '#f6f0dc', dot: '#5a4e3a' },
  gold: { cap: '#d49a2a', rim: '#8a5a14', light: '#f0c25a', scale: '#7a4e10' },
  blue: { cap: '#3a62a8', rim: '#1e3a6e', light: '#6a90d0', speck: '#d4e4f6' },
  green: { cap: '#4a8a4e', rim: '#2a5a30', light: '#76b47a', wart: '#d0dca0' },
}
const YOU = { body: '#6cc04a', back: '#3e8a2c', belly: '#c8e89a' }

/** The pool by night, with lily pads in its corners and the ring's own pale caps round its edge. */
function pondCanvas() {
  const base = paint(W, H, (x, y) => {
    if (y < TOP) return [14, 16, 12]
    const d = Math.hypot((x - 72) / 70, (y - 84) / 62)
    if (d > 1) return banded([[0, '#1c2a18'], [1, '#0c140c']], (d - 1) * 3, x, y, { spread: 0.5 }) // moss beyond the water
    return banded([[0, '#16303a'], [0.7, '#0e2028'], [1, '#08141a']], d, x, y, { spread: 0.4 })
  })
  return canvas(W, H, (g) => {
    g.drawImage(base, 0, 0)
    const rand = seeded('toadstool', 'pond')
    // the ring of small pale caps round the water: the fairy ring itself
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2
      const x = Math.round(72 + Math.cos(a) * 71)
      const y = Math.round(84 + Math.sin(a) * 63)
      if (y < TOP + 2) continue
      px(g, x, y, '#b8ae94')
      px(g, x - 1, y - 1, '#e0d6bc', 3, 1)
    }
    // lily pads in the open corners, and a few more
    for (const [c, r] of [[0, 0], [4, 0], [0, 4], [4, 4], [-0.6, 1.5], [4.6, 2.6]]) {
      const x = cx(c)
      const y = cy(r) + 2
      for (let dy = -2; dy <= 2; dy += 1) {
        const half = Math.round(5 * Math.sqrt(1 - (dy / 2.6) ** 2))
        px(g, x - half, y + dy, dy === 0 ? '#2e5a26' : '#24481e', half * 2 + 1, 1)
      }
      px(g, x, y - 2, '#0e2028', 1, 3) // the notch
    }
    // reeds
    for (let i = 0; i < 18; i += 1) {
      const x = Math.floor(rand() * W)
      const y = TOP + 4 + Math.floor(rand() * 8)
      px(g, x, y, '#2a3a1c', 1, 4 + Math.floor(rand() * 4))
    }
    px(g, 0, TOP - 1, '#2a2a1c', W, 1)
  })
}

/** A toadstool at (x, y) (its foot on the water). up: 0 under … 1 standing. clipAt: the waterline. */
function drawToadstool(g, x, y, kind, up = 1, { small = false } = {}) {
  const look = LOOKS[kind]
  const sink = Math.round((1 - up) * 12)
  const rows = []
  const stemH = small ? 2 : 4
  // stem
  for (let dy = 0; dy < stemH; dy += 1) rows.push([y - dy - 1, x - 1, 3, dy === stemH - 1 ? '#c8bea4' : '#ddd4bc'])
  // cap: a flattened dome seen from a little above
  const rx = small ? 4 : 6
  const ry = small ? 2 : 3
  const top = y - stemH - ry - 1
  for (let dy = -ry; dy <= ry; dy += 1) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.6)) ** 2)))
    rows.push([top + dy + ry, x - half, half * 2 + 1, dy === ry ? look.rim : dy <= -ry + 1 ? look.light : look.cap])
  }
  const waterline = y
  for (const [ry0, x0, w, c] of rows) {
    const yy = ry0 + sink
    if (yy >= waterline) continue // under the water
    px(g, x0, yy, c, w, 1)
  }
  const capY = top + ry + sink
  const mark = (dx, dy, c) => capY + dy < waterline && px(g, x + dx, capY + dy, c)
  if (small) {
    if (kind === 'red') mark(-1, -1, '#f4ece0'), mark(2, 0, '#f4ece0')
    else if (kind === 'brown') mark(-2, 0, look.band), mark(-1, -1, look.band), mark(1, -1, look.band), mark(2, 0, look.band)
    else if (kind === 'violet') mark(-2, 0, look.stripe), mark(0, -1, look.stripe), mark(0, 0, look.stripe), mark(2, 0, look.stripe)
    else if (kind === 'gold') mark(-2, 0, look.scale), mark(0, -1, look.scale), mark(2, 0, look.scale)
    else if (kind === 'blue') mark(-2, -1, look.speck), mark(0, 0, look.speck), mark(1, -1, look.speck), mark(3, 0, look.speck)
    else if (kind === 'green') mark(-2, -1, look.wart), mark(-1, -1, look.wart), mark(1, 0, look.wart), mark(2, 0, look.wart)
    else mark(0, -1, look.dot)
    return
  }
  if (kind === 'red') {
    for (const [dx, dy] of [[-4, -1], [-1, -2], [2, -1], [4, 0], [-2, 1], [1, 1]]) mark(dx, dy, '#f4ece0') // white spots
  } else if (kind === 'brown') {
    for (const [dx, dy] of [[-4, 0], [-3, -1], [-1, -2], [1, -2], [3, -1], [4, 0], [-3, 1], [3, 1]]) mark(dx, dy, look.band) // a pale ring
  } else if (kind === 'violet') {
    for (const dx of [-4, -1, 2, 5]) for (let dy = -1; dy <= 1; dy += 1) mark(dx - (dy < 0 ? 0 : 1), dy, look.stripe) // stripes
  } else if (kind === 'gold') {
    for (const [dx, dy] of [[-4, 0], [-2, -1], [0, -2], [2, -1], [4, 0], [-1, 1], [1, 0], [3, 1]]) {
      mark(dx, dy, look.scale) // little dark scales, each with a gleam above
      mark(dx, dy - 1, look.light)
    }
  } else if (kind === 'blue') {
    for (const [dx, dy] of [[-5, 0], [-3, -1], [-1, -2], [0, 0], [2, -1], [3, -2], [4, 0], [-2, 1], [1, 1], [5, 1]]) mark(dx, dy, look.speck) // fine pale speckles
  } else if (kind === 'green') {
    for (const [dx, dy] of [[-4, 0], [-1, -2], [2, -1], [-2, 1]]) {
      mark(dx, dy, look.wart) // a few fat pale warts
      mark(dx + 1, dy, look.wart)
    }
  } else {
    mark(0, -1, look.dot) // the dark eye at its centre
    mark(1, -1, look.dot)
  }
}

/** A frog, squatting at (x, y), facing up the pool. colors: {body, back, belly}. */
function drawFrog(g, x, y, colors, { swim = false, alpha = 1 } = {}) {
  g.globalAlpha = alpha
  if (swim) {
    // just the eyes above water
    px(g, x - 2, y - 1, colors.body, 2, 1)
    px(g, x + 1, y - 1, colors.body, 2, 1)
    px(g, x - 2, y - 2, '#f4f0c0')
    px(g, x + 2, y - 2, '#f4f0c0')
    g.globalAlpha = 1
    return
  }
  px(g, x - 3, y, colors.back, 2, 1) // back legs, folded
  px(g, x + 2, y, colors.back, 2, 1)
  px(g, x - 2, y - 3, colors.body, 5, 3)
  px(g, x - 1, y - 4, colors.back, 3, 1)
  px(g, x - 1, y - 1, colors.belly, 3, 1)
  px(g, x - 2, y - 4, '#f4f0c0') // eyes
  px(g, x + 2, y - 4, '#f4f0c0')
  px(g, x - 2, y - 5, '#101408')
  px(g, x + 2, y - 5, '#101408')
  g.globalAlpha = 1
}

function tint(hex) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const mix = (k) => `rgb(${c.map((v) => Math.round(v * k)).join(',')})`
  return { body: mix(0.85), back: mix(0.6), belly: mix(1) }
}

export const TOADSTOOL_HOP = {
  id: 'toadstool',
  title: 'Toadstool Hop',
  size: [W, H],
  controls: 'dirs',
  help: 'Arrows (or tap a toadstool next to you) to hop · when the firefly lands on a kind, get onto one before the rest sink',
  fieldNote: 'Wood frogs freeze nearly solid in winter, and thaw out alive in spring.',
  sounds: ['night', 'skip', 'splash'],
  continuous: true, // rounds follow one another; leave when you like
  scoredByServer: true,

  /** net: {open(), close(), hop(dir), onState(fn), tick?(dt)}: the server's pond, or one on this device. */
  create({ sound, finish, net = null, day = 'today' }) {
    const pond = net ?? createLocalPond('me', { day })
    const water = pondCanvas()
    let state = null
    let recvAt = 0
    let clock = 0
    let sankAt = -10 // (clock) when the wrong kinds went under
    let roseAt = -10
    let calledAt = -10
    let mine = null // your hop, drawn before the server confirms it: {cell, frm, at}
    let queued = null // a direction pressed mid-hop
    let ghost = null // the frog that isn't there
    let ripples = []
    let message = ''
    let lastScore = 0
    let lastSunk = CELLS.map(() => false) // which went under last time (they come back up as other kinds)
    let fresh = null // a new kind, just come up: {kind, at}

    pond.onState((s) => {
      state = s
      recvAt = clock
      for (const e of s.events || []) {
        if (e.e === 'call') {
          calledAt = clock
          sound.chime(note(e.round % 5, 523.2), { volume: 0.06, duration: 0.5 })
        } else if (e.e === 'sink') {
          sankAt = clock
        } else if (e.e === 'new') {
          fresh = { kind: e.kind, at: clock }
          sound.chime(note(7, 523.2), { volume: 0.05, duration: 0.6 })
          sound.chime(note(9, 523.2), { volume: 0.05, duration: 0.8, delay: 0.18 })
        } else if (e.e === 'rise') {
          roseAt = clock
          if (Math.random() < 1 / 6) {
            const far = Math.floor(Math.random() * CELLS.length)
            ghost = { cell: far, t: 0 } // one more frog than there should be
          }
        } else if (e.e === 'hop' && e.who !== s.you) {
          sound.play('skip', { volume: 0.06, rate: 2.4 })
        } else if (e.e === 'splash') {
          const p = at(e.cell)
          ripples.push({ x: p.x, y: p.y, t: 0 })
          sound.play('splash', { volume: e.who === s.you ? 0.55 : 0.2, rate: 1.7 })
        } else if (e.e === 'out' && e.who === s.you) {
          lastScore = e.score
          message = e.score === 1 ? 'Out: you stayed dry through one sinking.' : `Out: you stayed dry through ${e.score} sinkings.`
          finish({ score: e.score, keepsake: { rounds: e.score }, message })
        } else if (e.e === 'over' && e.scores?.[s.you] != null) {
          lastScore = e.scores[s.you]
          message = `The ring rests. You stayed dry through all ${lastScore} sinkings.`
          finish({ score: lastScore, keepsake: { rounds: lastScore }, message })
        }
      }
      if (s.phase === 'under') lastSunk = [...s.sunk]
    })
    pond.open()
    sound.loop('night', { volume: 0.25 })

    const me = () => state?.frogs.find((f) => f.id === state.you) ?? null
    const playing = () => state?.role === 'player' && me()?.alive && !me()?.swim

    /** Where your frog is (counting a hop the server hasn't confirmed yet). */
    function myCell() {
      const f = me()
      if (!f) return null
      if (mine && clock - mine.at < 0.4 && f.cell !== mine.cell) return mine.cell
      return f.cell
    }

    function tryHop(dir) {
      const f = me()
      if (!f || !playing() || state.phase === 'over' || state.phase === 'idle') return
      if (mine && clock - mine.at < HOP) {
        queued = dir // (hop again as soon as you land)
        return
      }
      const from = myCell()
      const to = neighbour(from, dir)
      if (to == null || state.sunk[to]) return
      mine = { cell: to, frm: from, at: clock }
      queued = null
      pond.hop(dir)
      sound.play('skip', { volume: 0.14, rate: 2.2 })
    }

    /** Toward a tapped toadstool: straight there if it's next to you, or a step its way. */
    function hopToward(x, y) {
      const from = myCell()
      if (from == null) return
      let best = null
      let bestD = Infinity
      CELLS.forEach((_, i) => {
        const p = at(i)
        const d = Math.hypot(p.x - x, p.y - 4 - y)
        if (d < bestD) [best, bestD] = [i, d]
      })
      if (best == null || bestD > 14 || best === from) return
      const [dc, dr] = [CELLS[best][0] - CELLS[from][0], CELLS[best][1] - CELLS[from][1]]
      tryHop(Math.abs(dc) >= Math.abs(dr) ? (dc > 0 ? 'right' : 'left') : dr > 0 ? 'down' : 'up')
    }

    /** A frog's place on screen, mid-hop or not. */
    function frogAt(f, isMe) {
      let cell = f.cell
      let frm = f.frm
      let t = 1
      if (isMe && mine && clock - mine.at < 0.4 && (f.cell === mine.frm || f.cell === mine.cell)) {
        cell = mine.cell
        frm = mine.frm
        t = clamp((clock - mine.at) / HOP, 0, 1)
      } else if (f.hop > 0 && frm != null) {
        t = clamp(1 - (f.hop - (clock - recvAt)) / HOP, 0, 1)
      }
      const a = at(cell)
      if (t >= 1 || frm == null) return { x: a.x, y: a.y, lift: 0 }
      const b = at(frm)
      return { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t, lift: Math.sin(Math.PI * t) * 7 }
    }

    return {
      update(dt, input) {
        clock += dt
        pond.tick?.(dt)
        ripples = ripples.filter((r) => (r.t += dt) < 1.2)
        if (ghost && (ghost.t += dt) > 1.4) ghost = null
        if (!state) return
        for (const dir of Object.keys(DIRS)) if (input.taps.has(dir)) tryHop(dir)
        if (input.pressed && input.pointer && !input.taps.has('button')) hopToward(input.pointer.x, input.pointer.y)
        // land, then go on: a queued press, or a direction still held
        if (!mine || clock - mine.at >= HOP) {
          const held = Object.keys(DIRS).find((d) => input[d])
          if (queued) tryHop(queued)
          else if (held && mine && clock - mine.at > HOP + 0.06) tryHop(held)
        }
      },

      draw(g, time) {
        g.drawImage(water, 0, 0)
        // slow light on the water
        for (let i = 0; i < 7; i += 1) {
          const x = Math.round((((time * 3 + i * 41) % (W - 20)) + 10))
          const y = TOP + 14 + ((i * 29) % 110)
          px(g, x, y, 'rgba(150,190,210,0.18)', 3, 1)
        }
        if (!state) return
        const under = clock - sankAt
        const risen = clock - roseAt
        // the toadstools, back to front
        const order = CELLS.map((_, i) => i).sort((a, b) => CELLS[a][1] - CELLS[b][1])
        for (const i of order) {
          const p = at(i)
          let up = 1
          if (state.sunk[i]) up = 1 - clamp(under / 0.35, 0, 1)
          else if (state.phase === 'rise' && lastSunk[i]) up = clamp(risen / 0.45, 0, 1)
          if (state.caps[i] === 'pale' && up > 0.5) glow(g, p.x, p.y - 8, 6, [240, 230, 200], 0.18)
          // a new kind, just come up: a shimmer over each of them, a moment
          if (fresh && state.caps[i] === fresh.kind && clock - fresh.at < 2.5 && up > 0.3) glow(g, p.x, p.y - 8, 8, [220, 255, 200], 0.35 * (1 - (clock - fresh.at) / 2.5) * (0.7 + 0.3 * Math.sin(time * 9 + i)))
          drawToadstool(g, p.x, p.y, state.caps[i], up)
          if (state.sunk[i] && under < 0.9) {
            const d = Math.round(3 + under * 8)
            px(g, p.x - d, p.y, 'rgba(170,210,230,0.5)', 1, 1)
            px(g, p.x + d, p.y, 'rgba(170,210,230,0.5)', 1, 1)
          }
        }
        for (const r of ripples) {
          const d = Math.round(2 + r.t * 9)
          const a = (1 - r.t / 1.2) * 0.7
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, -Math.ceil(d / 2)], [0, Math.ceil(d / 2)]]) px(g, r.x + dx, r.y + dy, `rgba(180,215,235,${a.toFixed(2)})`)
        }
        // the frogs (yours last, on top)
        const frogs = [...state.frogs].sort((a, b) => (a.id === state.you) - (b.id === state.you))
        const crowd = new Map()
        let out = 0
        for (const f of frogs) {
          const isMe = f.id === state.you
          const colors = isMe ? YOU : tint(shadeColor(f.id))
          if (!f.alive) {
            // out: sitting it out on a lily pad in a corner
            const [c, r] = [[0, 0], [4, 0], [0, 4], [4, 4]][out++ % 4]
            drawFrog(g, cx(c), cy(r) + 2, colors, { alpha: 0.6 })
            continue
          }
          const pos = frogAt(f, isMe)
          const n = crowd.get(f.cell) ?? 0
          crowd.set(f.cell, n + 1)
          const shift = n ? (n % 2 ? 3 : -3) * Math.ceil(n / 2) : 0
          if (f.swim) drawFrog(g, pos.x + shift, pos.y + 1, colors, { swim: true })
          else {
            if (isMe) glow(g, pos.x, pos.y - 10 - pos.lift, 5, [200, 255, 170], 0.3)
            drawFrog(g, pos.x + shift, pos.y - 8 - Math.round(pos.lift), colors)
          }
        }
        if (ghost) {
          const p = at(ghost.cell)
          drawFrog(g, p.x, p.y - 8, { body: '#d8e0e4', back: '#a8b4bc', belly: '#f0f4f4' }, { alpha: 0.5 * Math.sin((ghost.t / 1.4) * Math.PI) })
        }
        // along the top: your lives, the firefly and the kind it has landed on, and the time left
        const you = me()
        for (let i = 0; i < LIVES; i += 1) {
          const c = you && i < you.lives ? YOU.body : '#2a3226'
          px(g, 4 + i * 8, 7, c, 5, 3)
          px(g, 4 + i * 8, 6, '#f4f0c0')
          px(g, 8 + i * 8, 6, '#f4f0c0')
        }
        if (state.safe && (state.phase === 'call' || state.phase === 'under')) {
          const flick = 0.75 + 0.25 * Math.sin(time * (state.phase === 'call' ? 6 + 10 * clamp((clock - calledAt) / (state.warning || 3), 0, 1) : 3))
          glow(g, 64, 8, 7, [230, 255, 140], flick)
          px(g, 63, 7, '#f6ffb0', 2, 2) // the firefly
          drawToadstool(g, 78, 15, state.safe, 1, { small: true })
          if (state.phase === 'call' && state.warning) {
            const left = clamp(1 - (clock - calledAt) / state.warning, 0, 1)
            px(g, 52, 16, '#2a3226', 40, 1)
            px(g, 52, 16, '#d8f070', Math.round(40 * left), 1)
          }
        }
        if (state.round) for (let i = 0; i < Math.min(20, state.round); i += 1) px(g, W - 4 - (i % 10) * 3, 5 + Math.floor(i / 10) * 3, '#8a9a70', 2, 2)
      },

      status: () => {
        const f = me()
        const score = f?.score ?? lastScore
        let text
        if (!state) text = 'Coming to the ring…'
        else if (state.role === 'watcher') text = 'Watching: you’ll hop in at the next game.'
        else if (state.phase === 'countdown') text = `The ring wakes in ${Math.max(1, Math.ceil(state.timer))}…`
        else if (state.phase === 'over') text = message || 'The ring rests. Another game in a moment.'
        else if (f && !f.alive) text = `${message} The others hop on.`
        else if (f?.swim) text = 'Splash! You climb out…'
        else if (fresh && clock - fresh.at < 3 && state.phase !== 'call') text = `A new kind comes up: ${KIND_NAMES[fresh.kind].toLowerCase()}.`
        else if (state.phase === 'call') text = `${KIND_NAMES[state.safe]}! Get onto one.`
        else if (state.phase === 'under') text = 'Dry.'
        else text = `Round ${state.round + 1} next`
        return { score, over: false, message: text }
      },
      restart() {},
      get debug() {
        return { state, mine }
      },
      dispose() {
        pond.close()
        sound.stopLoop('night')
      },
    }

  },

  /** The keepsake: a toadstool with a frog on it, and a mark for every sinking you stayed dry through. */
  drawKeepsake(g, { rounds = 0 }, w, h) {
    drawToadstool(g, 14, h - 8, 'red', 1)
    drawFrog(g, 14, h - 16, YOU)
    for (let i = 0; i < Math.min(rounds, 40); i += 1) {
      const group = Math.floor(i / 5)
      const k = i % 5
      const x = 30 + (group % 6) * 7 + (k < 4 ? k : 0)
      const y = 8 + Math.floor(group / 6) * 14
      g.fillStyle = '#5a3d1f'
      if (k < 4) g.fillRect(x, y, 1, 8)
      else for (let j = 0; j < 5; j += 1) g.fillRect(x + j, y + 6 - j, 1, 1)
    }
  },
}

