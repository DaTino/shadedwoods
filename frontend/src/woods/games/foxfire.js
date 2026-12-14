/**
 * Foxfire (Foxfire Clearing, at night). A puzzle, for a change: the logs lie crossed and touching,
 * some glowing, some dark. Touch a log and it flips, and so does every log touching it. Light them
 * all in as few touches as you can, before the glow fades from the clearing.
 *
 * Together: today's tangle comes from the day, so everyone solves the same one; tonight's best here
 * is the fewest touches (as a score: fewer touches, higher).
 * The haunting: when you light the last log, the glow spells out a shape on the floor for a moment.
 */
import { banded, clamp, glow, note, paint, px, seeded } from './kit.js'

const W = 160
const H = 120
const FADE = 150

function crosses(a, b) {
  const d = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const [p1, p2] = a.ends
  const [p3, p4] = b.ends
  return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0
}

/** Today's tangle: logs, which touch which, where it starts, and the fewest touches to light all. */
export function tangleOf(day) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const r = seeded(day, 'foxfire', attempt)
    const n = 9 + Math.floor(r() * 3)
    const log = (x, y, a, len) => ({ x, y, a, len, ends: [[x - (Math.cos(a) * len) / 2, y - (Math.sin(a) * len) / 2], [x + (Math.cos(a) * len) / 2, y + (Math.sin(a) * len) / 2]] })
    const logs = [log(W / 2, H / 2, r() * Math.PI, 40)]
    while (logs.length < n) {
      // each log falls across one already lying there
      const on = logs[Math.floor(r() * logs.length)]
      const u = 0.2 + r() * 0.6
      const p = [on.ends[0][0] + (on.ends[1][0] - on.ends[0][0]) * u, on.ends[0][1] + (on.ends[1][1] - on.ends[0][1]) * u]
      const a = on.a + 0.6 + r() * 1.9
      const len = 30 + r() * 18
      const shift = (r() - 0.5) * len * 0.5
      const x = clamp(p[0] + Math.cos(a) * shift, 20, W - 20)
      const y = clamp(p[1] + Math.sin(a) * shift, 20, H - 16)
      logs.push(log(x, y, a, len))
    }
    const touching = logs.map((l, i) => logs.map((m, j) => (i !== j && crosses(l, m) ? j : -1)).filter((j) => j >= 0))
    if (touching.some((t) => t.length === 0)) continue
    // start from all lit, and undo a few touches
    const lit = Array(n).fill(true)
    const flip = (i) => [i, ...touching[i]].forEach((k) => (lit[k] = !lit[k]))
    const presses = new Set()
    while (presses.size < 4 + Math.floor(r() * 3)) presses.add(Math.floor(r() * n))
    presses.forEach(flip)
    if (lit.every(Boolean)) continue
    // the fewest touches: try every set of logs (at most 2^11)
    let par = Infinity
    for (let mask = 0; mask < 1 << n; mask += 1) {
      let bits = 0
      for (let m = mask; m; m &= m - 1) bits += 1
      if (bits >= par) continue
      const state = lit.slice()
      for (let i = 0; i < n; i += 1) if (mask & (1 << i)) [i, ...touching[i]].forEach((k) => (state[k] = !state[k]))
      if (state.every(Boolean)) par = bits
    }
    if (par < 3) continue // too easy: lay another tangle
    return { logs, touching, start: lit, par }
  }
  throw new Error('no tangle')
}

const distToLog = (l, x, y) => {
  const [[ax, ay], [bx, by]] = l.ends
  const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
  return Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y)
}

function drawLog(g, l, color, w = 3) {
  const steps = Math.ceil(l.len)
  for (let k = 0; k <= steps; k += 1) {
    const u = k / steps
    const x = l.ends[0][0] + (l.ends[1][0] - l.ends[0][0]) * u
    const y = l.ends[0][1] + (l.ends[1][1] - l.ends[0][1]) * u
    px(g, x - 1, y - 1, color, w - 1, w - 1)
  }
}

function backdrop() {
  return paint(W, H, (x, y) => banded([[0, '#0c0e0a'], [1, '#14160e']], ((x * 3 + y * 5) % 13) / 13, x, y, { spread: 0.08 }))
}

export const FOXFIRE = {
  id: 'foxfire',
  title: 'Foxfire',
  size: [W, H],
  controls: 'dirs',
  help: 'Tap a log (or ← → to choose, Space to touch): it flips, with every log touching it · light them all, in few touches',
  fieldNote: 'Foxfire is the glow of honey-fungus threads in rotting wood.',
  sounds: ['leaf', 'night'],

  create({ sound, finish, day = 'today' }) {
    const back = backdrop()
    const puzzle = tangleOf(day)
    const order = puzzle.logs.map((l, i) => i).sort((a, b) => puzzle.logs[a].x - puzzle.logs[b].x)
    let s
    sound.loop('night', { volume: 0.25 })

    function reset() {
      s = { t: 0, lit: puzzle.start.slice(), touches: 0, cursor: 0, flash: [], over: false, solved: false, shapeT: 0, message: '' }
    }
    reset()

    function touch(i) {
      for (const k of [i, ...puzzle.touching[i]]) s.lit[k] = !s.lit[k]
      s.touches += 1
      s.flash = [i, ...puzzle.touching[i]].map((k) => ({ k, t: 0.3 }))
      sound.play('leaf', { volume: 0.2, rate: 1.2 })
      sound.chime(note(s.lit.filter(Boolean).length), { volume: 0.04, duration: 0.4 })
      if (s.lit.every(Boolean)) {
        s.solved = true
        s.message = s.touches <= puzzle.par ? `All alight, in ${s.touches}: as few as it can be done.` : `All alight, in ${s.touches} touches (it can be done in ${puzzle.par}).`
        ;[0, 2, 4, 7].forEach((k, j) => sound.chime(note(k + 4), { volume: 0.05, delay: j * 0.12 }))
      }
    }

    function end() {
      s.over = true
      const left = Math.max(0, FADE - s.t)
      const score = s.solved ? Math.max(100, 1000 - 60 * (s.touches - puzzle.par)) + Math.round(left) : 0
      finish({ score, keepsake: { day, touches: s.solved ? s.touches : null, par: puzzle.par }, message: s.solved ? s.message : 'The glow faded before you lit them all.' })
    }

    return {
      update(dt, input) {
        if (s.over) return
        if (s.solved) {
          // the haunting: the glow spells out a shape on the floor, then it's done
          if ((s.shapeT += dt) > 2.2) end()
          return
        }
        s.t += dt
        if (s.t > FADE) return end()
        if (input.taps.has('left') || input.taps.has('up')) s.cursor = (s.cursor + order.length - 1) % order.length
        if (input.taps.has('right') || input.taps.has('down')) s.cursor = (s.cursor + 1) % order.length
        if (input.pressed) {
          let i = order[s.cursor]
          if (input.pointer && !input.taps.has('button')) {
            let best = null
            puzzle.logs.forEach((l, k) => {
              const d = distToLog(l, input.pointer.x, input.pointer.y)
              if (d < 6 && (!best || d < best.d)) best = { k, d }
            })
            if (!best) return
            i = best.k
            s.cursor = order.indexOf(i)
          }
          touch(i)
        }
        s.flash = s.flash.filter((f) => (f.t -= dt) > 0)
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const fade = clamp(1 - s.t / FADE, 0.25, 1)
        puzzle.logs.forEach((l, i) => {
          const lit = s.lit[i]
          drawLog(g, l, lit ? '#3a4a2a' : '#2a2018', 4)
          if (lit) {
            const pulse = 0.85 + Math.sin(time * 2 + i) * 0.1
            drawLog(g, l, `rgba(150,255,140,${(0.55 * fade * pulse).toFixed(2)})`, 3)
            glow(g, l.x, l.y, 10, [120, 255, 120], 0.15 * fade)
          }
          if (s.flash.some((f) => f.k === i)) drawLog(g, l, 'rgba(255,255,220,0.5)', 3)
        })
        const cur = puzzle.logs[order[s.cursor]]
        if (!s.solved) {
          px(g, cur.x - 1, cur.y - 7, '#e8e0c0', 3, 1)
          px(g, cur.x, cur.y - 6, '#e8e0c0', 1, 2)
        }
        if (s.solved) {
          // a fox, drawn in glow on the clearing floor
          g.globalAlpha = Math.min(1, s.shapeT) * 0.7
          const pts = [[60, 80], [66, 74], [74, 72], [86, 72], [94, 68], [98, 62], [102, 66], [100, 72], [104, 76], [96, 80], [88, 82], [72, 84], [62, 86], [54, 84], [48, 80]]
          for (let k = 0; k < pts.length - 1; k += 1) {
            const [ax, ay] = pts[k]
            const [bx, by] = pts[k + 1]
            for (let u = 0; u <= 1; u += 0.1) px(g, ax + (bx - ax) * u, ay + (by - ay) * u, '#b0ffa0')
          }
          g.globalAlpha = 1
        }
        px(g, 4, 4, '#1a2014', 40, 2)
        px(g, 4, 4, '#90e080', Math.round(40 * (1 - s.t / FADE)), 2)
      },

      status: () => ({ score: s.touches, over: s.over, message: s.solved ? s.message : `${s.touches} touches · ${s.lit.filter(Boolean).length} of ${s.lit.length} alight` }),
      restart: reset,
      get debug() {
        return { ...s, par: puzzle.par }
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: today's tangle, and how few touches you took. */
  drawKeepsake(g, { day = 'today', touches = null, par = 0 }, w, h) {
    const { logs } = tangleOf(day)
    g.save?.()
    g.scale?.(w / W, h / H)
    for (const l of logs) drawLog(g, l, '#5a8a4a', 3)
    g.restore?.()
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(touches == null ? '—' : `${touches} (${par})`, 3, h - 3)
  },
}
