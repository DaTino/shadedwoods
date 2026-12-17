/**
 * The Lamplighter (Veilwood, at dusk or night). A row of lamps runs down the avenue on their posts,
 * and pale walkers come slowly out of the mist at either end and walk it, one after another. You're a
 * shade with a small flame: keep the lamps lit ahead of them. The lamps burn down, and the mist that
 * drifts along the avenue dims them faster. A walker that comes to a dark lamp stops, and starts to
 * fade; light it in time and it walks on. One that makes it to the far end goes on into the trees.
 * Lose three to the mist and the night is over.
 *
 * You glide, quickly, with a little drift, and anything you pass through flares back up. Space flits
 * you a little way along in an instant, lighting the lamps on the way and scattering the mist there;
 * then you're thin for a moment and can't flit again. Mist drags at you while you glide through it.
 * Later there are more walkers at once, from both ends, the lamps burn down sooner, and gusts snuff
 * two or three at once.
 *
 * Nobody says who the walkers are.
 * The haunting: at the far end of the avenue a lamp you never lit is burning. It goes out when you
 * reach it.
 */
import { banded, clamp, glow, note, paint, px } from './kit.js'

const W = 160
const H = 120
const GROUND = 98
const LAMPS = 7
export const lampX = (i) => 14 + i * 22
export const LOSE = 3
const SPEED = 92 // gliding, at full tilt
const PUSH = 420 // how quickly you get up to it
const FLIT = 46 // how far a flit takes you
const THIN = 1.2 // and how long before you can flit again

/** The lamp whose light covers x, or null at the ends, out in the mist. */
export const lampAt = (x) => (x < 3 || x > W - 3 ? null : clamp(Math.round((x - 14) / 22), 0, LAMPS - 1))

/** How the night has gone after t seconds. */
export function paceOf(t) {
  const f = clamp(t / 150, 0, 1)
  return {
    burn: 1 / (10 - 5 * f), // a lamp left alone goes from full to dark in 10 s, later 5 s
    walkers: Math.min(5, 1 + Math.floor(t / 25)), // at most this many on the avenue at once
    every: 6 - 3.5 * f, // seconds between walkers coming out of the mist, about
    pace: [5 + 2 * f, 4 + 4 * f], // a walker's pace, px a second: at least, and up to this much more
    fade: 3.5 - f, // seconds a walker lasts waiting in the dark
    gusts: t > 35,
  }
}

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
  help: '← → glide (or tap where to go) · pass through a lamp to light it · Space flits you along (or tap twice) · keep the lamps lit ahead of the walkers',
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
        vx: 0,
        face: 1,
        target: null,
        lastTap: -9,
        thin: 0, // after a flit: you can't flit again until it's gone
        trail: null,
        lamps: Array.from({ length: LAMPS }, () => ({ level: 0.6 + rng() * 0.4, flare: 0 })),
        walkers: [],
        nextWalker: 2.5,
        mists: [],
        nextMist: 3,
        gust: null,
        through: 0,
        lost: 0,
        score: 0,
        over: false,
        ghost: rng() < 0.5 ? { at: 12 + rng() * 25, shown: false, gone: false } : null,
      }
    }
    reset()

    const lit = (i) => i == null || s.lamps[i].level > 0

    function light(i) {
      const l = s.lamps[i]
      if (l.level > 0.97) return
      if (l.level <= 0) sound.play('flame', { volume: 0.35 })
      l.level = 1
      l.flare = 0.4
    }

    /** Every lamp between two points flares up as you pass. */
    function passed(a, b) {
      for (let i = 0; i < LAMPS; i += 1) if (lampX(i) >= Math.min(a, b) - 2.5 && lampX(i) <= Math.max(a, b) + 2.5) light(i)
    }

    function flit(dir) {
      if (s.thin > 0) return
      const from = s.x
      s.x = clamp(s.x + dir * FLIT, 6, W - 6)
      passed(from, s.x)
      // the mist you flit through scatters
      for (const m of s.mists) if (m.x + m.w > Math.min(from, s.x) && m.x - m.w < Math.max(from, s.x)) m.strength *= 0.3
      s.vx = dir * SPEED * 0.5
      s.thin = THIN
      s.trail = { from, to: s.x, t: 0.35 }
      sound.play('leaf', { volume: 0.25, rate: 1.8 })
    }

    function spawnWalker(pace) {
      // at first they all come from the same end; later from either
      const fromLeft = s.t < 20 ? true : rng() < 0.5
      const [least, more] = pace.pace
      s.walkers.push({ x: fromLeft ? -6 : W + 6, dir: fromLeft ? 1 : -1, v: least + rng() * more, fade: 0, state: 'walk', stopped: false, step: rng() * 6 })
    }

    function spawnMist() {
      const fromLeft = rng() < 0.5
      const thick = Math.min(1, 0.35 + s.t / 120)
      s.mists.push({ x: fromLeft ? -30 : W + 30, vx: (fromLeft ? 1 : -1) * (6 + rng() * 6 + s.t / 30), w: 18 + rng() * 22, strength: thick * (0.12 + rng() * 0.08) })
    }

    const mistAt = (x) => s.mists.reduce((sum, m) => sum + m.strength * Math.max(0, 1 - Math.abs(m.x - x) / m.w), 0)

    function end() {
      s.over = true
      const n = s.through
      finish({ score: s.score, keepsake: { through: n }, message: `Three were lost in the mist. You lit the way for ${n === 0 ? 'none' : n === 1 ? 'one' : n}.` })
    }

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        const pace = paceOf(s.t)

        // you: gliding, with a little drift; a tap glides you there, and a second tap flits you
        const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null
        if (tap) {
          if (s.t - s.lastTap < 0.35 && Math.abs(tap.x - s.x) > 6) flit(Math.sign(tap.x - s.x))
          s.target = tap.x
          s.lastTap = s.t
        }
        let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        if (dir) s.target = null
        else if (s.target != null) {
          dir = Math.abs(s.target - s.x) < 3 ? 0 : Math.sign(s.target - s.x)
          if (!dir) s.target = null
        }
        if (dir) s.face = dir
        if (input.taps.has('button')) flit(s.face)
        const top = SPEED * (1 - 0.55 * clamp(mistAt(s.x) / 0.2, 0, 1)) // the mist drags at you
        if (dir) s.vx = clamp(s.vx + dir * PUSH * dt, -top, top)
        else s.vx *= Math.max(0, 1 - 5 * dt)
        if (Math.abs(s.vx) > top) s.vx = Math.sign(s.vx) * Math.max(top, Math.abs(s.vx) - PUSH * dt)
        const from = s.x
        s.x = clamp(s.x + s.vx * dt, 6, W - 6)
        if (s.x === 6 || s.x === W - 6) s.vx = 0
        passed(from, s.x)
        s.thin = Math.max(0, s.thin - dt)
        if (s.trail && (s.trail.t -= dt) <= 0) s.trail = null

        // the mist, and the gusts it blows
        if ((s.nextMist -= dt) <= 0) {
          spawnMist()
          if (s.t > 50 && rng() < 0.35) spawnMist()
          s.nextMist = Math.max(1.6, 5 - s.t / 25) * (0.7 + rng() * 0.6)
        }
        for (const m of s.mists) m.x += m.vx * dt
        s.mists = s.mists.filter((m) => m.x > -60 && m.x < W + 60)
        if (pace.gusts && !s.gust && rng() < dt / 11) {
          const at = Math.floor(rng() * (LAMPS - 1))
          s.gust = { from: at, to: Math.min(LAMPS - 1, at + 1 + Math.floor(rng() * 2)), t: 0.7, blown: false }
          sound.play('leaf', { volume: 0.35, rate: 0.7 })
        }
        if (s.gust) {
          s.gust.t -= dt
          if (!s.gust.blown && s.gust.t <= 0.2) {
            // it comes through the trees, and snuffs them
            s.gust.blown = true
            for (let k = s.gust.from; k <= s.gust.to; k += 1) s.lamps[k].level = 0
            sound.play('hiss', { volume: 0.4 })
          }
          if (s.gust.t <= 0) s.gust = null
        }

        // the lamps burn down, faster in the mist
        s.lamps.forEach((l, k) => {
          l.flare = Math.max(0, l.flare - dt)
          if (l.level <= 0) return
          l.level -= (pace.burn + mistAt(lampX(k))) * dt
          if (l.level <= 0) {
            l.level = 0
            sound.play('hiss', { volume: 0.25 })
          }
        })

        // the walkers
        if ((s.nextWalker -= dt) <= 0) {
          if (s.walkers.filter((w) => w.state === 'walk' || w.state === 'wait').length < pace.walkers) spawnWalker(pace)
          s.nextWalker = pace.every * (0.7 + rng() * 0.6)
        }
        for (const w of s.walkers) {
          if (w.state === 'lost' || w.state === 'through') {
            w.fade += dt
            continue
          }
          const ahead = w.x + w.dir * w.v * dt
          // it walks on only where there's light: where it is, and where it's going
          if (lit(lampAt(w.x)) && lit(lampAt(ahead))) {
            w.state = 'walk'
            w.x = ahead
            w.step += w.v * dt * 0.5
            w.fade = Math.max(0, w.fade - dt / 2)
          } else {
            w.state = 'wait'
            w.stopped = true
            w.fade += dt / pace.fade
            if (w.fade >= 1) {
              w.state = 'lost'
              w.fade = 0
              s.lost += 1
              sound.chime(note(0, 130.8), { volume: 0.06, duration: 1.6 })
              if (s.lost >= LOSE) return end()
            }
          }
          if (w.x < -8 || w.x > W + 8) {
            w.state = 'through'
            w.fade = 0
            s.through += 1
            s.score += w.stopped ? 20 : 30
            sound.chime(note(4 + (s.through % 5)), { volume: 0.05, duration: 0.8 })
          }
        }
        s.walkers = s.walkers.filter((w) => !((w.state === 'lost' || w.state === 'through') && w.fade > 1.2))

        // the haunting: a lamp beyond the row that you never lit
        const ghost = s.ghost
        if (ghost && !ghost.gone && s.t > ghost.at) {
          ghost.shown = true
          if (s.x > W - 14) ghost.gone = true
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        const lampAtX = (x, level, flare = 0) => {
          px(g, x, 58, '#2a2422', 1, GROUND - 58) // the post
          px(g, x - 2, 52, '#3a3230', 5, 1)
          px(g, x - 1, 53, level > 0 ? '#ffd27a' : '#2a2422', 3, 4)
          px(g, x - 2, 57, '#3a3230', 5, 1)
          if (level > 0) {
            const flick = 0.85 + Math.sin(time * 13 + x) * 0.08
            glow(g, x, 55, 6 + level * 12 + flare * 10, [255, 200, 120], Math.min(1, 0.25 + level) * flick)
            glow(g, x, GROUND, 4 + 8 * level, [255, 190, 110], 0.3 * level)
          }
        }
        s.lamps.forEach((l, k) => lampAtX(lampX(k), clamp(l.level, 0, 1), l.flare))
        if (s.ghost?.shown && !s.ghost.gone) lampAtX(W - 3, 0.7)

        // the walkers: tall and pale, slow, heads bowed
        for (const w of s.walkers) {
          let alpha = 0.85
          if (w.state === 'wait') alpha = 0.85 * (1 - w.fade * 0.8) * (Math.floor(time * 8) % 4 ? 1 : 0.7)
          if (w.state === 'lost' || w.state === 'through') alpha = 0.85 * Math.max(0, 1 - w.fade / 1.2)
          alpha *= clamp(Math.min(w.x + 8, W + 8 - w.x) / 14, 0, 1) // out of the mist, and back into it
          if (alpha <= 0.02) continue
          const x = Math.round(w.x)
          const rise = w.state === 'lost' ? Math.round(w.fade * 10) : 0 // the lost thin away upwards
          const c = (a) => `rgba(206,214,228,${(alpha * a).toFixed(2)})`
          px(g, x - 1, GROUND - 15 - rise, c(1), 3, 10)
          px(g, x - 1 + (w.dir > 0 ? 1 : 0), GROUND - 17 - rise, c(1), 2, 2) // the bowed head
          if (w.state !== 'lost') {
            const stride = w.state === 'walk' ? Math.round(Math.sin(w.step)) : 0
            px(g, x - 1 + stride, GROUND - 5, c(0.8), 1, 5)
            px(g, x + 1 - stride, GROUND - 5, c(0.8), 1, 5)
          } else for (let k = 0; k < 4; k += 1) px(g, x - 2 + ((k * 3 + Math.floor(time * 6)) % 5), GROUND - 18 - rise - k * 2, c(0.5))
        }

        // the mist banks
        for (const m of s.mists) {
          for (let y = 40; y < GROUND + 4; y += 2) {
            for (let dx = -m.w; dx <= m.w; dx += 3) {
              const k = 1 - Math.abs(dx) / m.w
              if ((Math.floor(dx + y + time * 3) & 3) === 0) px(g, m.x + dx, y + Math.sin(time + dx * 0.2) * 2, `rgba(190,200,215,${(0.25 * k * clamp(m.strength / 0.12, 0.3, 1.2)).toFixed(2)})`, 2, 1)
            }
          }
        }
        if (s.gust) for (let k = s.gust.from; k <= s.gust.to; k += 1) px(g, lampX(k) - 8 - Math.round(s.gust.t * 20), 50 + (k % 3) * 3, 'rgba(220,225,235,0.45)', 16, 1)

        // you: a shade, floating, with a small flame; thin for a moment after a flit
        if (s.trail) {
          // a flit leaves only wisps behind
          for (let k = 1; k <= 9; k += 1) {
            const x = s.trail.from + ((s.trail.to - s.trail.from) * k) / 10
            px(g, x, GROUND - 9 + ((k * 5) % 3) - 1, `rgba(150,144,136,${(s.trail.t * 1.6).toFixed(2)})`)
          }
        }
        // smaller than the walkers, grey, no feet, and carrying the only flame on the avenue
        const x = Math.round(s.x)
        const y = GROUND - 5 + Math.round(Math.sin(time * 3) * 1.2)
        g.globalAlpha = s.thin > 0 ? 0.35 + 0.15 * Math.sin(time * 20) : 0.92
        px(g, x - 1, y - 8, '#8e8880', 3, 5)
        px(g, x - 1, y - 10, '#b4aea4', 2, 2)
        px(g, x - (s.face > 0 ? 1 : -1), y - 3, '#6e6a64', 2, 1) // trailing away to nothing below
        px(g, x - (s.face > 0 ? 1 : -1) * 2, y - 2, '#5a5652', 1, 1)
        g.globalAlpha = 1
        const fx = x + 2 * s.face
        glow(g, fx, y - 8, 5, [255, 180, 90], s.thin > 0 ? 0.5 : 0.95)
        px(g, fx, y - 9, '#ffd080', 1, 2)
        px(g, fx, y - 8, '#fff2c8')

        // the lost, as snuffed flames in the corner
        for (let k = 0; k < LOSE; k += 1) px(g, 4 + k * 5, 4, k < s.lost ? '#3a3230' : '#d0d6e0', 3, 3)
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.walkers.some((w) => w.state === 'wait')
          ? 'One waits at a dark lamp.'
          : `${s.through} through${s.lost ? ` · ${s.lost} lost` : ''}`,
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

  /** The keepsake: a small flame for each walker you lit through (or, from before, each 10 s all lit). */
  drawKeepsake(g, { through, seconds = 0 }, w, h) {
    const count = through ?? Math.ceil(seconds / 10)
    const n = Math.min(12, Math.max(1, count))
    for (let k = 0; k < n; k += 1) {
      const x = 6 + k * 5
      g.fillStyle = '#3a3230'
      g.fillRect(x, h / 2, 1, 10)
      g.fillStyle = '#ffd27a'
      g.fillRect(x - 1, h / 2 - 3, 3, 3)
    }
    g.fillStyle = '#3a2414'
    g.font = '8px Georgia, serif'
    g.fillText(through != null ? `${through} through` : `${seconds}s`, 6, h - 6)
  },
}
