/**
 * Under the Log (The Fallen Oak). A rush of tiny games at the old oak, soft with moss and full of
 * small lives, each a few seconds long with a single word to go on: ROLL! the log over; CUP! the red
 * eft (gently: a grab is too rough); COUNT! the beetles you glimpsed; FIND! the salamander in the
 * litter; EASE IT DOWN! without squashing the slug; HUSH! (the wood frog is asleep); RIGHT IT! (a
 * beetle on its back); MOSS! back over the torn patch; JUMP! the black wood beetle hunting you, a
 * cricket. Every four, they come faster; every eighth, a longer one: roll the log and catch
 * everything that scatters, gently, before it gets away (clear it and you get a life back). Miss four
 * and the run is over.
 *
 * The haunting: once, under the log, is a small carved figure. When you roll it again, it's gone.
 */
import { banded, clamp, note, paint, px, TAU } from './kit.js'

const W = 160
const H = 120
export const LIVES = 4
export const BOSS_EVERY = 8
export const FASTER_EVERY = 4
const LOG = { x: 40, y: 52, w: 80, h: 14 }
export const CREATURES = {
  beetle: { speed: 34, points: 10, color: '#2a2a34', w: 2, h: 2 },
  centipede: { speed: 30, points: 15, color: '#8a4a2a', w: 6, h: 1 },
  eft: { speed: 14, points: 20, color: '#e0582a', w: 5, h: 2 },
  slug: { speed: 6, points: 5, color: '#8a7a5a', w: 4, h: 2 },
  salamander: { speed: 20, points: 25, color: '#2a2a3a', w: 6, h: 2, spots: '#e8c840' },
}
const KINDS = Object.keys(CREATURES)
// the field guide's page: everything under (and on) the log
const GUIDE = { ...CREATURES, frog: { color: '#7a6a3a', w: 4, h: 3 }, cricket: { color: '#5a4a2a', w: 5, h: 2 } }

// ---- a small pixel lettering, for the words ----

const GLYPHS = {
  A: ['010', '101', '111', '101', '101'], C: ['011', '100', '100', '100', '011'], D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'], F: ['111', '100', '110', '100', '100'], G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'], I: ['111', '010', '010', '010', '111'], J: ['001', '001', '001', '101', '010'],
  L: ['100', '100', '100', '100', '111'], M: ['101', '111', '111', '101', '101'], N: ['110', '101', '101', '101', '101'],
  O: ['010', '101', '101', '101', '010'], P: ['110', '101', '110', '100', '100'], R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'], T: ['111', '010', '010', '010', '010'], U: ['101', '101', '101', '101', '111'],
  W: ['101', '101', '101', '111', '101'], Z: ['111', '001', '010', '100', '111'], '!': ['010', '010', '010', '000', '010'],
  1: ['010', '110', '010', '010', '111'], 2: ['110', '001', '010', '100', '111'], 3: ['110', '001', '010', '001', '110'],
  4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '110', '001', '110'], 6: ['011', '100', '110', '101', '010'],
  7: ['111', '001', '010', '010', '010'], 8: ['010', '101', '010', '101', '010'], 9: ['010', '101', '011', '001', '110'],
}
const wordWidth = (text, k = 1) => text.length * 4 * k - k
function letters(g, text, x, y, color, k = 1) {
  for (const ch of String(text)) {
    const rows = GLYPHS[ch]
    if (rows) rows.forEach((row, ry) => [...row].forEach((bit, rx) => bit === '1' && px(g, x + rx * k, y + ry * k, color, k, k)))
    x += 4 * k
  }
}

// ---- the ground, the log, the small lives ----

function litterCanvas() {
  return paint(W, H, (x, y) => {
    const leaf = (x * 11 + y * 7) % 17 < 4
    return banded([[0, '#3a2a18'], [1, '#22180e']], ((x * 3 + y * 5) % 19) / 19, x, y, { spread: 0.1 }).map((v, i) => (leaf ? v + [26, 14, 0][i] : v))
  })
}

function drawLog(g, x, y, w, h, { moss = true, bare = null } = {}) {
  px(g, x, y, '#5a3e24', w, h)
  px(g, x, y, '#7a5634', w, 2)
  px(g, x, y + h - 1, '#3a2614', w, 1)
  if (moss) for (let k = 0; k < Math.floor(w / 9); k += 1) px(g, x + 4 + k * 9, y + 3 + (k % 3), '#4a6a34', 5, 2)
  if (bare) px(g, bare.x, bare.y, '#7a5a3a', bare.w, bare.h)
  px(g, x - 3, y + 2, '#8a6a44', 3, h - 4) // the cut end, with its rings
  px(g, x - 2, y + h / 2 - 1, '#6a4a2c', 1, 2)
}

/** The damp, paler ground where the log lay, threaded with pale roots. */
function drawUnder(g) {
  px(g, LOG.x, LOG.y, '#5a4430', LOG.w, LOG.h)
  px(g, LOG.x, LOG.y, '#4a3624', LOG.w, 2)
  for (let k = 0; k < 6; k += 1) px(g, LOG.x + 5 + k * 13, LOG.y + 3 + ((k * 5) % 8), '#9a8464', 7 + (k % 3) * 2, 1)
}

function drawCritter(g, kind, x, y, a = 0, time = 0) {
  const k = CREATURES[kind]
  const horiz = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))
  px(g, x - k.w / 2, y - k.h / 2, k.color, horiz ? k.w : k.h, horiz ? k.h : k.w)
  if (kind === 'beetle') px(g, x - k.w / 2, y - k.h / 2, '#7a7a96') // a shine on its back
  if (k.spots && Math.floor(time * 4) % 2) px(g, x, y, k.spots)
}

function drawHand(g, h, grab = false) {
  px(g, h.x - 3, h.y - 1, grab ? '#e8a090' : '#ece6da', 6, grab ? 4 : 2)
  if (!grab) {
    px(g, h.x - 4, h.y - 3, '#ece6da', 1, 3)
    px(g, h.x + 3, h.y - 3, '#ece6da', 1, 3)
  }
}

// ---- input, the same for every tiny game ----

/** What was pressed this frame: Space, a tap (and where), or an arrow. */
function read(input) {
  const tap = input.pressed && input.pointer && !input.taps.has('button') ? input.pointer : null
  return { press: !!input.pressed, tap, space: input.taps.has('button'), left: input.taps.has('left'), right: input.taps.has('right'), up: input.taps.has('up'), down: input.taps.has('down') }
}

/**
 * Move a hand (or anything held) with the arrows, or to where the pointer moves, touches or taps (a
 * mouse just resting somewhere doesn't pull it about, and nor does pressing Space).
 */
function steer(m, input, dt, speed) {
  m.hand.x = clamp(m.hand.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * speed * dt, 2, W - 2)
  m.hand.y = clamp(m.hand.y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * speed * dt, 2, H - 2)
  const p = input.pointer
  const moved = p && m.lastPointer && (p.x !== m.lastPointer.x || p.y !== m.lastPointer.y)
  const tapped = input.pressed && !input.taps.has('button')
  if (p && (input.touching || tapped || moved)) {
    m.hand.x = p.x
    m.hand.y = p.y
  }
  m.lastPointer = p ? { x: p.x, y: p.y } : null
}

const rand = (ctx, a, b) => a + ctx.rng() * (b - a)

// ---- the tiny games ----
// Each: word; how long (at the start: it shortens as things speed up); what running out of time
// means; setup(ctx); update(m, dt, input, ctx) → 'win' | 'lose' | undefined; draw(g, m, time, ctx).

export const TINY = {
  roll: {
    word: 'ROLL!',
    hint: 'Tap Space (or the log) as fast as you can.',
    time: 3.2,
    timeout: 'lose',
    setup: (ctx) => ({ heave: 0, rolled: false, t: 0, figure: ctx.figure() }),
    update(m, dt, input) {
      m.t += dt
      if (m.rolled) return 'win'
      if (read(input).press) m.heave += 0.16
      m.heave = Math.max(0, m.heave - 0.22 * dt)
      if (m.heave >= 1) {
        m.rolled = true
        return 'win'
      }
    },
    draw(g, m, time) {
      if (m.rolled) {
        drawUnder(g) // the damp patch where it lay
        if (m.figure) {
          // the haunting: a small carved figure
          px(g, LOG.x + LOG.w / 2 - 1, LOG.y + 2, '#c8b088', 3, 6)
          px(g, LOG.x + LOG.w / 2 - 1, LOG.y, '#d8c098', 2, 2)
        }
        for (let k = 0; k < 5; k += 1) drawCritter(g, KINDS[k], LOG.x + 10 + k * 14 + Math.sin(time * 6 + k) * 2, LOG.y + 7, k, time)
        drawLog(g, LOG.x, LOG.y - 16, LOG.w, LOG.h)
      } else {
        const rock = Math.round(Math.sin(time * 22) * m.heave * 2)
        drawLog(g, LOG.x, LOG.y - Math.round(m.heave * 3) + rock, LOG.w, LOG.h)
      }
    },
  },

  cup: {
    word: 'CUP!',
    hint: 'Get your hand over the eft and tap. Gently: don’t hold.',
    time: 3.4,
    timeout: 'lose',
    setup(ctx) {
      const fromLeft = ctx.rng() < 0.5
      return { hand: { x: 80, y: 96 }, eft: { x: fromLeft ? 10 : W - 10, y: rand(ctx, 30, 80), a: fromLeft ? rand(ctx, -0.6, 0.6) : Math.PI + rand(ctx, -0.6, 0.6), wiggle: 0 }, holdT: 0 }
    },
    update(m, dt, input, ctx) {
      steer(m, input, dt, 110 * ctx.tempo)
      const e = m.eft
      e.wiggle += dt * 6
      e.a += Math.sin(e.wiggle) * dt * 1.6
      e.x += Math.cos(e.a) * 16 * ctx.tempo * dt
      e.y = clamp(e.y + Math.sin(e.a) * 16 * ctx.tempo * dt, 14, H - 10)
      if (e.x < -4 || e.x > W + 4) return 'lose'
      m.holdT = input.held ? m.holdT + dt : 0
      if (m.holdT > 0.35) {
        ctx.say('Too rough: it slipped away.')
        return 'lose'
      }
      if (read(input).press && Math.hypot(m.hand.x - e.x, m.hand.y - e.y) < 8) {
        ctx.found('eft')
        return 'win'
      }
    },
    draw(g, m, time) {
      drawCritter(g, 'eft', m.eft.x, m.eft.y, m.eft.a, time)
      drawHand(g, m.hand, m.holdT > 0.35)
    },
  },

  count: {
    word: 'COUNT!',
    hint: 'How many beetles? ← → to choose, Space (or tap the number).',
    time: 4,
    timeout: 'lose',
    setup(ctx) {
      const n = 2 + Math.floor(ctx.rng() * Math.min(6, 3 + ctx.tempo * 2))
      const gap = (LOG.w - 16) / n
      const beetles = Array.from({ length: n }, (_, i) => ({ x: LOG.x + 8 + gap * (i + 0.5) + (ctx.rng() - 0.5) * gap * 0.4, y: LOG.y + 4 + Math.floor(ctx.rng() * 7) }))
      const choices = [n - 1, n, n + 1].filter((v) => v >= 1)
      for (let i = choices.length - 1; i > 0; i -= 1) {
        const j = Math.floor(ctx.rng() * (i + 1))
        ;[choices[i], choices[j]] = [choices[j], choices[i]]
      }
      return { n, beetles, choices, pick: 0, t: 0, show: 1 / ctx.tempo }
    },
    box: (m, i) => ({ x: 80 + (i - (m.choices.length - 1) / 2) * 26 - 8, y: 88, w: 16, h: 16 }),
    update(m, dt, input) {
      m.t += dt
      if (m.t < m.show) return
      const r = read(input)
      if (r.left) m.pick = (m.pick + m.choices.length - 1) % m.choices.length
      if (r.right) m.pick = (m.pick + 1) % m.choices.length
      let chosen = null
      if (r.tap) {
        m.choices.forEach((_, i) => {
          const b = TINY.count.box(m, i)
          if (r.tap.x >= b.x - 2 && r.tap.x <= b.x + b.w + 2 && r.tap.y >= b.y - 2 && r.tap.y <= b.y + b.h + 2) chosen = i
        })
      } else if (r.space) chosen = m.pick
      if (chosen == null) return
      return m.choices[chosen] === m.n ? 'win' : 'lose'
    },
    draw(g, m, time, ctx) {
      if (ctx.intro) return drawLog(g, LOG.x, LOG.y, LOG.w, LOG.h) // (no counting before it starts)
      if (m.t < m.show) {
        drawUnder(g)
        for (const b of m.beetles) drawCritter(g, 'beetle', b.x, b.y, 0, time)
        drawLog(g, LOG.x, LOG.y - 16, LOG.w, LOG.h)
        return
      }
      drawLog(g, LOG.x, LOG.y, LOG.w, LOG.h)
      m.choices.forEach((v, i) => {
        const b = TINY.count.box(m, i)
        px(g, b.x, b.y, i === m.pick ? '#e8dcc0' : '#5a4a34', b.w, b.h)
        px(g, b.x + 1, b.y + 1, '#2a1e12', b.w - 2, b.h - 2)
        letters(g, String(v), b.x + 5, b.y + 3, i === m.pick ? '#f0e6cc' : '#a8987a', 2)
      })
    },
  },

  find: {
    word: 'FIND!',
    hint: 'The salamander’s spots blink in the litter: tap it (or move your hand there, Space).',
    time: 3.6,
    timeout: 'lose',
    setup: (ctx) => ({ hand: { x: 80, y: 60 }, at: { x: rand(ctx, 20, W - 20), y: rand(ctx, 22, H - 16) }, flecks: Array.from({ length: 90 }, () => ({ x: rand(ctx, 0, W), y: rand(ctx, 12, H), c: ctx.rng() < 0.5 ? '#5a3a1e' : '#4a3a24', w: 2 + Math.floor(ctx.rng() * 4) })) }),
    update(m, dt, input, ctx) {
      steer(m, input, dt, 110 * ctx.tempo)
      if (read(input).press && Math.hypot(m.hand.x - m.at.x, m.hand.y - m.at.y) < 8) {
        ctx.found('salamander')
        return 'win'
      }
    },
    draw(g, m, time) {
      for (const f of m.flecks) px(g, f.x, f.y, f.c, f.w, 1)
      // the salamander, the colour of the litter, but for its spots
      px(g, m.at.x - 3, m.at.y, '#3a2a1a', 7, 2)
      if (time % 0.7 < 0.22) {
        px(g, m.at.x - 2, m.at.y, '#e8c840')
        px(g, m.at.x + 1, m.at.y + 1, '#e8c840')
        px(g, m.at.x + 3, m.at.y, '#e8c840')
      }
      drawHand(g, m.hand)
    },
  },

  ease: {
    word: 'EASE IT DOWN!',
    hint: 'Hold to lower the log, but not onto the slug: let it all the way down once it’s out.',
    time: 4.5,
    timeout: 'lose',
    setup: () => ({ gap: 16, slug: { x: LOG.x + LOG.w - 12 }, squashed: false }),
    update(m, dt, input, ctx) {
      const s = m.slug
      s.x += 5 * ctx.tempo * dt
      const under = s.x - 3 < LOG.x + LOG.w
      if (input.held) m.gap = Math.max(0, m.gap - 11 * ctx.tempo * dt)
      if (under && m.gap < 4) {
        m.squashed = true
        ctx.say('Squashed!')
        return 'lose'
      }
      if (m.gap <= 0 && !under) {
        ctx.found('slug')
        return 'win'
      }
    },
    draw(g, m) {
      const ground = 86
      px(g, 0, ground, '#2a1e10', W, H - ground)
      drawLog(g, LOG.x, ground - LOG.h - m.gap, LOG.w, LOG.h)
      const s = m.slug
      px(g, s.x - 3, ground - 3, '#a8946a', 7, 3)
      px(g, s.x + 3, ground - 5, '#a8946a', 1, 2) // feelers
      px(g, s.x + 2, ground - 5, '#a8946a', 1, 2)
      if (m.squashed) px(g, s.x - 4, ground - 1, '#6a5a3a', 9, 1)
    },
  },

  hush: {
    word: 'HUSH!',
    hint: 'The wood frog is asleep. Don’t touch anything.',
    time: 2.6,
    timeout: 'win',
    setup: (ctx) => ({ fly: { x: rand(ctx, 20, 140), y: rand(ctx, 20, 40), a: 0 }, woke: false }),
    update(m, dt, input, ctx) {
      const f = m.fly
      f.a += dt * 7
      f.x = clamp(f.x + Math.cos(f.a * 1.3) * 40 * dt, 10, W - 10)
      f.y = clamp(f.y + Math.sin(f.a) * 30 * dt, 10, 60)
      const r = read(input)
      if (r.press || r.left || r.right || r.up || r.down) {
        m.woke = true
        ctx.say('The frog woke, and hopped away.')
        return 'lose'
      }
    },
    onWin: (ctx) => ctx.found('frog'),
    draw(g, m, time) {
      drawLog(g, LOG.x, LOG.y, LOG.w, LOG.h)
      const x = 76
      const y = LOG.y - 4
      px(g, x, y, '#7a6a3a', 8, 4) // the frog, curled up on the moss
      px(g, x + 1, y - 1, '#8a7a44', 6, 1)
      px(g, x + 1, y + 1, '#2a2010', 2, 1) // its eyes, shut
      px(g, x + 5, y + 1, '#2a2010', 2, 1)
      for (let k = 0; k < 3; k += 1) letters(g, 'Z', x + 9 + k * 4, y - 6 - k * 4 - Math.round((time * 3) % 3), `rgba(232,228,210,${(0.7 - k * 0.2).toFixed(2)})`)
      px(g, m.fly.x, m.fly.y, '#1a1a20', 2, 1)
      if (Math.floor(time * 20) % 2) px(g, m.fly.x, m.fly.y - 1, 'rgba(220,230,240,0.6)', 2, 1)
    },
  },

  rightit: {
    word: 'RIGHT IT!',
    hint: 'It rocks on its back: press the way it’s leaning (or tap that side).',
    time: 3.2,
    timeout: 'lose',
    setup: (ctx) => ({ t: rand(ctx, 0, 3), flipped: false }),
    tilt: (m, ctx) => Math.sin(m.t * 5 * ctx.tempo),
    update(m, dt, input, ctx) {
      m.t += dt
      const r = read(input)
      let way = r.left ? -1 : r.right ? 1 : 0
      if (r.tap) way = r.tap.x < 80 ? -1 : 1
      if (!way) return
      const tilt = TINY.rightit.tilt(m, ctx)
      if (Math.sign(tilt) === way && Math.abs(tilt) > 0.35) {
        m.flipped = true
        ctx.found('beetle')
        return 'win'
      }
      ctx.say('It rocked the other way.')
      return 'lose'
    },
    draw(g, m, time, ctx) {
      const cx = 80
      const ground = 84
      const tilt = m.flipped ? 0 : TINY.rightit.tilt(m, ctx)
      px(g, 0, ground, '#2a1e10', W, H - ground)
      if (m.flipped) {
        // right way up, and off it goes
        px(g, cx - 12, ground - 10, '#1e1e28', 24, 10)
        px(g, cx - 11, ground - 11, '#3a3a4c', 22, 1)
        px(g, cx, ground - 10, '#4a4a5e', 1, 10)
        px(g, cx - 9, ground - 8, '#6a6a86', 3, 1)
        for (let k = 0; k < 3; k += 1) {
          px(g, cx - 14, ground - 7 + k * 3, '#141418', 2, 1)
          px(g, cx + 12, ground - 7 + k * 3, '#141418', 2, 1)
        }
        return
      }
      // a big beetle on its back: its round shell rocks on the ground, its legs wave in the air
      const cols = []
      for (let col = -12; col < 12; col += 1) {
        const r = Math.sqrt(Math.max(0, 1 - ((col + 0.5) / 12) ** 2)) * 6
        cols.push({ col, r, bottom: -(6 - r) + (col + 0.5) * tilt * 0.4 })
      }
      const drop = Math.max(...cols.map((c) => c.bottom)) // keep it touching the ground
      const top = (c) => Math.round(ground + c.bottom - drop - (5 + c.r))
      for (const c of cols) {
        const y = top(c)
        px(g, cx + c.col, y, '#1e1e28', 1, Math.round(ground + c.bottom - drop) - y)
        px(g, cx + c.col, y, '#3a3a4c', 1, 1) // its pale underside, facing up
      }
      for (let k = 0; k < 3; k += 1) {
        const c = cols[5 + k * 7]
        const y = top(c)
        const wave = Math.round(Math.sin(time * 18 + k * 2) * 2)
        px(g, cx + c.col - 1, y - 4 + wave, '#141418', 1, 4)
        px(g, cx + c.col - 2, y - 5 + wave, '#141418', 1, 1)
        px(g, cx + c.col + 1, y - 3 - wave, '#141418', 1, 3)
        px(g, cx + c.col + 2, y - 4 - wave, '#141418', 1, 1)
      }
      // which way it's leaning, as a little shove of dust
      if (Math.abs(tilt) > 0.35) px(g, cx + Math.sign(tilt) * 14, ground - 1, '#6a5a3a', 2, 1)
    },
  },

  moss: {
    word: 'MOSS!',
    hint: 'Move the moss over the bare patch (arrows, or drag it), and press it down.',
    time: 3.8,
    timeout: 'lose',
    setup(ctx) {
      const bare = { x: Math.round(rand(ctx, 40, 110)), y: 52 }
      let hx = rand(ctx, 30, 130)
      if (Math.abs(hx - bare.x) < 25) hx = bare.x > 80 ? bare.x - 50 : bare.x + 50
      return { bare, hand: { x: hx, y: rand(ctx, 70, 100) }, laid: false }
    },
    update(m, dt, input, ctx) {
      steer(m, input, dt, 90 * ctx.tempo)
      const r = read(input)
      const close = Math.abs(m.hand.x - (m.bare.x + 5)) < 4 && Math.abs(m.hand.y - (m.bare.y + 3)) < 4
      if ((r.space || (r.tap && close) || (!input.touching && m.wasTouching)) && close) {
        m.laid = true
        return 'win'
      }
      m.wasTouching = input.touching
    },
    draw(g, m) {
      drawLog(g, 30, 44, 100, 20, { moss: true, bare: { x: m.bare.x, y: m.bare.y, w: 10, h: 6 } })
      const h = m.laid ? { x: m.bare.x + 5, y: m.bare.y + 3 } : m.hand
      px(g, h.x - 5, h.y - 3, '#4a7a34', 10, 6)
      px(g, h.x - 4, h.y - 4, '#6a9a44', 8, 1)
      for (let k = 0; k < 4; k += 1) px(g, h.x - 4 + k * 3, h.y - 5, '#7aaa4a', 1, 2)
    },
  },

  jump: {
    word: 'JUMP!',
    hint: 'You’re the cricket: Space (or tap) to jump the beetle.',
    time: 3.4,
    timeout: 'win',
    setup(ctx) {
      const beetles = [{ x: W + 6 }]
      // a second, far enough behind to land and jump again
      if (ctx.tempo > 1.2) beetles.push({ x: W + 6 + 78 * ctx.tempo * rand(ctx, 0.85, 1.1) })
      return { y: 0, vy: 0, beetles, hit: false }
    },
    update(m, dt, input, ctx) {
      if (read(input).press && m.y === 0) m.vy = 95
      if (m.y > 0 || m.vy > 0) {
        m.y = Math.max(0, m.y + m.vy * dt)
        m.vy -= 300 * dt
        if (m.y === 0) m.vy = 0
      }
      for (const b of m.beetles) {
        b.x -= 78 * ctx.tempo * dt
        if (Math.abs(b.x - 41) < 9 && m.y < 5) {
          m.hit = true
          ctx.say('The beetle got you.')
          return 'lose'
        }
      }
      if (m.beetles.every((b) => b.x < 20)) {
        ctx.found('cricket')
        return 'win'
      }
    },
    draw(g, m, time) {
      const ground = 88
      px(g, 0, ground, '#2a1e10', W, H - ground)
      // the cricket: a pale cave cricket, hunched, long-legged, long feelers
      const y = ground - 5 - Math.round(m.y)
      px(g, 36, y, '#b89a64', 9, 4)
      px(g, 37, y - 1, '#c8aa74', 6, 1) // its humped back
      px(g, 35, y + 1, '#a88a54', 2, 2) // head
      px(g, 33, y - 1, '#b89a64', 2, 1) // feelers, sweeping back over it
      px(g, 31, y - 3, '#b89a64', 2, 1)
      px(g, 30, y - 5, '#a88a54', 1, 2)
      px(g, 42, y - 3, '#8a6a3a', 2, 4) // the big back leg, folded to spring
      px(g, 44, y + 1, '#8a6a3a', 2, 3)
      px(g, 37, y + 4, '#8a6a3a', 1, 1)
      px(g, 40, y + 4, '#8a6a3a', 1, 1)
      for (const b of m.beetles) {
        // the black wood beetle, shining as it comes, jaws first
        px(g, b.x - 6, ground - 6, '#141418', 13, 6)
        px(g, b.x - 5, ground - 7, '#22222c', 11, 1)
        px(g, b.x, ground - 7, '#3a3a4a', 1, 6) // the line down its back
        px(g, b.x - 3 + (Math.floor(time * 10) % 2), ground - 6, '#7a7a96', 2, 1) // a glint
        px(g, b.x - 9, ground - 5, '#0a0a0e', 3, 1) // jaws
        px(g, b.x - 9, ground - 3, '#0a0a0e', 3, 1)
        for (let k = 0; k < 3; k += 1) px(g, b.x - 4 + k * 4 + (Math.floor(time * 20 + k) % 2), ground - 1, '#0a0a0e', 1, 1)
      }
    },
  },
}

/** The boss: roll the log, and catch everything that scatters, gently, before it gets away. */
export const BOSS = {
  word: 'CATCH THEM!',
  hint: 'Tap each one (or move your hand there, Space), gently: a hold is a grab, and scares the rest.',
  time: 16,
  timeout: 'lose',
  allowed: 2, // this many may get away
  setup(ctx) {
    const n = 4 + ctx.bosses
    const critters = Array.from({ length: n }, () => {
      const kind = KINDS[Math.floor(ctx.rng() * KINDS.length)]
      return { kind, x: LOG.x + 8 + ctx.rng() * (LOG.w - 16), y: LOG.y + LOG.h / 2 + (ctx.rng() - 0.5) * 6, a: ctx.rng() * TAU, speed: CREATURES[kind].speed * (0.8 + ctx.rng() * 0.4), wiggle: ctx.rng() * 6, gone: false }
    })
    return { hand: { x: 80, y: 96 }, critters, holdT: 0, scared: false, escaped: 0, caught: 0, figure: ctx.figure() }
  },
  update(m, dt, input, ctx) {
    steer(m, input, dt, 110)
    if (read(input).press) {
      let best = null
      for (const c of m.critters) {
        if (c.gone) continue
        const d = Math.hypot(c.x - m.hand.x, c.y - m.hand.y)
        if (d < 7 && (!best || d < best.d)) best = { c, d }
      }
      if (best) {
        best.c.gone = true
        m.caught += 1
        ctx.found(best.c.kind)
        ctx.sound.chime(note(KINDS.indexOf(best.c.kind) + 2), { volume: 0.05, duration: 0.4 })
      }
    }
    m.holdT = input.held ? m.holdT + dt : 0
    if (m.holdT > 0.35 && !m.scared) {
      m.scared = true
      ctx.say('Too rough: the rest bolt.')
    }
    for (const c of m.critters) {
      if (c.gone) continue
      c.wiggle += dt * 6
      const v = c.speed * (m.scared ? 1.8 : 1)
      c.a += Math.sin(c.wiggle) * dt * 1.5
      c.x += Math.cos(c.a) * v * dt
      c.y += Math.sin(c.a) * v * dt
      if (c.x < -4 || c.x > W + 4 || c.y < 10 || c.y > H + 4) {
        c.gone = true
        m.escaped += 1
        ctx.sound.play('leaf', { volume: 0.12, rate: 1.6 })
      }
    }
    if (m.escaped > BOSS.allowed) return 'lose'
    if (m.critters.every((c) => c.gone)) return 'win'
  },
  draw(g, m, time) {
    drawUnder(g)
    if (m.figure) {
      px(g, LOG.x + LOG.w / 2 - 1, LOG.y + 2, '#c8b088', 3, 6)
      px(g, LOG.x + LOG.w / 2 - 1, LOG.y, '#d8c098', 2, 2)
    }
    drawLog(g, LOG.x, LOG.y - 16, LOG.w, LOG.h)
    for (const c of m.critters) if (!c.gone) drawCritter(g, c.kind, c.x, c.y, c.a, time)
    drawHand(g, m.hand, m.holdT > 0.35)
    for (let k = 0; k <= BOSS.allowed; k += 1) px(g, W - 6 - k * 5, 14, k < m.escaped ? '#3a2a1a' : '#8a7a5a', 3, 3)
  },
}

/** How fast things go after this many cleared: a little faster every four. */
export const tempoAfter = (cleared) => Math.min(2, 1 + 0.13 * Math.floor(cleared / FASTER_EVERY))

export const UNDER_THE_LOG = {
  id: 'underlog',
  title: 'Under the Log',
  size: [W, H],
  controls: 'dirs',
  help: 'A rush of tiny games: one word for each, a few seconds to do it · arrows, Space, or tap · miss four and it’s over',
  fieldNote: 'A rotting log can be home to hundreds of kinds of living things.',
  sounds: ['leaf', 'knock'],

  create({ sound, finish, rng = Math.random }) {
    const back = litterCanvas()
    let s

    function reset() {
      s = {
        lives: LIVES,
        cleared: 0,
        sinceBoss: 0,
        bosses: 0,
        score: 0,
        phase: 'intro',
        t: 0,
        key: null,
        game: null,
        m: null,
        bag: [],
        last: null,
        result: null,
        said: '',
        saidT: 0,
        found: new Set(),
        rolls: 0,
        figureAt: rng() < 0.45 ? 1 + Math.floor(rng() * 3) : -1, // which roll shows the carved figure, if any
        faster: false,
        over: false,
        message: '',
      }
      next()
    }

    const ctx = {
      rng,
      sound,
      get tempo() {
        return s.game === BOSS ? 1 : tempoAfter(s.cleared)
      },
      get bosses() {
        return s.bosses
      },
      get intro() {
        return s.phase === 'intro'
      },
      found: (kind) => s.found.add(kind),
      say(text) {
        s.said = text
        s.saidT = 1.6
      },
      figure() {
        // the haunting: once, a carved figure lies under the log; the next roll, it's gone
        s.rolls += 1
        return s.rolls === s.figureAt
      },
    }

    function next() {
      const before = tempoAfter(Math.max(0, s.cleared - 1))
      if (s.sinceBoss >= BOSS_EVERY) {
        s.key = 'boss'
        s.game = BOSS
        s.sinceBoss = 0
      } else {
        if (!s.bag.length) {
          s.bag = Object.keys(TINY)
          for (let i = s.bag.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rng() * (i + 1))
            ;[s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]
          }
          if (s.bag[s.bag.length - 1] === s.last) s.bag.unshift(s.bag.pop())
        }
        s.key = s.bag.pop()
        s.game = TINY[s.key]
      }
      s.last = s.key
      s.m = s.game.setup(ctx)
      s.phase = 'intro'
      s.t = 0
      s.result = null
      s.faster = s.cleared > 0 && s.game !== BOSS && tempoAfter(s.cleared) > before && s.cleared % FASTER_EVERY === 0
      if (s.faster) sound.chime(note(8), { volume: 0.05, duration: 0.3 })
    }

    function settle(result) {
      s.phase = 'result'
      s.t = 0
      s.result = result
      if (result === 'win') {
        s.game.onWin?.(ctx)
        if (s.game === BOSS) {
          s.bosses += 1
          s.score += 50
          s.lives = Math.min(LIVES, s.lives + 1)
        } else {
          s.cleared += 1
          s.sinceBoss += 1
          s.score += 10 + Math.round((tempoAfter(s.cleared - 1) - 1) * 20)
        }
        ;[0, 2, 4].forEach((k, i) => sound.chime(note(k + 2), { volume: 0.04, delay: i * 0.06, duration: 0.25 }))
      } else {
        s.lives -= 1
        if (s.game === BOSS) s.sinceBoss = 0
        sound.play('knock', { volume: 0.3, rate: 0.7 })
      }
    }

    function end() {
      s.over = true
      const n = s.cleared
      s.message = `${n} tiny game${n === 1 ? '' : 's'}${s.bosses ? `, and ${s.bosses} log${s.bosses === 1 ? '' : 's'} full of small lives` : ''}. The oak settles back into the moss.`
      finish({ score: s.score, keepsake: { kinds: [...s.found] }, message: s.message })
    }

    reset()

    return {
      update(dt, input) {
        if (s.over) return
        s.t += dt
        s.saidT = Math.max(0, s.saidT - dt)
        const tempo = ctx.tempo
        if (s.phase === 'intro') {
          if (s.t >= (s.faster ? 1.5 : 1) / Math.sqrt(tempo)) {
            s.phase = 'play'
            s.t = 0
          }
          return
        }
        if (s.phase === 'play') {
          const result = s.game.update(s.m, dt, input, ctx)
          if (result) return settle(result)
          if (s.t >= s.game.time / tempo) return settle(s.game.timeout)
          return
        }
        if (s.phase === 'result' && s.t >= 0.9) {
          if (s.lives <= 0) return end()
          next()
        }
      },

      draw(g, time) {
        g.drawImage(back, 0, 0)
        if (s.m) s.game.draw(g, s.m, time, ctx)
        const tempo = ctx.tempo
        if (s.phase === 'intro') {
          g.fillStyle = 'rgba(10,8,6,0.55)'
          g.fillRect(0, 0, W, H)
          if (s.faster) letters(g, 'FASTER!', (W - wordWidth('FASTER!', 1)) / 2, 30, '#e8c070')
          const word = s.game.word
          const k = wordWidth(word, 3) <= W - 8 ? 3 : 2
          const bob = Math.round(Math.sin(s.t * 12) * 1.5)
          letters(g, word, Math.round((W - wordWidth(word, k)) / 2) + 1, 51 + bob, '#1a1208', k)
          letters(g, word, Math.round((W - wordWidth(word, k)) / 2), 50 + bob, '#f0e6cc', k)
        } else if (s.phase === 'play') {
          // the time left: a twig burning down
          const left = clamp(1 - s.t / (s.game.time / tempo), 0, 1)
          px(g, 4, H - 4, '#2a1e12', W - 8, 2)
          px(g, 4, H - 4, left < 0.3 ? '#e07040' : '#c8a870', Math.round((W - 8) * left), 2)
        } else if (s.phase === 'result') {
          const word = s.result === 'win' ? 'GOT IT!' : 'MISSED!'
          letters(g, word, Math.round((W - wordWidth(word, 2)) / 2), 30, s.result === 'win' ? '#a8e070' : '#e08060', 2)
        }
        // lives, as leaves; how many cleared
        for (let k = 0; k < LIVES; k += 1) px(g, 4 + k * 6, 4, k < s.lives ? '#6a9a44' : '#3a2a1a', 4, 3)
        letters(g, String(s.cleared), W - 4 - wordWidth(String(s.cleared)), 3, '#e8dcc0')
      },

      status: () => ({
        score: s.score,
        over: s.over,
        message: s.over ? s.message : s.saidT ? s.said : s.phase === 'result' ? (s.result === 'win' ? 'Got it!' : 'Missed!') : `${s.game.word} ${s.game.hint}`,
      }),
      restart: reset,
      get debug() {
        return s
      },
    }
  },

  /** The keepsake: a field-guide page of everything you've found. */
  drawKeepsake(g, { kinds = [] }) {
    Object.entries(GUIDE).forEach(([kind, k], i) => {
      const x = 6 + (i % 4) * 16
      const y = 10 + Math.floor(i / 4) * 18
      g.fillStyle = kinds.includes(kind) ? k.color : 'rgba(58,36,20,0.2)'
      g.fillRect(x, y, k.w * 2, k.h * 2)
    })
  },
}
