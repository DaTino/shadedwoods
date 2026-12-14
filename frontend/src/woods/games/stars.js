/**
 * Join the Stars (Moonrise Knoll, once it's dark enough for stars). Played in the woods' own sky:
 * you look up from the knoll and a figure's stars pulse among the real ones. Join them in one
 * stroke (drag from star to star, or step with the arrows) before the ring round the edge drains;
 * a wrong star costs time. Then the next figure lights up, a little faster. Between figures,
 * shooting stars streak across: catch one for more time. On real meteor-shower nights they come
 * thick and fast.
 *
 * Together: the lines everyone drew tonight glow faintly in everyone's sky (only how often each
 * was traced, never who). The haunting: now and then there's a figure no book names, its lines
 * already half drawn. It's gone the next night.
 *
 * The woods give it: the star catalogue (sky/stars.json), starDir(catalogueIndex) -> world
 * direction, and project(dir) -> overlay pixel.
 */
import { reactive } from 'vue'
import { FIGURES, matchFigures, showerOn } from './figures.js'
import { seeded } from './kit.js'

const CHART_KEY = 'shadedwoods.stars.chart'
const REACH = 6 // pixels: close enough to a star to join it

function readChart(storage) {
  try {
    return { figures: [], sparks: 0, ...JSON.parse(storage?.getItem(CHART_KEY) || '{}') }
  } catch {
    return { figures: [], sparks: 0 }
  }
}

export const STARS = {
  id: 'stars',
  title: 'Join the Stars',
  fieldNote: 'The Geminids come from the dust of an asteroid, not a comet.',
  help: 'Drag from star to star (or step with the arrows) to join the figure · catch shooting stars for time · Esc to stop',
  sounds: ['night'],

  /** The keepsake: your star chart, figure by figure, with an ink spark in the margin for each shooting star caught. */
  drawKeepsake(g, { figures = [], sparks = 0 }, w, h) {
    const names = new Set(figures)
    g.fillStyle = '#3a2414'
    for (const fig of FIGURES) {
      if (!names.has(fig.name)) continue
      const ra0 = fig.stars.reduce((a, s) => a + s[0], 0) / fig.stars.length
      const pos = ([ra, dec]) => {
        const x = (((ra - ra0 + 540) % 360) - 180) * -0.35 + (((fig.stars[0][0] * 7) % 360) / 360) * (w - 20) + 10
        const y = h - 6 - ((dec + 30) / 120) * (h - 12)
        return [Math.round(x), Math.round(y)]
      }
      for (const [a, b] of fig.edges) {
        const [x0, y0] = pos(fig.stars[a])
        const [x1, y1] = pos(fig.stars[b])
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
        for (let k = 0; k <= n; k += 1) g.fillRect(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), 1, 1)
      }
    }
    g.fillStyle = '#9a6a2a'
    for (let i = 0; i < Math.min(sparks, 40); i += 1) g.fillRect(w - 3 - (i % 2) * 2, 2 + Math.floor(i / 2) * 2, 1, 1)
  },
}

/**
 * deps: {catalogue ([[ra, dec, mag, bv]…]), sound, finish({score, keepsake}) -> Promise<{newBest,
 * newToday, tonight}>, traces, day, storage, rng}
 */
export function createStars(deps) {
  const { catalogue, sound, traces = null, day = 'today', storage = globalThis.localStorage, rng = Math.random } = deps
  const CATALOGUE = catalogue
  const MATCHED = matchFigures(catalogue)
  const hud = reactive({ phase: 'off', figure: '', time: 0, timeMax: 1, score: 0, joined: 0, message: '', shower: '', end: null })
  let s = null
  let starDir = null

  const alt = (i) => Math.asin(Math.max(-1, Math.min(1, starDir(i)[1]))) * (180 / Math.PI)

  function visibleFigures() {
    return MATCHED.filter((fig) => fig.index.every((i) => alt(i) > 10) && fig.index.reduce((a, i) => a + alt(i), 0) / fig.index.length < 72)
  }

  /** The haunting: a figure no book names, from today's sky, its lines half drawn already. */
  function nameless() {
    const used = new Set(MATCHED.flatMap((f) => f.index))
    const bright = CATALOGUE.map((st, i) => ({ i, st })).filter(({ i, st }) => st[2] < 3.6 && !used.has(i) && alt(i) > 28 && alt(i) < 70)
    if (bright.length < 5) return null
    const r = seeded(day, 'nameless')
    const anchor = bright[Math.floor(r() * bright.length)]
    const d = (a, b) => {
      const [x0, y0, z0] = starDir(a)
      const [x1, y1, z1] = starDir(b)
      return Math.acos(Math.max(-1, Math.min(1, x0 * x1 + y0 * y1 + z0 * z1)))
    }
    const near = bright
      .filter((b) => b.i !== anchor.i)
      .sort((a, b) => d(anchor.i, a.i) - d(anchor.i, b.i))
      .slice(0, 4)
      .filter((b) => d(anchor.i, b.i) < 0.45)
    if (near.length < 4) return null
    const index = [anchor.i, ...near.map((b) => b.i)]
    return { name: '', index, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 4]], drawnAlready: [0, 2], nameless: true }
  }

  function nextFigure() {
    if (!s.pool.length) s.pool = shuffle(visibleFigures())
    if (s.haunt && s.solved === s.haunt.at && !s.haunt.done) {
      s.haunt.done = true
      return begin(s.haunt.figure)
    }
    const fig = s.pool.shift()
    if (!fig) return end('Not a figure above the trees just now.')
    begin(fig)
  }

  function begin(fig) {
    s.fig = fig
    s.drawn = new Set((fig.drawnAlready || []).map((e) => key(...fig.edges[e])))
    s.ghostLines = new Set(s.drawn)
    s.current = null
    s.wrongAt = null
    s.timeMax = Math.max(9, 22 - s.solved * 1.4)
    s.time = s.timeMax + s.bonus
    s.bonus = 0
    hud.phase = 'figure'
    hud.figure = fig.nameless ? '…' : fig.name
    hud.message = fig.nameless ? 'A figure no book names.' : ''
  }

  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`)
  const shuffle = (list) => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  function reach(k) {
    const fig = s.fig
    if (s.current === null) {
      // a stroke begins on any star of the figure (or where your lines already reach)
      if (s.drawn.size === 0 || fig.edges.some(([a, b]) => s.drawn.has(key(a, b)) && (a === k || b === k))) s.current = k
      return
    }
    if (k === s.current) return
    const edge = fig.edges.find(([a, b]) => (a === s.current && b === k) || (b === s.current && a === k))
    if (!edge) {
      if (s.wrongAt === k) return
      s.wrongAt = k
      s.time -= 2
      s.flash = { k, t: 0 }
      sound.chime(146.8, { volume: 0.05, duration: 0.4 })
      return
    }
    s.wrongAt = null
    const id = key(s.current, k)
    if (!s.drawn.has(id)) {
      s.drawn.add(id)
      s.newLines.push([fig.index[s.current], fig.index[k]])
      sound.chime(392 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][s.drawn.size % 5] * (1 + s.solved * 0.02), { volume: 0.06, duration: 0.7 })
    }
    s.current = k
    if (fig.edges.every(([a, b]) => s.drawn.has(key(a, b)))) solved()
  }

  function solved() {
    const fig = s.fig
    s.solved += 1
    s.score += 100 + Math.round(Math.max(0, s.time) * 10)
    hud.score = s.score
    hud.joined = s.solved
    if (!fig.nameless) {
      s.chart.figures = [...new Set([...s.chart.figures, fig.name])]
      const lines = s.newLines.filter(([a, b]) => fig.index.includes(a) && fig.index.includes(b))
      if (lines.length) traces?.leave('stars', 'knoll', { lines })
    }
    s.newLines = []
    ;[0, 2, 4].forEach((k, i) => sound.chime(523 * [1, 5 / 4, 3 / 2][i], { volume: 0.06, duration: 1.2, delay: i * 0.1 }))
    hud.phase = 'between'
    hud.message = fig.nameless ? 'It fades as you look at it.' : `${fig.name}.`
    s.between = 2.6
    s.lastSolved = { fig, t: 0 }
  }

  async function end(message) {
    hud.phase = 'over'
    hud.message = message
    s.chart.sparks += s.caught
    try {
      storage?.setItem(CHART_KEY, JSON.stringify(s.chart))
    } catch {
      // fine
    }
    const result = await deps.finish({ score: s.score, keepsake: { figures: s.chart.figures, sparks: s.chart.sparks } })
    hud.end = { score: s.score, message, ...(result || {}) }
  }

  function spawnStreak(w, h) {
    const fromLeft = rng() < 0.5
    s.streaks.push({ x: fromLeft ? rng() * w * 0.5 : w * (0.5 + rng() * 0.5), y: rng() * h * 0.35, vx: (fromLeft ? 1 : -1) * (90 + rng() * 60), vy: 50 + rng() * 40, t: 0, life: 0.7 })
  }

  return {
    hud,
    get active() {
      return hud.phase !== 'off'
    },

    /** Where the view should turn to: {dir} toward the figure's middle, or null. */
    get look() {
      if (!s?.fig || hud.phase === 'off') return null
      const sum = [0, 0, 0]
      for (const i of s.fig.index) starDir(i).forEach((v, k) => (sum[k] += v))
      const len = Math.hypot(...sum) || 1
      return sum.map((v) => v / len)
    },

    /** dirOf(catalogueIndex) -> [x, y, z] world direction; date: tonight (for meteor showers). */
    start({ dirOf, date = new Date() }) {
      starDir = dirOf
      const shower = showerOn(date)
      s = {
        pool: [],
        fig: null,
        drawn: new Set(),
        ghostLines: new Set(),
        current: null,
        solved: 0,
        score: 0,
        time: 0,
        timeMax: 1,
        bonus: 0,
        between: 0,
        streaks: [],
        caught: 0,
        newLines: [],
        flash: null,
        clock: 0,
        shower,
        chart: readChart(storage),
        haunt: rng() < 0.25 ? { at: 1 + Math.floor(rng() * 3) } : null,
      }
      if (s.haunt) {
        s.haunt.figure = nameless()
        if (!s.haunt.figure) s.haunt = null
      }
      Object.assign(hud, { score: 0, joined: 0, end: null, shower: shower ? `It's ${shower.name} tonight: shooting stars come thick and fast.` : '' })
      sound.wake?.()
      sound.loop('night', { volume: 0.3 })
      nextFigure()
    },

    stop() {
      hud.phase = 'off'
      s = null
      sound.stopLoop('night')
    },

    /**
     * input: {pointer: {x, y, down} | null (overlay pixels), taps: Set of 'up'|'down'|'left'|'right'|'button'}
     * project(dir) -> {x, y, visible}; size: [w, h] of the overlay.
     */
    update(dt, input, project, [w, h]) {
      if (!s || hud.phase === 'off' || hud.phase === 'over') return
      s.clock += dt
      // shooting stars: a few between figures, many more on shower nights
      const rate = (hud.phase === 'between' ? 1.4 : 0.12) * (1 + 6 * (s.shower?.strength ?? 0))
      if (rng() < rate * dt) spawnStreak(w, h)
      for (let i = s.streaks.length - 1; i >= 0; i -= 1) {
        const st = s.streaks[i]
        const px0 = st.x
        const py0 = st.y
        st.t += dt
        st.x += st.vx * dt
        st.y += st.vy * dt
        const p = input.pointer
        if (p?.down && !st.caught) {
          // caught if your finger or cursor is on it, or sweeps across its path
          const near = Math.hypot(p.x - st.x, p.y - st.y) < 7 || Math.hypot(p.x - px0, p.y - py0) < 7
          if (near) {
            st.caught = true
            s.caught += 1
            s.bonus += 3
            if (hud.phase === 'figure') s.time += 3
            s.score += 25
            hud.score = s.score
            sound.chime(1046, { volume: 0.05, duration: 0.5 })
          }
        }
        if (st.t > st.life) s.streaks.splice(i, 1)
      }
      if (s.flash && (s.flash.t += dt) > 0.4) s.flash = null
      if (s.lastSolved) s.lastSolved.t += dt

      if (hud.phase === 'between') {
        s.between -= dt
        if (s.between <= 0) nextFigure()
        return
      }
      s.time -= dt
      hud.time = Math.max(0, s.time)
      hud.timeMax = s.timeMax
      if (s.time <= 0) return void end(s.solved ? `The moonlight washed them out after ${s.solved} figure${s.solved === 1 ? '' : 's'}.` : 'The moonlight washed them out.')

      const fig = s.fig
      const pts = fig.index.map((i) => project(starDir(i)))
      const p = input.pointer
      if (p?.down) {
        let best = -1
        let bestD = REACH
        pts.forEach((q, k) => {
          const d = Math.hypot(q.x - p.x, q.y - p.y)
          if (q.visible && d < bestD) [best, bestD] = [k, d]
        })
        if (best >= 0) reach(best)
        else if (s.wrongAt !== null) s.wrongAt = null
      } else if (p && !p.down && s.current !== null && s.drawn.size === 0) {
        s.current = null // lifted before joining anything: start again anywhere
      }
      // the arrows step to the figure's star that lies most that way
      const step = ['up', 'down', 'left', 'right'].find((d) => input.taps.has(d))
      if (step || input.taps.has('button')) {
        if (s.current === null) {
          const start = fig.edges.find(([a, b]) => s.drawn.has(key(a, b)))?.[0] ?? 0
          reach(start)
        } else if (step) {
          const [ux, uy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[step]
          const from = pts[s.current]
          let best = -1
          let bestScore = -Infinity
          pts.forEach((q, k) => {
            if (k === s.current) return
            const dx = q.x - from.x
            const dy = q.y - from.y
            const len = Math.hypot(dx, dy) || 1
            const along = (dx * ux + dy * uy) / len
            if (along < 0.35) return
            const adjacent = fig.edges.some(([a, b]) => (a === s.current && b === k) || (b === s.current && a === k))
            const score = along * 2 - len / 200 + (adjacent ? 1 : 0)
            if (score > bestScore) [best, bestScore] = [k, score]
          })
          if (best >= 0) reach(best)
        }
      }
    },

    /** Draw on the overlay: the figure, your lines, the draining ring, the shooting stars. */
    draw(g, project, [w, h]) {
      g.clearRect(0, 0, w, h)
      if (!s || hud.phase === 'off') return
      const line = (a, b, color, dotted = false) => {
        const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1)
        g.fillStyle = color
        for (let k = 0; k <= n; k += dotted ? 3 : 1) g.fillRect(Math.round(a.x + ((b.x - a.x) * k) / n), Math.round(a.y + ((b.y - a.y) * k) / n), 1, 1)
      }
      const fig = hud.phase === 'between' ? s.lastSolved?.fig : s.fig
      if (fig) {
        const pts = fig.index.map((i) => project(starDir(i)))
        const fade = hud.phase === 'between' ? Math.max(0, 1 - s.lastSolved.t / 2.4) : 1
        for (const [a, b] of fig.edges) {
          if (!pts[a].visible || !pts[b].visible) continue
          const drawn = hud.phase === 'between' || s.drawn.has(key(a, b))
          const ghost = s.ghostLines.has(key(a, b)) && hud.phase !== 'between'
          if (drawn) line(pts[a], pts[b], ghost ? 'rgba(170,190,255,0.45)' : `rgba(255,230,170,${(0.85 * fade).toFixed(2)})`)
          else line(pts[a], pts[b], 'rgba(220,220,255,0.18)', true)
        }
        if (hud.phase === 'figure') {
          pts.forEach((q, k) => {
            if (!q.visible) return
            const pulse = 1 + Math.round((Math.sin(s.clock * 4 + k) + 1) * 0.5)
            const wrong = s.flash?.k === k
            g.fillStyle = wrong ? 'rgba(255,110,90,0.9)' : k === s.current ? 'rgba(255,240,200,0.95)' : 'rgba(255,230,170,0.6)'
            g.fillRect(Math.round(q.x) - pulse, Math.round(q.y), pulse * 2 + 1, 1)
            g.fillRect(Math.round(q.x), Math.round(q.y) - pulse, 1, pulse * 2 + 1)
          })
        }
      }
      for (const st of s.streaks) {
        const fade = 1 - st.t / st.life
        for (let k = 0; k < 10; k += 1) {
          g.fillStyle = st.caught ? `rgba(255,220,140,${(fade * (1 - k / 10)).toFixed(2)})` : `rgba(235,240,255,${(fade * (1 - k / 10)).toFixed(2)})`
          g.fillRect(Math.round(st.x - (st.vx / 120) * k), Math.round(st.y - (st.vy / 120) * k), 1, 1)
        }
      }
      // the ring round the edge, draining as the moonlight washes the figure out
      if (hud.phase === 'figure') {
        const k = Math.max(0, Math.min(1, s.time / s.timeMax))
        const perimeter = 2 * (w + h)
        let left = perimeter * k
        g.fillStyle = k < 0.25 ? 'rgba(255,170,120,0.8)' : 'rgba(255,230,170,0.55)'
        const run = (x, y, dx, dy, len) => {
          const n = Math.min(left, len)
          for (let i = 0; i < n; i += 1) g.fillRect(x + dx * i, y + dy * i, 1, 1)
          left -= n
        }
        run(Math.floor(w / 2), 1, 1, 0, Math.ceil(w / 2) - 1)
        run(w - 2, 1, 0, 1, h - 2)
        run(w - 2, h - 2, -1, 0, w - 2)
        run(1, h - 2, 0, -1, h - 2)
        run(1, 1, 1, 0, Math.floor(w / 2))
      }
    },

    /** For poking at in dev tools. */
    get debug() {
      return s
    },

    dispose() {
      this.stop()
    },
  }
}
