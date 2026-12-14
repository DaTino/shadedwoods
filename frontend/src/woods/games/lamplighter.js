/**
 * The Lamplighter (Veilwood, at dusk or night). A row of lamps runs down the avenue on their posts,
 * and the mist drifts in from both ends and dims them one by one. Run up and down the row with your
 * taper and relight each lamp before it goes out. Every lamp still lit scores, all the while; let
 * three go dark and the avenue is lost. Later the mist blows gusts that dim several lamps at once.
 *
 * The haunting: at the far end of the avenue a lamp you never lit is burning. It goes out when you
 * reach it.
 */
import { banded, clamp, glow, note, paint, px, shadeFigure } from './kit.js'

const W = 160
const H = 120
const GROUND = 98
const LAMPS = 7
const lampX = (i) => 14 + i * 22
const LOSE = 3
const WALK = 62

function backdrop() {
  return paint(W, H, (x, y) => {
    if (y >= GROUND) return banded([[0, '#1c1a18'], [1, '#0e0d0c']], (y - GROUND) / 22, x, y)
    // rows of trees down the avenue, fading back into the mist
    for (const [row, shade] of [[18, 0.3], [10, 0.55]]) {
      const trunk = (x + row * 3) % row < 2 && y > 30 + row
      if (trunk) return banded([[0, '#2c3036'], [1, '#1a1c20']], shade, x, y)
    }
    return banded([[0, '#10121c'], [0.7, '#2a2e3a'], [1, '#3c4048']], y / GROUND, x, y, { spread: 0.1 })
  })
}

export const LAMPLIGHTER = {
  id: 'lamplighter',
  title: 'The Lamplighter',
  size: [W, H],
  controls: 'dirs',
  help: '← → run along the avenue (or tap where to go) · Space by a lamp to relight it · keep them all lit',
  fieldNote: 'Fog fills low ground first, because cold air sinks.',
  sounds: ['flame', 'leaf', 'night'],

  create({ sound, finish, rng = Math.random }) {
    const back = backdrop()
    let s
    sound.loop('night', { volume: 0.25 })

    function reset() {
      s = {
        t: 0,
        x: 80,
        target: null,
        lamps: Array.from({ length: LAMPS }, () => ({ level: 1, out: false, flare: 0 })),
        mists: [],
        gust: null,
        next: 2.5,
        score: 0,
        carry: 0,
        allLit: 0,
        longest: 0,
        over: false,
        ghost: rng() < 0.5 ? { at: 12 + rng() * 25, shown: false, gone: false } : null,
      }
    }
    reset()

    function spawnMist() {
      const fromLeft = rng() < 0.5
      const thick = Math.min(1, 0.35 + s.t / 120)
      s.mists.push({ x: fromLeft ? -30 : W + 30, vx: (fromLeft ? 1 : -1) * (6 + rng() * 6 + s.t / 30), w: 18 + rng() * 22, strength: thick * (0.12 + rng() * 0.08) })
    }

    function end() {
      s.over = true
      finish({ score: Math.floor(s.score), keepsake: { seconds: Math.floor(s.longest) }, message: `The avenue went dark. You kept every lamp lit for ${Math.floor(s.longest)} seconds at best.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        // you, with your taper
        if (input.pointer?.active && input.pressed) s.target = input.pointer.x
        let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (dir) s.target = null
        else if (s.target != null) {
          dir = Math.abs(s.target - s.x) < 2 ? 0 : Math.sign(s.target - s.x)
          if (!dir) s.target = null
        }
        s.x = clamp(s.x + dir * WALK * dt, 6, W - 6)
        if (input.pressed) {
          const i = s.lamps.findIndex((l, k) => !l.out && Math.abs(lampX(k) - s.x) < 7)
          if (i >= 0 && s.lamps[i].level < 0.98) {
            s.lamps[i].level = 1
            s.lamps[i].flare = 0.4
            sound.play('flame', { volume: 0.35 })
          }
        }
        // the mist, and the gusts it blows
        if ((s.next -= dt) <= 0) {
          spawnMist()
          if (s.t > 50 && rng() < 0.35) spawnMist()
          s.next = Math.max(1.4, 5 - s.t / 25) * (0.7 + rng() * 0.6)
        }
        if (s.t > 40 && !s.gust && rng() < dt / 9) {
          const at = Math.floor(rng() * LAMPS)
          const span = 2 + Math.floor(rng() * 2)
          s.gust = { from: at, to: Math.min(LAMPS - 1, at + span), t: 0.8 }
          for (let k = s.gust.from; k <= s.gust.to; k += 1) if (!s.lamps[k].out) s.lamps[k].level -= 0.35
          sound.play('leaf', { volume: 0.35, rate: 0.7 })
        }
        if (s.gust && (s.gust.t -= dt) <= 0) s.gust = null
        for (const m of s.mists) m.x += m.vx * dt
        s.mists = s.mists.filter((m) => m.x > -60 && m.x < W + 60)
        let lit = 0
        s.lamps.forEach((l, k) => {
          if (l.out) return
          let dim = 0.03
          for (const m of s.mists) dim += m.strength * Math.max(0, 1 - Math.abs(m.x - lampX(k)) / m.w)
          l.level -= dim * dt
          l.flare = Math.max(0, l.flare - dt)
          if (l.level <= 0) {
            l.out = true
            sound.play('hiss', { volume: 0.4 })
          } else lit += 1
        })
        s.score += lit * dt * 2
        const allLit = lit === LAMPS
        s.allLit = allLit ? s.allLit + dt : 0
        if (s.allLit > s.longest) {
          if (Math.floor(s.allLit / 15) > Math.floor(s.longest / 15)) sound.chime(note(4 + Math.floor(s.allLit / 15)), { volume: 0.05 })
          s.longest = s.allLit
        }
        // the haunting: a lamp beyond the row that you never lit
        const ghost = s.ghost
        if (ghost && !ghost.gone && s.t > ghost.at) {
          ghost.shown = true
          if (s.x > W - 14) ghost.gone = true
        }
        if (s.lamps.filter((l) => l.out).length >= LOSE) end()
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const lampAt = (x, level, flare = 0) => {
          px(g, x, 58, '#2a2422', 1, GROUND - 58) // the post
          px(g, x - 2, 52, '#3a3230', 5, 1)
          px(g, x - 1, 53, level > 0 ? '#ffd27a' : '#2a2422', 3, 4)
          px(g, x - 2, 57, '#3a3230', 5, 1)
          if (level > 0) {
            const flick = 0.85 + Math.sin(time * 13 + x) * 0.08
            glow(g, x, 55, 6 + level * 12 + flare * 10, [255, 200, 120], level * flick)
            glow(g, x, GROUND, 10 * level, [255, 190, 110], 0.25 * level)
          }
        }
        s.lamps.forEach((l, k) => lampAt(lampX(k), l.out ? 0 : clamp(l.level, 0, 1), l.flare))
        if (s.ghost?.shown && !s.ghost.gone) lampAt(W - 3, 0.7)
        // the mist banks
        for (const m of s.mists) {
          for (let y = 40; y < GROUND + 4; y += 2) {
            for (let dx = -m.w; dx <= m.w; dx += 3) {
              const k = 1 - Math.abs(dx) / m.w
              if ((Math.floor(dx + y + time * 3) & 3) === 0) px(g, m.x + dx, y + Math.sin(time + dx * 0.2) * 2, `rgba(190,200,215,${(0.25 * k).toFixed(2)})`, 2, 1)
            }
          }
        }
        if (s.gust) for (let k = s.gust.from; k <= s.gust.to; k += 1) px(g, lampX(k) - 8, 50 + (k % 3) * 3, 'rgba(220,225,235,0.4)', 16, 1)
        shadeFigure(g, Math.round(s.x), GROUND)
        px(g, Math.round(s.x) + 2, GROUND - 12, '#8a6a40', 1, 4) // the taper
        glow(g, Math.round(s.x) + 2, GROUND - 13, 3, [255, 180, 90], 0.9)
        for (let k = 0; k < LOSE; k += 1) px(g, 4 + k * 5, 4, k < s.lamps.filter((l) => l.out).length ? '#3a3230' : '#ffd27a', 3, 3)
      },

      status: () => ({
        score: Math.floor(s.score),
        over: s.over,
        message: s.allLit > 3 ? `All lit, ${Math.floor(s.allLit)}s` : `${s.lamps.filter((l) => !l.out).length} lamps burning`,
      }),
      restart: reset,
      get debug() {
        return s
      },
      dispose() {
        sound.stopLoop('night')
      },
    }
  },

  /** The keepsake: the longest you kept them all lit, as a row of small flames. */
  drawKeepsake(g, { seconds = 0 }, w, h) {
    const n = Math.min(12, Math.max(1, Math.ceil(seconds / 10)))
    for (let k = 0; k < n; k += 1) {
      const x = 6 + k * 5
      g.fillStyle = '#3a3230'
      g.fillRect(x, h / 2, 1, 10)
      g.fillStyle = '#ffd27a'
      g.fillRect(x - 1, h / 2 - 3, 3, 3)
    }
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(`${seconds}s`, 6, h - 6)
  },
}
