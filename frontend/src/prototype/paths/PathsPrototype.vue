<template>
  <div class="proto">
    <canvas ref="canvasEl" class="proto__canvas" @pointerdown="onPointerDown" />

    <header class="proto__hud">
      <div>
        <h1>The woods between</h1>
        <p>{{ seedLabel }} · {{ found }} of 9 clearings found</p>
      </div>
      <div class="proto__hud-buttons">
        <button type="button" :aria-pressed="mapMode" @click="mapMode = !mapMode">
          {{ mapMode ? 'Lantern' : 'Map' }} <kbd>M</kbd>
        </button>
        <button type="button" :aria-pressed="panelOpen" @click="panelOpen = !panelOpen">Tools</button>
      </div>
    </header>

    <p class="proto__hint">
      <span class="proto__wide">Arrows / WASD to walk · Shift to hurry · click a path you've seen to walk there · <kbd>M</kbd> map</span>
      <span class="proto__narrow">Tap a path you've seen to walk there</span>
    </p>

    <Transition name="toast">
      <div v-if="toast" :key="toast.id" class="proto__toast" role="status">{{ toast.text }}</div>
    </Transition>

    <aside v-if="panelOpen" class="proto__panel" aria-label="Prototype tools">
      <h2>Prototype tools</h2>
      <form class="proto__seed" @submit.prevent="regenerate(seedInput.trim() || todaySeed())">
        <label for="seed">Seed <span>(the server would use the date)</span></label>
        <div class="proto__row">
          <input id="seed" v-model="seedInput" autocomplete="off" spellcheck="false" />
          <button type="submit">Grow</button>
        </div>
        <div class="proto__row">
          <button type="button" @click="regenerate(todaySeed())">Today</button>
          <button type="button" @click="regenerate(randomSeed())">Random</button>
        </div>
      </form>

      <label class="proto__toggle"><input v-model="revealAll" type="checkbox" /> Lantern off (see everything)</label>
      <label class="proto__toggle"><input v-model="showGraph" type="checkbox" /> Show path graph</label>
      <label class="proto__toggle"><input v-model="showWisps" type="checkbox" /> Distant lights</label>

      <dl v-if="stats" class="proto__stats">
        <div><dt>Paths / trails</dt><dd>{{ stats.paths }} / {{ stats.trails }}</dd></div>
        <div><dt>Crossings</dt><dd>{{ stats.crossings }}</dd></div>
        <div><dt>Bridges / stones</dt><dd>{{ stats.bridges }} / {{ stats.stones }}</dd></div>
        <div><dt>Dead ends</dt><dd>{{ stats.deadEnds }}</dd></div>
        <div><dt>Path length</dt><dd>{{ Math.round(stats.totalLength) }} u</dd></div>
      </dl>

      <h3>What the server would see</h3>
      <ol v-if="log.length" class="proto__log">
        <li v-for="line in log" :key="line.id" :class="{ 'proto__log--bad': line.bad }">{{ line.text }}</li>
      </ol>
      <p v-else class="proto__muted">Leave a clearing and walk to another.</p>

      <div class="proto__row proto__row--end">
        <button type="button" @click="forgetWalk">Forget this woods</button>
        <router-link to="/">Back to the app</router-link>
      </div>
    </aside>

    <Transition name="clearing">
      <section
        v-if="clearing"
        class="proto__clearing"
        :style="{ backgroundImage: `url(${roomImage(clearing.id)})` }"
        aria-live="polite"
      >
        <div class="proto__clearing-card">
          <p class="proto__eyebrow">{{ firstVisit ? 'You found' : 'You return to' }}</p>
          <h2>{{ clearing.name }}</h2>
          <p class="proto__sub">{{ mouthsLabel }}</p>
          <p class="proto__note">
            In the app, today's clearing view appears here: the orbs, the chat, whoever else is in
            {{ clearing.name }}. The edge paths go; the way on is back out into the woods.
          </p>
          <button ref="leaveBtn" type="button" @click="leaveClearing">
            Step back onto the paths <kbd>Esc</kbd>
          </button>
        </div>
      </section>
    </Transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { roomImage } from '../../utils/rooms'
import { closestPoint, cumulative } from '../../woods/map/geometry.js'
import { DECOR_PADDING, generateDecor } from '../../woods/map/decor.js'
import { generateWoods } from '../../woods/map/generator.js'
import { buildNetwork, nearestOnNetwork } from '../../woods/map/network.js'
import { createRenderer, LANTERN_RADIUS } from '../../woods/map/renderer.js'
import { LANDMARK_LABELS } from '../../woods/map/rooms.js'
import { createWalker, HURRY_SPEED } from '../../woods/map/walker.js'
import { createWispSim } from '../../woods/map/wisps.js'

const todaySeed = () => new Date().toISOString().slice(0, 10)
const randomSeed = () => Math.random().toString(36).slice(2, 8)

const seed = ref(new URLSearchParams(window.location.search).get('seed') || todaySeed())
const seedInput = ref(seed.value)
const canvasEl = ref(null)
const leaveBtn = ref(null)
const mapMode = ref(false)
const revealAll = ref(false)
const showGraph = ref(false)
const showWisps = ref(true)
const panelOpen = ref(window.innerWidth > 900)
const clearing = ref(null)
const firstVisit = ref(false)
const toast = ref(null)
const found = ref(0)
const stats = shallowRef(null)
const log = ref([])

const seedLabel = computed(() => (/^\d{4}-\d{2}-\d{2}$/.test(seed.value) ? `The woods of ${seed.value}` : `Seed “${seed.value}”`))
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']
const mouthsLabel = computed(() => {
  const n = clearing.value?.mouths.length ?? 0
  return `${NUMBERS[n] ?? n} path${n === 1 ? ' leads' : 's lead'} away into the trees.`
})

let world = null
let raf = 0
let last = 0
let time = 0
let toastTimer = null
let saveTimer = null
let seq = 0
const keys = new Set()

// ---------------------------------------------------------------- memory (per seed, on this device only)

const MEMORY_CELL = 3
const memoryKey = (s) => `shadedwoods.paths.${s}`

function loadMemory(s, woods) {
  const n = Math.ceil((woods.size + 2 * DECOR_PADDING) / MEMORY_CELL)
  const memory = { n, explored: new Uint8Array(n * n), discovered: new Set(), visited: new Set(), landmarksSeen: new Set() }
  try {
    const raw = JSON.parse(localStorage.getItem(memoryKey(s)) || 'null')
    if (raw?.v === 1) {
      memory.discovered = new Set(raw.discovered)
      memory.visited = new Set(raw.visited)
      memory.landmarksSeen = new Set(raw.landmarks)
      const bytes = Uint8Array.from(atob(raw.explored), (ch) => ch.charCodeAt(0))
      memory.explored.forEach((_, i) => (memory.explored[i] = (bytes[i >> 3] >> (i & 7)) & 1))
    }
  } catch {
    // no storage, or something unreadable: start fresh
  }
  return memory
}

function saveMemory() {
  if (!world) return
  const bytes = new Uint8Array(Math.ceil(world.explored.length / 8))
  world.explored.forEach((v, i) => v && (bytes[i >> 3] |= 1 << (i & 7)))
  try {
    localStorage.setItem(
      memoryKey(seed.value),
      JSON.stringify({
        v: 1,
        discovered: [...world.discovered],
        visited: [...world.visited],
        landmarks: [...world.landmarksSeen],
        explored: btoa(String.fromCharCode(...bytes)),
      }),
    )
  } catch {
    // storage full or blocked; memory just won't survive a reload
  }
}

const cellIndex = (x, z) => {
  const ix = Math.floor((x + DECOR_PADDING) / MEMORY_CELL)
  const iz = Math.floor((z + DECOR_PADDING) / MEMORY_CELL)
  return ix < 0 || iz < 0 || ix >= world.n || iz >= world.n ? -1 : iz * world.n + ix
}

function markExplored(x, z, r) {
  for (let dx = -r; dx <= r; dx += MEMORY_CELL) {
    for (let dz = -r; dz <= r; dz += MEMORY_CELL) {
      if (dx * dx + dz * dz > r * r) continue
      const i = cellIndex(x + dx, z + dz)
      if (i >= 0) world.explored[i] = 1
    }
  }
}

const isExplored = (x, z) => {
  const i = cellIndex(x, z)
  return i >= 0 && world.explored[i] === 1
}

function replayExplored() {
  world.explored.forEach((v, i) => {
    if (!v) return
    const x = (i % world.n) * MEMORY_CELL - DECOR_PADDING + MEMORY_CELL / 2
    const z = Math.floor(i / world.n) * MEMORY_CELL - DECOR_PADDING + MEMORY_CELL / 2
    world.renderer.reveal(x, z, MEMORY_CELL * 1.6)
  })
}

// ---------------------------------------------------------------- the woods

function build() {
  const woods = generateWoods(seed.value)
  const net = buildNetwork(woods)
  const renderer = createRenderer(canvasEl.value, woods, generateDecor(woods))
  renderer.resize()
  world = {
    woods,
    net,
    renderer,
    walker: createWalker(net, woods.clearings[0].id),
    wisps: createWispSim(net, seed.value),
    streamCum: cumulative(woods.stream.points),
    ...loadMemory(seed.value, woods),
    trip: null,
    target: null,
    lastReveal: null,
    heard: new Set(),
  }
  replayExplored()
  stats.value = woods.stats
  log.value = []
  found.value = world.discovered.size
  discover(world.woods.clearings[0].id, true)
  openClearing(world.woods.clearings[0].id)
}

function regenerate(next) {
  saveMemory()
  seed.value = next
  seedInput.value = next
  const url = new URL(window.location.href)
  url.searchParams.set('seed', next)
  window.history.replaceState(null, '', url)
  build()
}

function forgetWalk() {
  try {
    localStorage.removeItem(memoryKey(seed.value))
  } catch {
    // ignore
  }
  world.explored.fill(0)
  world.discovered.clear()
  world.visited.clear()
  world.landmarksSeen.clear()
  world.renderer.forget()
  world.lastReveal = null
  found.value = 0
  discover(world.walker.state.inside || world.woods.clearings[0].id, true)
}

function showToast(text) {
  if (toastTimer) clearTimeout(toastTimer)
  seq += 1
  toast.value = { id: seq, text }
  toastTimer = setTimeout(() => (toast.value = null), 3200)
}

function logLine(text, bad = false) {
  seq += 1
  log.value = [...log.value, { id: seq, text, bad }].slice(-7)
}

function discover(id, quiet = false) {
  if (world.discovered.has(id)) return
  world.discovered.add(id)
  found.value = world.discovered.size
  if (!quiet) showToast(`Through the trees: ${world.net.clearings.get(id).name}`)
}

function openClearing(id) {
  firstVisit.value = !world.visited.has(id)
  world.visited.add(id)
  clearing.value = world.net.clearings.get(id)
  keys.clear()
  nextTick(() => leaveBtn.value?.focus())
}

function leaveClearing() {
  clearing.value = null
}

function checkDiscoveries(p) {
  const { woods } = world
  for (const c of woods.clearings) {
    if (Math.hypot(p.x - c.x, p.z - c.z) < LANTERN_RADIUS + c.r) discover(c.id)
  }
  for (const l of woods.landmarks) {
    if (world.landmarksSeen.has(l.node) || Math.hypot(p.x - l.x, p.z - l.z) > LANTERN_RADIUS * 0.7) continue
    world.landmarksSeen.add(l.node)
    showToast(LANDMARK_LABELS[l.kind])
  }
  if (!world.heard.has('water') && closestPoint(woods.stream.points, world.streamCum, [p.x, p.z]).d < LANTERN_RADIUS + 12) {
    world.heard.add('water')
    showToast('You hear water nearby.')
  }
  for (const b of woods.bridges) {
    if (world.heard.has(b.kind) || Math.hypot(p.x - b.x, p.z - b.z) > LANTERN_RADIUS * 0.8) continue
    world.heard.add(b.kind)
    showToast(b.kind === 'bridge' ? 'A footbridge over the stream.' : 'Stepping stones across the water.')
  }
}

function handleEvent(e) {
  const { woods } = world
  if (e.type === 'leave') {
    world.trip = { from: e.clearing, at: time }
    logLine(`depart ${e.clearing}`)
  } else if (e.type === 'enter') {
    const trip = world.trip
    world.trip = null
    if (trip && trip.from !== e.clearing) {
      const elapsed = time - trip.at
      const link = woods.roomGraph[trip.from].find((l) => l.to === e.clearing)
      const floor = link ? link.distance / HURRY_SPEED : Infinity
      const ok = elapsed >= floor * 0.95
      logLine(`arrive ${e.clearing} after ${elapsed.toFixed(1)} s (min ${floor.toFixed(1)} s) ${ok ? '✓' : '✗ too fast'}`, !ok)
    } else if (trip) {
      logLine(`back in ${e.clearing}`)
    }
    world.target = null
    discover(e.clearing, true)
    openClearing(e.clearing)
    saveMemory()
  } else if (e.type === 'deadEnd') {
    if (!world.landmarksSeen.has(e.node)) world.landmarksSeen.add(e.node)
    showToast(e.landmark === 'bank' ? 'The trail ends at the water. No way across here.' : `The trail ends. ${LANDMARK_LABELS[e.landmark]}.`)
  } else if (e.type === 'arrived') {
    world.target = null
  }
}

// ---------------------------------------------------------------- input and loop

const KEYMAP = {
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  Shift: 'shift',
}

function readInput() {
  let x = 0
  let z = 0
  if (keys.has('left')) x -= 1
  if (keys.has('right')) x += 1
  if (keys.has('up')) z -= 1
  if (keys.has('down')) z += 1
  const len = Math.hypot(x, z)
  return len ? { x: x / len, z: z / len } : null
}

function isTyping(e) {
  const t = e.target
  return t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
}

function onKeyDown(e) {
  if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return
  if (clearing.value) {
    if (e.key === 'Escape') {
      e.preventDefault()
      leaveClearing()
    }
    return
  }
  if (e.key === 'm' || e.key === 'M') {
    mapMode.value = !mapMode.value
    return
  }
  const k = KEYMAP[e.key]
  if (!k) return
  e.preventDefault()
  keys.add(k)
}

function onKeyUp(e) {
  const k = KEYMAP[e.key]
  if (k) keys.delete(k)
  if (e.key === 'Shift') keys.delete('shift')
}

function onPointerDown(e) {
  if (!world || clearing.value) return
  const { renderer, net, woods, walker } = world
  const p = renderer.toWorld(e.clientX, e.clientY)
  const glade = woods.clearings.find((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.r && (revealAll.value || world.discovered.has(c.id)))
  if (glade) {
    if (walker.walkTo({ node: glade.id })) world.target = { x: glade.x, z: glade.z }
    return
  }
  const tolerancePx = e.pointerType === 'touch' ? 40 : 24 // fingers are vaguer than mice
  const hit = nearestOnNetwork(net, p.x, p.z, tolerancePx / renderer.zoom)
  if (!hit) return
  if (!revealAll.value && !isExplored(hit.x, hit.z)) {
    showToast("You haven't been that way yet.")
    return
  }
  if (walker.walkTo({ edge: hit.edge, s: hit.s })) world.target = { x: hit.x, z: hit.z }
}

function frame(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
  last = now
  time += dt
  if (!clearing.value) world.walker.update(dt, readInput(), keys.has('shift')).forEach(handleEvent)

  const p = { x: world.walker.x, z: world.walker.z }
  if (!world.lastReveal || Math.hypot(p.x - world.lastReveal.x, p.z - world.lastReveal.z) > 0.8) {
    world.renderer.reveal(p.x, p.z)
    markExplored(p.x, p.z, LANTERN_RADIUS * 0.85)
    world.lastReveal = p
    checkDiscoveries(p)
  }
  world.wisps.update(dt)
  world.renderer.render({
    player: p,
    dt,
    time,
    mapMode: mapMode.value,
    revealAll: revealAll.value,
    showGraph: showGraph.value,
    discovered: world.discovered,
    landmarksSeen: world.landmarksSeen,
    wisps: showWisps.value && !clearing.value ? world.wisps.visibleFrom(p) : [],
    highlight: world.walker.walking ? world.target : null,
  })
  raf = requestAnimationFrame(frame)
}

const onResize = () => world?.renderer.resize()
const onBlur = () => keys.clear()

onMounted(() => {
  build()
  if (import.meta.env.DEV) window.__paths = { get world() { return world } } // poke at it from devtools
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('resize', onResize)
  window.addEventListener('blur', onBlur)
  saveTimer = setInterval(saveMemory, 3000)
  raf = requestAnimationFrame(frame)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  clearInterval(saveTimer)
  clearTimeout(toastTimer)
  saveMemory()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('blur', onBlur)
})
</script>

<style scoped>
.proto {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #060a07;
  color: var(--ink);
}
.proto__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  cursor: crosshair;
}

kbd {
  font: inherit;
  font-size: 0.75em;
  padding: 0 0.35em;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--ink-dim);
}

.proto__hud {
  position: absolute;
  top: 0.9rem;
  left: 1rem;
  right: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  pointer-events: none;
  text-shadow: 0 1px 8px #000;
}
.proto__hud h1 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: normal;
  letter-spacing: 0.06em;
}
.proto__hud p {
  margin: 0.15rem 0 0;
  font-size: 0.85rem;
  font-style: italic;
  color: var(--ink-dim);
}
.proto__hud-buttons {
  display: flex;
  gap: 0.5rem;
  pointer-events: auto;
}

button,
.proto__panel a {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(8, 12, 9, 0.75);
  color: var(--ink);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
  text-decoration: none;
  backdrop-filter: blur(6px);
}
button:hover,
.proto__panel a:hover {
  border-color: var(--moss);
}
button[aria-pressed='true'] {
  border-color: var(--moss);
  color: var(--moss-strong);
}

.proto__hint {
  position: absolute;
  bottom: 0.9rem;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  width: max-content;
  max-width: calc(100% - 2rem);
  text-align: center;
  font-size: 0.8rem;
  color: var(--ink-faint);
  pointer-events: none;
  text-shadow: 0 1px 6px #000;
}

.proto__toast {
  position: absolute;
  top: 4.5rem;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(90%, 30rem);
  padding: 0.45rem 1.1rem;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 9, 0.82);
  font-style: italic;
  font-size: 0.92rem;
  text-align: center;
  pointer-events: none;
  backdrop-filter: blur(6px);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -6px);
}

.proto__panel {
  position: absolute;
  top: 4.2rem;
  right: 1rem;
  width: min(19rem, calc(100% - 2rem));
  max-height: calc(100% - 6rem);
  overflow-y: auto;
  padding: 0.9rem 1rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: rgba(8, 12, 9, 0.86);
  backdrop-filter: blur(8px);
  font-size: 0.85rem;
}
.proto__panel h2 {
  margin: 0 0 0.6rem;
  font-size: 0.95rem;
  font-weight: normal;
  letter-spacing: 0.05em;
}
.proto__panel h3 {
  margin: 0.9rem 0 0.35rem;
  font-size: 0.8rem;
  font-weight: normal;
  color: var(--ink-dim);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.proto__seed label {
  display: block;
  margin-bottom: 0.3rem;
}
.proto__seed label span {
  color: var(--ink-faint);
  font-style: italic;
}
.proto__seed input {
  flex: 1;
  min-width: 0;
  padding: 0.35rem 0.7rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(4, 8, 5, 0.7);
  color: var(--ink);
  font: inherit;
}
.proto__row {
  display: flex;
  gap: 0.4rem;
  margin-bottom: 0.45rem;
}
.proto__row--end {
  margin-top: 0.9rem;
  justify-content: space-between;
}
.proto__toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.3rem 0;
  cursor: pointer;
}
.proto__stats {
  margin: 0.7rem 0 0;
  display: grid;
  gap: 0.15rem;
}
.proto__stats div {
  display: flex;
  justify-content: space-between;
}
.proto__stats dt {
  color: var(--ink-dim);
}
.proto__stats dd {
  margin: 0;
}
.proto__log {
  margin: 0;
  padding-left: 1.1rem;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.72rem;
  color: var(--moss-strong);
}
.proto__log--bad {
  color: #f0b8a0;
}
.proto__muted {
  margin: 0;
  color: var(--ink-faint);
  font-style: italic;
}

.proto__clearing {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1rem;
  background-size: cover;
  background-position: center;
}
.proto__clearing::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, rgba(4, 7, 5, 0.25) 0%, rgba(4, 7, 5, 0.85) 90%);
}
.proto__clearing-card {
  position: relative;
  width: min(100%, 30rem);
  padding: 1.6rem 1.8rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: rgba(8, 12, 9, 0.72);
  backdrop-filter: blur(8px);
  text-align: center;
}
.proto__eyebrow {
  margin: 0;
  font-style: italic;
  color: var(--ink-dim);
}
.proto__clearing-card h2 {
  margin: 0.2rem 0 0.3rem;
  font-size: 1.9rem;
  font-weight: normal;
  letter-spacing: 0.05em;
}
.proto__sub {
  margin: 0 0 1rem;
  color: var(--ink-dim);
}
.proto__note {
  margin: 0 0 1.2rem;
  font-size: 0.85rem;
  line-height: 1.5;
  color: var(--ink-faint);
}
.clearing-enter-active,
.clearing-leave-active {
  transition: opacity 0.5s ease;
}
.clearing-leave-active {
  pointer-events: none; /* don't swallow clicks while fading out */
}
.clearing-enter-from,
.clearing-leave-to {
  opacity: 0;
}

.proto__narrow {
  display: none;
}

@media (max-width: 720px) {
  .proto__wide,
  .proto__hud kbd {
    display: none;
  }
  .proto__narrow {
    display: inline;
  }
  .proto__hud h1 {
    font-size: 1.05rem;
  }
}
</style>
