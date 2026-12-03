/**
 * Top-down lantern-lit view of the woods (canvas 2D).
 *
 * The static woods (floor, paths, glades, stream, bridges, landmarks, trees) are painted once
 * into an offscreen layer. Each frame draws the visible part of it, then live touches (water
 * shimmer, glade moonlight), then darkness: explored ground stays dimly remembered, your lantern
 * lights a pool around you, everything else is canopy-black. Lights of other travellers and
 * your own orb glow through the dark.
 */
import { LANDMARK_LABELS } from './rooms.js'

export const LANTERN_RADIUS = 26 // world units
const STATIC_PX = 6 // static layer resolution, px per world unit
const MASK_PX = 1.5 // explored-memory resolution
const VIEW_SPAN = 115 // world units across the shorter screen side when walking

export function createRenderer(canvas, woods, decor) {
  const ctx = canvas.getContext('2d')
  const pad = decor.padding
  const span = woods.size + pad * 2
  const staticLayer = paintStatic(woods, decor)
  const mask = makeCanvas(span * MASK_PX, span * MASK_PX)
  const mctx = mask.getContext('2d')
  const dark = document.createElement('canvas')
  const streamPath = toPath(woods.stream.points)
  const camera = { x: woods.clearings[0].x, z: woods.clearings[0].z, zoom: 1, ready: false }
  let width = 0
  let height = 0
  let dpr = 1

  function resize() {
    const rect = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = rect.width
    height = rect.height
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))
    dark.width = canvas.width
    dark.height = canvas.height
  }

  /** Remember ground around (x, z) as explored. */
  function reveal(x, z, radius = LANTERN_RADIUS * 0.9) {
    const cx = (x + pad) * MASK_PX
    const cz = (z + pad) * MASK_PX
    const r = radius * MASK_PX
    const g = mctx.createRadialGradient(cx, cz, r * 0.4, cx, cz, r)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    mctx.fillStyle = g
    mctx.fillRect(cx - r, cz - r, r * 2, r * 2)
  }

  function forget() {
    mctx.clearRect(0, 0, mask.width, mask.height)
  }

  const toScreen = (x, z) => [(x - camera.x) * camera.zoom + width / 2, (z - camera.z) * camera.zoom + height / 2]

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    return {
      x: (clientX - rect.left - width / 2) / camera.zoom + camera.x,
      z: (clientY - rect.top - height / 2) / camera.zoom + camera.z,
    }
  }

  /**
   * state: { player: {x, z}, dt, time, mapMode, revealAll, showGraph, discovered: Set<clearingId>,
   *          landmarksSeen: Set<nodeId>, wisps: [{x, z, alpha}], highlight: {x, z} | null }
   */
  function render(state) {
    if (!width || !height) return
    const { player, dt, time, mapMode } = state
    const targetZoom = mapMode ? Math.min(width, height) / (span * 1.02) : Math.min(width, height) / VIEW_SPAN
    const tx = mapMode ? woods.size / 2 : player.x
    const tz = mapMode ? woods.size / 2 : player.z
    const k = camera.ready ? Math.min(1, dt * 5) : 1
    camera.zoom += (targetZoom - camera.zoom) * k
    camera.x += (tx - camera.x) * k
    camera.z += (tz - camera.z) * k
    camera.ready = true
    const z = camera.zoom
    const left = camera.x - width / (2 * z)
    const top = camera.z - height / (2 * z)

    // static woods
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#060a07'
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(
      staticLayer,
      (left + pad) * STATIC_PX,
      (top + pad) * STATIC_PX,
      (width / z) * STATIC_PX,
      (height / z) * STATIC_PX,
      0,
      0,
      width,
      height,
    )

    // live world-space touches
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (width / 2 - camera.x * z), dpr * (height / 2 - camera.z * z))
    ctx.save()
    ctx.lineCap = 'round'
    ctx.setLineDash([1.4, 4.5])
    ctx.lineDashOffset = -time * 3
    ctx.strokeStyle = 'rgba(170, 215, 235, 0.22)'
    ctx.lineWidth = woods.stream.width * 0.3
    ctx.stroke(streamPath)
    ctx.lineDashOffset = -time * 2.1 + 2
    ctx.strokeStyle = 'rgba(200, 230, 240, 0.12)'
    ctx.lineWidth = woods.stream.width * 0.12
    ctx.stroke(streamPath)
    ctx.restore()

    for (const c of woods.clearings) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 0.6 + c.x)
      const g = ctx.createRadialGradient(c.x, c.z, 0, c.x, c.z, c.r * 1.7)
      g.addColorStop(0, `rgba(205, 232, 212, ${0.12 * pulse})`)
      g.addColorStop(1, 'rgba(205, 232, 212, 0)')
      ctx.fillStyle = g
      ctx.fillRect(c.x - c.r * 1.7, c.z - c.r * 1.7, c.r * 3.4, c.r * 3.4)
    }

    if (state.showGraph) drawGraph(ctx, woods, z)

    // darkness
    if (!state.revealAll) {
      const d = dark.getContext('2d')
      d.setTransform(1, 0, 0, 1, 0, 0)
      d.globalCompositeOperation = 'source-over'
      d.clearRect(0, 0, dark.width, dark.height)
      d.fillStyle = 'rgb(3, 6, 4)' // fully opaque: unexplored woods give nothing away
      d.fillRect(0, 0, dark.width, dark.height)
      d.globalCompositeOperation = 'destination-out'
      d.globalAlpha = 0.5
      d.drawImage(mask, (left + pad) * MASK_PX, (top + pad) * MASK_PX, (width / z) * MASK_PX, (height / z) * MASK_PX, 0, 0, dark.width, dark.height)
      d.globalAlpha = 1
      for (const c of woods.clearings) {
        if (!state.discovered.has(c.id)) continue
        const [sx, sz] = toScreen(c.x, c.z)
        cutLight(d, sx * dpr, sz * dpr, (c.r + 8) * z * dpr, 0.55)
      }
      const [px, pz] = toScreen(player.x, player.z)
      const flicker = 1 + 0.025 * Math.sin(time * 7.3) + 0.015 * Math.sin(time * 13.1)
      cutLight(d, px * dpr, pz * dpr, LANTERN_RADIUS * z * dpr * flicker, 1)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(dark, 0, 0)
    }

    // lights
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (width / 2 - camera.x * z), dpr * (height / 2 - camera.z * z))
    ctx.globalCompositeOperation = 'lighter'
    glow(ctx, player.x, player.z, LANTERN_RADIUS * 0.75, 'rgba(255, 214, 160, 0.07)')
    for (const w of state.wisps) {
      const f = 0.75 + 0.25 * Math.sin(time * 3 + w.x)
      glow(ctx, w.x, w.z, 5, `rgba(214, 232, 220, ${0.35 * w.alpha * f})`)
      glow(ctx, w.x, w.z, 1.1, `rgba(236, 246, 238, ${0.8 * w.alpha * f})`)
    }
    glow(ctx, player.x, player.z, 7, 'rgba(192, 255, 218, 0.35)')
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#ecfff3'
    ctx.beginPath()
    ctx.arc(player.x, player.z, 1.15, 0, Math.PI * 2)
    ctx.fill()
    if (state.heading != null) {
      // which way you're facing (used when this view is the 2.5D woods' automap)
      const len = 9 / Math.max(1, z / 2)
      ctx.strokeStyle = 'rgba(236, 255, 243, 0.85)'
      ctx.lineWidth = 2.2 / z
      ctx.beginPath()
      ctx.moveTo(player.x, player.z)
      ctx.lineTo(player.x + Math.cos(state.heading) * len, player.z + Math.sin(state.heading) * len)
      ctx.stroke()
    }
    if (state.highlight) {
      ctx.strokeStyle = 'rgba(192, 255, 218, 0.6)'
      ctx.lineWidth = 0.35
      ctx.setLineDash([0.8, 0.8])
      ctx.beginPath()
      ctx.arc(state.highlight.x, state.highlight.z, 1.8 + 0.3 * Math.sin(time * 5), 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // labels (screen space)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    for (const c of woods.clearings) {
      if (!state.discovered.has(c.id) && !state.revealAll) continue
      const [sx, sz] = toScreen(c.x, c.z - c.r - 1.5)
      label(ctx, c.name, sx, sz, mapMode ? 13 : 15, 'rgba(232, 240, 228, 0.92)')
    }
    if (!mapMode) {
      for (const l of woods.landmarks) {
        if (!state.landmarksSeen.has(l.node)) continue
        if (Math.hypot(l.x - player.x, l.z - player.z) > LANTERN_RADIUS) continue
        const [sx, sz] = toScreen(l.x, l.z - 3)
        label(ctx, LANDMARK_LABELS[l.kind], sx, sz, 12, 'rgba(214, 222, 205, 0.75)', true)
      }
    }
  }

  return { resize, reveal, forget, render, toWorld, get zoom() { return camera.zoom } }
}

// ---------------------------------------------------------------- per-frame helpers

function cutLight(d, x, z, r, strength) {
  const g = d.createRadialGradient(x, z, r * 0.12, x, z, r)
  g.addColorStop(0, `rgba(0,0,0,${strength})`)
  g.addColorStop(0.6, `rgba(0,0,0,${strength * 0.82})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  d.fillStyle = g
  d.fillRect(x - r, z - r, r * 2, r * 2)
}

function glow(ctx, x, z, r, color) {
  const g = ctx.createRadialGradient(x, z, 0, x, z, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(x - r, z - r, r * 2, r * 2)
}

function label(ctx, text, x, y, size, color, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${size}px 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif`
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function drawGraph(ctx, woods, zoom) {
  ctx.save()
  ctx.lineWidth = 0.4
  for (const e of woods.edges) {
    ctx.strokeStyle = e.kind === 'path' ? 'rgba(255, 120, 120, 0.7)' : 'rgba(120, 180, 255, 0.7)'
    ctx.stroke(toPath(e.points))
  }
  for (const n of woods.nodes) {
    ctx.fillStyle = n.kind === 'clearing' ? '#ffd27a' : n.kind === 'end' ? '#9be3ff' : n.crossing ? '#ff7ad9' : '#ffffff'
    ctx.beginPath()
    ctx.arc(n.x, n.z, n.kind === 'clearing' ? 2 : 1.1, 0, Math.PI * 2)
    ctx.fill()
  }
  if (zoom > 4) {
    ctx.font = '2px sans-serif'
    ctx.fillStyle = '#fff'
    woods.nodes.forEach((n) => ctx.fillText(n.id, n.x + 1.5, n.z - 1.5))
  }
  ctx.restore()
}

// ---------------------------------------------------------------- static layer

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}

function toPath(points) {
  const p = new Path2D()
  points.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)))
  return p
}

function paintStatic(woods, decor) {
  const pad = decor.padding
  const span = woods.size + pad * 2
  const canvas = makeCanvas(span * STATIC_PX, span * STATIC_PX)
  const g = canvas.getContext('2d')
  g.setTransform(STATIC_PX, 0, 0, STATIC_PX, pad * STATIC_PX, pad * STATIC_PX)

  // forest floor
  g.fillStyle = '#0f1a12'
  g.fillRect(-pad, -pad, span, span)
  for (const s of decor.specks) {
    g.fillStyle = s.dark ? 'rgba(4, 9, 5, 0.32)' : 'rgba(44, 62, 36, 0.2)'
    g.beginPath()
    g.ellipse(s.x, s.z, s.r, s.r * 0.65, s.rot, 0, Math.PI * 2)
    g.fill()
  }

  // paths: trails first, then main paths over them
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const strokes = {
    trail: [
      [2.7, '#241d15'],
      [1.9, '#47392a'],
      [0.7, 'rgba(140, 118, 84, 0.28)'],
    ],
    path: [
      [3.8, '#2a2319'],
      [2.9, '#57462f'],
      [1.2, 'rgba(155, 128, 90, 0.38)'],
    ],
  }
  for (const kind of ['trail', 'path']) {
    for (const [w, color] of strokes[kind]) {
      g.lineWidth = w
      g.strokeStyle = color
      woods.edges.filter((e) => e.kind === kind).forEach((e) => g.stroke(toPath(e.points)))
    }
  }

  // glades
  for (const c of woods.clearings) {
    const r = c.r * 1.45
    const grad = g.createRadialGradient(c.x, c.z, 0, c.x, c.z, r)
    grad.addColorStop(0, 'rgba(92, 118, 72, 0.96)')
    grad.addColorStop(0.62, 'rgba(66, 90, 54, 0.85)')
    grad.addColorStop(1, 'rgba(40, 60, 36, 0)')
    g.fillStyle = grad
    g.beginPath()
    g.arc(c.x, c.z, r, 0, Math.PI * 2)
    g.fill()
  }

  // stream
  const stream = toPath(woods.stream.points)
  const w = woods.stream.width
  for (const [lw, color] of [
    [w + 3, '#0a120d'],
    [w, '#0f2a33'],
    [w * 0.62, '#163d49'],
    [w * 0.18, 'rgba(150, 200, 215, 0.22)'],
  ]) {
    g.lineWidth = lw
    g.strokeStyle = color
    g.stroke(stream)
  }

  // bridges and stepping stones
  for (const b of woods.bridges) {
    g.save()
    g.translate(b.x, b.z)
    g.rotate(b.angle)
    if (b.kind === 'bridge') {
      const half = b.span / 2
      g.fillStyle = 'rgba(0, 0, 0, 0.4)'
      g.fillRect(-half + 0.4, -2.0, b.span, 4.6)
      g.fillStyle = '#634b32'
      g.fillRect(-half, -2.1, b.span, 4.2)
      g.strokeStyle = '#3d2d1e'
      g.lineWidth = 0.16
      for (let x = -half + 0.85; x < half; x += 0.85) {
        g.beginPath()
        g.moveTo(x, -2.1)
        g.lineTo(x, 2.1)
        g.stroke()
      }
      g.strokeStyle = '#2e2216'
      g.lineWidth = 0.55
      for (const side of [-2.1, 2.1]) {
        g.beginPath()
        g.moveTo(-half, side)
        g.lineTo(half, side)
        g.stroke()
      }
      g.fillStyle = '#2e2216'
      for (const x of [-half, half]) for (const side of [-2.1, 2.1]) g.fillRect(x - 0.4, side - 0.4, 0.8, 0.8)
    } else {
      const n = 4
      for (let i = 0; i < n; i += 1) {
        const x = -b.span / 2 + ((i + 0.5) * b.span) / n
        g.fillStyle = 'rgba(0, 0, 0, 0.35)'
        g.beginPath()
        g.ellipse(x + 0.25, 0.3, 1.15, 0.95, 0.3 * i, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#6d7367'
        g.beginPath()
        g.ellipse(x, 0, 1.1, 0.9, 0.3 * i, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = 'rgba(200, 210, 195, 0.25)'
        g.beginPath()
        g.ellipse(x - 0.3, -0.25, 0.45, 0.3, 0, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.restore()
  }

  for (const l of woods.landmarks) drawLandmark(g, l)

  // undergrowth, then trees (shadows first so canopies overlap them)
  for (const f of decor.ferns) {
    g.save()
    g.translate(f.x, f.z)
    g.rotate(f.rot)
    g.strokeStyle = 'rgba(70, 104, 58, 0.7)'
    g.lineWidth = 0.22
    for (let i = -2; i <= 2; i += 1) {
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(f.r * 0.5, i * f.r * 0.25, f.r, i * f.r * 0.45)
      g.stroke()
    }
    g.restore()
  }
  for (const t of decor.trees) {
    g.fillStyle = 'rgba(0, 0, 0, 0.38)'
    g.beginPath()
    g.ellipse(t.x + 0.9, t.z + 1.2, t.r * 1.05, t.r * 0.95, 0, 0, Math.PI * 2)
    g.fill()
  }
  for (const t of decor.trees) {
    const light = mix([42, 70, 44], [58, 88, 52], t.tone)
    const grad = g.createRadialGradient(t.x - t.r * 0.35, t.z - t.r * 0.35, t.r * 0.1, t.x, t.z, t.r)
    grad.addColorStop(0, `rgb(${light})`)
    grad.addColorStop(0.7, 'rgb(22, 38, 24)')
    grad.addColorStop(1, 'rgb(12, 22, 14)')
    g.fillStyle = grad
    g.beginPath()
    g.arc(t.x, t.z, t.r, 0, Math.PI * 2)
    g.fill()
  }
  return canvas
}

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(', ')
}

function drawLandmark(g, l) {
  g.save()
  g.translate(l.x, l.z)
  switch (l.kind) {
    case 'stone':
      g.fillStyle = 'rgba(0,0,0,0.4)'
      g.beginPath()
      g.ellipse(0.5, 0.6, 1.6, 1.1, 0.4, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#7a8176'
      g.beginPath()
      g.ellipse(0, 0, 1.5, 1.05, 0.4, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#4f6b3e'
      g.beginPath()
      g.ellipse(-0.4, -0.2, 0.7, 0.45, 0.4, 0, Math.PI * 2)
      g.fill()
      break
    case 'mushrooms':
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2
        g.fillStyle = '#e6dfca'
        g.beginPath()
        g.arc(Math.cos(a) * 2.3, Math.sin(a) * 2.3, 0.38, 0, Math.PI * 2)
        g.fill()
      }
      break
    case 'hollow':
      g.fillStyle = '#2b1f15'
      g.beginPath()
      g.arc(0, 0, 2.3, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#0b0806'
      g.beginPath()
      g.arc(0.2, 0.1, 1.2, 0, Math.PI * 2)
      g.fill()
      break
    case 'shrine':
      g.fillStyle = '#5f5c55'
      g.fillRect(-1.1, -1.1, 2.2, 2.2)
      g.fillStyle = '#3c3a35'
      g.fillRect(-0.7, -0.7, 1.4, 1.4)
      g.fillStyle = 'rgba(242, 196, 122, 0.8)'
      g.beginPath()
      g.arc(0, 0, 0.3, 0, Math.PI * 2)
      g.fill()
      break
    case 'log':
      g.rotate(0.6)
      g.fillStyle = '#4a3725'
      g.fillRect(-2.8, -0.65, 5.6, 1.3)
      g.fillStyle = '#7a6347'
      g.beginPath()
      g.ellipse(2.8, 0, 0.35, 0.65, 0, 0, Math.PI * 2)
      g.fill()
      break
    case 'well':
      g.strokeStyle = '#7d7a70'
      g.lineWidth = 0.6
      g.fillStyle = '#071015'
      g.beginPath()
      g.arc(0, 0, 1.5, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      break
    case 'bank':
      g.strokeStyle = '#59743f'
      g.lineWidth = 0.25
      for (let i = -3; i <= 3; i += 1) {
        g.beginPath()
        g.moveTo(i * 0.6, 0.8)
        g.lineTo(i * 0.6 + 0.3, -1 - Math.abs(i) * 0.1)
        g.stroke()
      }
      break
    default:
      break
  }
  g.restore()
}
