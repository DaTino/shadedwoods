<template>
  <div class="tw">
    <canvas ref="glCanvas" class="tw__gl" @pointerdown="onPointerDown" />
    <div ref="labelsEl" class="tw__labels" aria-hidden="true" />
    <div v-if="flash" :key="flash.id" class="tw__flash" :style="{ '--flash': flash.color }" aria-hidden="true" />

    <p v-if="failed" class="tw__failed">{{ failed }}</p>

    <Transition name="title">
      <div v-if="banner" :key="banner.id" class="tw__title" :class="{ 'tw__title--small': !banner.subtitle || banner.minor, 'tw__title--minor': banner.minor }" role="status">
        <span class="tw__title-name">{{ banner.title }}</span>
        <span v-if="banner.subtitle" class="tw__title-sub">{{ banner.subtitle }}</span>
      </div>
    </Transition>

    <Transition name="fade">
      <p v-if="caption" :key="caption" class="tw__caption">{{ caption }}</p>
    </Transition>

    <Transition name="fade">
      <p v-if="notice" :key="notice.id" class="tw__notice" role="alert">{{ notice.text }}</p>
    </Transition>

    <header class="tw__hud">
      <div>
        <h1>The twilight woods</h1>
        <p>{{ here ? here.name : atSummit ? summitName : myName ? `You are ${myName}` : '' }}</p>
      </div>
      <div class="tw__hud-buttons">
        <button type="button" :aria-pressed="mapOpen" @click="toggleMap">Map <kbd>Tab</kbd></button>
        <button type="button" :aria-pressed="toolsOpen" @click="toolsOpen = !toolsOpen">Tools</button>
        <slot name="hud" />
      </div>
    </header>

    <canvas v-show="mapOpen" ref="mapCanvas" class="tw__map" @pointerdown.stop="toggleMap" />

    <Transition name="chat">
      <section v-if="here && !mapOpen" class="tw__chat" aria-label="Clearing chat">
        <div ref="logEl" class="tw__log" role="log" aria-live="polite">
          <p v-if="!visibleLog.length" class="tw__quiet">{{ chatState.open ? quietLine : chatState.note }}</p>
          <p v-for="m in visibleLog" :key="m.id" class="tw__line" :style="{ opacity: m.opacity }">
            <button
              v-if="m.shadeId && !m.mine"
              type="button"
              class="tw__who tw__who--button"
              :style="{ color: m.color }"
              :title="`${m.name}: block or report`"
              @click="selectShade(m.shadeId, m.name, $event.currentTarget)"
            >
              {{ m.name }}
            </button>
            <span v-else class="tw__who" :style="{ color: m.color }">{{ m.name }}</span>
            <span>{{ m.text }}</span>
          </p>
          <p v-if="visibleLog.length && !chatState.open" class="tw__quiet">{{ chatState.note }}</p>
        </div>
        <form class="tw__say" @submit.prevent="say">
          <input
            ref="inputEl"
            v-model="draft"
            maxlength="300"
            :placeholder="chatState.open ? `Say something ${gatherWord}…  (Enter)` : '…'"
            :disabled="!chatState.open"
            aria-label="Message"
            autocomplete="off"
            @keydown.esc="inputEl?.blur()"
          />
          <button type="submit" :disabled="!chatState.open || !draft.trim()">Say</button>
        </form>
      </section>
    </Transition>

    <aside v-if="toolsOpen" class="tw__tools" aria-label="Tools">
      <h2>Tools</h2>
      <fieldset class="tw__sky">
        <legend>Sky</legend>
        <p class="tw__sky-now">{{ skyText }}</p>
        <select v-model="timeMode" aria-label="Sky time">
          <option value="live">Live: your clock</option>
          <option value="lapse">Time-lapse: an hour every 10 s</option>
          <option value="fixed">Paused</option>
        </select>
        <div class="tw__row tw__row--wrap">
          <button v-for="m in ['dawn', 'noon', 'dusk', 'midnight']" :key="m" type="button" @click="setMoment(m)">{{ m[0].toUpperCase() + m.slice(1) }}</button>
        </div>
        <label>
          Over
          <select v-model="placeId">
            <option v-for="p in PLACES" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
      </fieldset>
      <label>
        Pixels
        <select v-model.number="pixelHeight" @change="resize">
          <option :value="160">Crunchy (160 lines)</option>
          <option :value="220">Classic (220 lines)</option>
          <option :value="320">Soft (320 lines)</option>
        </select>
      </label>
      <label class="tw__check"><input v-model="dither" type="checkbox" /> Dither to a small palette</label>
      <label>
        How far you can see
        <input v-model.number="visibility" type="range" min="0.6" max="1.6" step="0.05" />
      </label>
      <template v-if="demo">
        <form class="tw__row" @submit.prevent="emit('regrow', seedInput.trim() || todaySeed())">
          <input v-model="seedInput" aria-label="Seed" spellcheck="false" />
          <button type="submit">Grow</button>
          <button type="button" @click="emit('regrow', todaySeed())">Today</button>
        </form>
        <p class="tw__muted">The other spirits here are simulated, to give the woods some life.</p>
        <div class="tw__row tw__row--links">
          <router-link :to="{ path: '/prototype/paths', query: { seed } }">2D lantern map</router-link>
          <router-link to="/">Into the real woods</router-link>
        </div>
      </template>
      <p v-else class="tw__muted">Today's woods: {{ seed }}. They regrow at midnight.</p>
    </aside>

    <p v-if="!here && !mapOpen" class="tw__hint">
      <span class="tw__wide">W/S walk · A/D turn · Q/E sidestep · Shift run · drag or R/F to look up and down · Tab map</span>
      <span class="tw__narrow">Left side: drag to walk · right side: drag to look</span>
    </p>
  </div>
</template>

<script setup>
import * as THREE from 'three'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useNow } from '../composables/useNow'
import { generateDecor } from './map/decor.js'
import { generateWoods } from './map/generator.js'
import { buildNetwork } from './map/network.js'
import { LANDMARK_LABELS } from './map/rooms.js'
import { themeOf } from './clearings.js'
import { createController, EYE_HEIGHT } from './controller.js'
import { layoutWoods, SUMMIT_NAME } from './layout.js'
import { createParchmentMap } from './parchment.js'
import { placeSites } from './sites.js'
import { createShore, ISLAND_PADDING, landingAt, runStreamToLake } from './shore.js'
import { rgb01 } from './palette.js'
import { createUniforms, MAX_LIGHTS, POST_FRAG, POST_VERT } from './shading.js'
import { createWorld } from './scene.js'
import { buildAtlas, paintTreeline } from './sprites.js'
import { chooseHill, createTerrain } from './terrain.js'
import { lightingFor, moonPhaseName, momentsOf, PLACES, skyAt } from './sky/astro.js'
import { DEPART_MARGIN } from './travel.js'

/**
 * The 2.5D woods: renders the day's woods from a seed and lets you roam them. Who else is there comes
 * from the company (see company.js): real shades from the server, or simulated spirits in the demo.
 */
const props = defineProps({
  seed: { type: String, required: true },
  /** Clearing to start in (null: just outside the first one). */
  spawn: { type: String, default: null },
  /** Where your boat came ashore: a bearing (radians) round the island. You start beside it. */
  landing: { type: Number, default: null },
  /** (world) => company; called whenever the woods are (re)built. */
  makeCompany: { type: Function, required: true },
  myName: { type: String, default: '' },
  /** The offline demo: seed controls, and a note that the spirits are simulated. */
  demo: { type: Boolean, default: false },
  /** {id, text}: something to tell the user (connection trouble, server notices). */
  notice: { type: Object, default: null },
})
const emit = defineEmits(['select-shade', 'regrow'])

const todaySeed = () => new Date().toISOString().slice(0, 10)
const seedInput = ref(props.seed)
const summitName = SUMMIT_NAME

const glCanvas = ref(null)
const mapCanvas = ref(null)
const labelsEl = ref(null)
const logEl = ref(null)
const inputEl = ref(null)
const failed = ref('')
const here = ref(null) // the clearing you're standing in
const atSummit = ref(false)
const banner = ref(null)
const flash = ref(null)
const caption = ref('')
const mapOpen = ref(false)
const toolsOpen = ref(false)
const pixelHeight = ref(220)
const dither = ref(true)
const visibility = ref(1)
const draft = ref('')
const company = shallowRef(null)
const timeMode = ref('live') // live | lapse | fixed
const placeId = ref(PLACES[0].id)
const skyText = ref('')
const now = useNow()

const MESSAGE_LIFETIME_MS = 180_000
const visibleLog = computed(() =>
  (company.value?.lines(here.value?.id) ?? [])
    .filter((m) => now.value - m.ts < MESSAGE_LIFETIME_MS)
    .map((m) => ({ ...m, opacity: Math.max(0.15, 1 - (now.value - m.ts) / MESSAGE_LIFETIME_MS) })),
)
const chatState = computed(() => company.value?.chat(here.value?.id) ?? { open: false, note: null })
watch(visibleLog, () => nextTick(() => logEl.value && (logEl.value.scrollTop = logEl.value.scrollHeight)))
// the server turned down something you said: give it back to edit
watch(
  () => company.value?.bounced?.value,
  (b) => b && !draft.value && (draft.value = b.text),
)
const GATHER_WORDS = {
  pool: 'by the pool',
  fernglow: 'among the ferns',
  wisps: 'among the lights',
  whitefire: 'by the fire',
  bluefire: 'by the cold fire',
  lanternHang: 'under the lantern',
  lanternGround: 'by the lantern',
  lanternPost: 'by the lantern',
}
const gatherWord = computed(() => GATHER_WORDS[themeOf(here.value?.id).focal] || 'here')
const quietLine = computed(() => {
  const sub = themeOf(here.value?.id).subtitle
  return `${sub[0].toUpperCase()}${sub.slice(1)}. Say something, or just stay a while.`
})

let renderer = null
let camera = null
let lowRes = null
let post = null
let uniforms = null
let world = null
let mapView = null
let raf = 0
let last = 0
let time = 0
let seq = 0
let camY = null
let skyClock = Date.now()
let skyComputedAt = -Infinity
let sky = null
let light = null
let bannerTimer = null
const keys = new Set()
const touch = { id: null, x: 0, y: 0, forward: 0, turn: 0, look: false }
let drag = null

// ---------------------------------------------------------------- building

const atlas = buildAtlas()
const treelineCanvas = paintTreeline()

/** Where you start in a clearing: a few steps from its gathering point, facing it. */
function spawnPoint(woods, layout, id) {
  const c = woods.clearings.find((x) => x.id === id)
  if (!c) {
    const first = woods.clearings[0]
    return { x: first.x + first.r + 5, z: first.z, yaw: Math.PI }
  }
  const h = layout.hearths.find((x) => x.clearing === id) || c
  let dx = c.x - h.x
  let dz = c.z - h.z
  let len = Math.hypot(dx, dz)
  if (len < 0.5) [dx, dz, len] = [1, 0, 1]
  const pond = layout.ponds.find((p) => Math.hypot(p.x - h.x, p.z - h.z) < 1)
  const d = pond ? pond.r + 4.5 : 5.5
  const x = h.x + (dx / len) * d
  const z = h.z + (dz / len) * d
  return { x, z, yaw: Math.atan2(h.z - z, h.x - x) }
}

function build() {
  world?.view.dispose()
  saveMemory()
  const woods = generateWoods(props.seed)
  const hill = chooseHill(woods)
  const shore = createShore(woods, { hill }) // the woods are an island
  woods.stream = runStreamToLake(woods.stream, shore)
  const decor = generateDecor(woods)
  const sites = placeSites(woods, { hill, shore })
  const layout = layoutWoods(woods, decor, { hill, sites, shore })
  const terrain = createTerrain(woods, { padding: ISLAND_PADDING, ponds: layout.ponds, hill, shore })
  const net = buildNetwork(woods)
  const view = createWorld({ woods, layout, terrain, atlas, treelineCanvas, padding: ISLAND_PADDING, uniforms })
  world = {
    woods,
    decor,
    layout,
    terrain,
    net,
    view,
    gather: new Map(layout.hearths.map((h) => [h.clearing, h])),
    ctrl: createController(woods, layout, {
      padding: ISLAND_PADDING,
      start: props.landing != null && !props.spawn ? landingAt(shore, woods.stream, props.landing).stand : spawnPoint(woods, layout, props.spawn),
    }),
    landing: props.landing,
    boatSpots: new Map(), // boat id -> where it lies on the shore
    boatsKey: '',
    discovered: new Set(props.spawn ? [props.spawn] : []),
    found: new Set(), // clearings arrived in, and 'summit'
    sitesFound: new Set(),
    swell: new Map(),
    lastReveal: null,
  }
  mapView = createParchmentMap(mapCanvas.value, { woods, layout, hill, sites, seed: props.seed })
  recallMemory()
  const map = mapView
  setTimeout(() => map === mapView && map.prepare(), 1500) // ink the sheet before you first open it
  here.value = null
  camY = null
  clearLabels()
  company.value = props.makeCompany(world)
  if (props.landing != null && !props.spawn) bannerFor('The Twilight Woods', 'you have come ashore on the island', 5600)
}

watch(
  () => props.seed,
  (next) => {
    seedInput.value = next
    if (renderer) build()
  },
)

// What you've explored today stays on this device (never the server), for today's woods only.
const MEMORY_KEY = 'shadedwoods.map'
let memorySavedAt = 0

function saveMemory() {
  if (!world || !mapView) return
  try {
    const memory = {
      seed: world.woods.seed,
      ...mapView.snapshot(),
      discovered: [...world.discovered],
      found: [...world.found],
      sitesFound: [...world.sitesFound],
    }
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory))
  } catch {
    // storage full or unavailable: the map just won't outlast the page
  }
}

function recallMemory() {
  try {
    const memory = JSON.parse(localStorage.getItem(MEMORY_KEY) || 'null')
    if (!memory || memory.seed !== world.woods.seed) return // another day's woods: start afresh
    mapView.restore(memory)
    memory.discovered?.forEach((id) => world.discovered.add(id))
    memory.found?.forEach((id) => world.found.add(id))
    memory.sitesFound?.forEach((id) => world.sitesFound.add(id))
  } catch {
    // unreadable memory: start afresh
  }
}

function initRenderer() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas.value, antialias: false, powerPreference: 'high-performance' })
  } catch {
    failed.value = 'This prototype needs WebGL, which this browser has turned off.'
    return false
  }
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // palette colours go to screen untouched
  camera = new THREE.PerspectiveCamera(68, 1, 0.1, 1200)
  camera.rotation.order = 'YXZ' // turn, then look up/down
  uniforms = createUniforms()
  lowRes = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true })
  post = {
    scene: new THREE.Scene(),
    camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    material: new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: lowRes.texture },
        uLowRes: { value: new THREE.Vector2(4, 4) },
        uDither: { value: 1 },
        uLevels: { value: 14 },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    }),
  }
  post.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post.material))
  return true
}

function resize() {
  if (!renderer) return
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h, false)
  // whole-number pixel scale, so every low-res pixel is the same size on screen
  const scale = Math.max(1, Math.round(h / pixelHeight.value))
  const lw = Math.ceil(w / scale)
  const lh = Math.ceil(h / scale)
  lowRes.setSize(lw, lh)
  post.material.uniforms.uLowRes.value.set(lw, lh)
  camera.aspect = lw / lh
  // On tall (portrait) screens, widen the view so you can still see around you (~62° across).
  const minHorizontal = (62 * Math.PI) / 180
  const neededVertical = (2 * Math.atan(Math.tan(minHorizontal / 2) / camera.aspect) * 180) / Math.PI
  camera.fov = Math.min(100, Math.max(68, neededVertical))
  camera.updateProjectionMatrix()
  if (mapOpen.value) mapView?.resize()
}

watch(dither, (v) => post && (post.material.uniforms.uDither.value = v ? 1 : 0))
watch([timeMode, placeId], () => {
  skyComputedAt = -Infinity
})

// ---------------------------------------------------------------- the sky

const place = () => PLACES.find((p) => p.id === placeId.value) || PLACES[0]

function setMoment(name) {
  skyClock = momentsOf(new Date(), place())[name].getTime()
  timeMode.value = 'fixed'
  skyComputedAt = -Infinity
}

function advanceSky(dt) {
  if (timeMode.value === 'live') skyClock = Date.now()
  else if (timeMode.value === 'lapse') skyClock += dt * 1000 * 360
  // live: refresh every few seconds; time-lapse: whenever the sky has moved a little
  const stale = timeMode.value === 'lapse' ? Math.abs(skyClock - skyComputedAt) > 20_000 : Math.abs(skyClock - skyComputedAt) > 5_000
  if (!sky || stale) {
    skyComputedAt = skyClock
    sky = skyAt(new Date(skyClock), place())
    light = lightingFor(sky)
    const when = new Date(skyClock).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    skyText.value = `${when} over ${place().name.split(',')[0]} · ${moonPhaseName(sky.moon)}, ${Math.round(sky.moon.fraction * 100)}% lit, ${sky.moon.alt > 0 ? 'up' : 'below the horizon'}`
  }
}

const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** The sky's light, then each clearing's own air blended in as you approach (Doom's sectors). */
function applyAtmosphere() {
  const st = world.ctrl.state
  let zone = null
  let weight = 0
  for (const c of world.woods.clearings) {
    const w = 1 - smoothstep(c.r * 0.9, c.r + 14, Math.hypot(st.x - c.x, st.z - c.z))
    if (w > weight) {
      weight = w
      zone = themeOf(c.id).zone
    }
  }
  let ambient = light.ambient
  let fog = light.fog
  let far = light.far
  if (zone) {
    ambient = ambient.map((v, i) => v * (1 + (zone.tint[i] - 1) * weight))
    const zoneFog = mix(rgb01(zone.fog), light.fog.map((v) => v * 0.85), light.day * 0.6)
    fog = mix(fog, zoneFog, weight * zone.fogMix)
    far = far + (Math.min(far, zone.far + light.day * 30) - far) * weight
  }
  // up on the hill the air clears and you can see out over the woods
  const hill = world.terrain.hill
  const lift = smoothstep(0.45, 0.9, world.terrain.height(st.x, st.z) / hill.h)
  far *= 1 + lift * 0.9
  fog = fog.map((v) => v * (1 - lift * 0.12))
  uniforms.uAmbient.value.setRGB(...ambient)
  uniforms.uFog.value.setRGB(...fog)
  uniforms.uFar.value = far * visibility.value
  uniforms.uMoonDir.value.set(...light.keyLight)
  uniforms.uKeyStrength.value = light.keyStrength
  // the Moon's path on the water
  const moonGlade = sky.moon.alt > 0 ? light.moonUp * (1 - light.day) : 0
  uniforms.uReflectDir.value.set(...sky.moon.dir, moonGlade)
  return fog
}

// ---------------------------------------------------------------- spirit labels (DOM over the canvas)

const labelNodes = new Map() // spirit key -> element
function clearLabels() {
  labelsEl.value.replaceChildren()
  labelNodes.clear()
}

function labelFor(s) {
  let el = labelNodes.get(s.key)
  if (!el) {
    el = document.createElement('div')
    el.className = 'tw__spirit'
    el.innerHTML = '<span class="tw__spirit-said"></span><span class="tw__spirit-name"></span>'
    if (s.shadeId) {
      // a real shade: its name opens block / report
      const name = el.children[1]
      name.classList.add('tw__spirit-name--button')
      name.setAttribute('role', 'button')
      name.title = 'Block or report'
      name.addEventListener('click', () => selectShade(s.shadeId, s.name, name))
    }
    labelsEl.value.appendChild(el)
    labelNodes.set(s.key, el)
  }
  return el
}

function selectShade(shade_id, name, el) {
  emit('select-shade', { shade_id, name, el })
}

const project = new THREE.Vector3()
function placeLabels() {
  const { gather, terrain } = world
  const crowd = company.value
  const st = world.ctrl.state
  const live = new Set()
  crowd.spirits.forEach((s) => {
    live.add(s.key)
    const el = labelFor(s)
    const at = crowd.placeOf(s, gather)
    const dist = at ? Math.hypot(at.x - st.x, at.z - st.z) : Infinity
    if (!at || s.fade < 0.6 || dist > 24 || mapOpen.value) {
      el.style.display = 'none'
      return
    }
    project.set(at.x, terrain.height(at.x, at.z) + at.y + 0.9, at.z).project(camera)
    if (project.z > 1 || Math.abs(project.x) > 1.1 || Math.abs(project.y) > 1.1) {
      el.style.display = 'none'
      return
    }
    el.style.display = 'block'
    el.style.transform = `translate(-50%, -100%) translate(${((project.x + 1) / 2) * window.innerWidth}px, ${((1 - project.y) / 2) * window.innerHeight}px)`
    el.style.opacity = String(Math.min(1, (24 - dist) / 8))
    el.children[0].textContent = s.said?.text ?? ''
    el.children[1].textContent = s.name
    el.children[1].style.color = s.color
  })
  for (const [key, el] of labelNodes) {
    if (live.has(key)) continue
    el.remove()
    labelNodes.delete(key)
  }
}

// ---------------------------------------------------------------- the loop

const VIOLET = [0.79, 0.63, 1.0]
/** Every boat on the shore, where it lies (worked out once per boat), and kept solid to walk into. */
function boatsOnShore() {
  const list = company.value.boats()
  const key = list.map((b) => `${b.id}@${b.bearing}`).join('|')
  const spots = []
  for (const b of list) {
    let spot = world.boatSpots.get(`${b.id}@${b.bearing}`)
    if (!spot) {
      spot = landingAt(world.layout.shore, world.woods.stream, b.bearing)
      world.boatSpots.set(`${b.id}@${b.bearing}`, spot)
    }
    spots.push({ ...spot, mine: b.mine })
  }
  if (key !== world.boatsKey) {
    world.boatsKey = key
    world.ctrl.setObstacles(spots.flatMap((sp) => sp.parts))
  }
  return spots
}

function updateDynamic() {
  const { view, layout, gather, terrain, ctrl } = world
  const crowd = company.value
  const cam = ctrl.state
  const H = terrain.height
  const dyn = view.dynamic
  dyn.reset()
  const frame = Math.floor(time * 7) % 2
  for (const h of layout.hearths) {
    if (h.focal === 'whitefire' || h.focal === 'bluefire') dyn.add(`${h.focal}_${frame}`, h.x, H(h.x, h.z), h.z, 1.2)
    if (h.focal === 'wisps') {
      for (let i = 0; i < 5; i += 1) {
        const a = time * 0.3 + (i / 5) * Math.PI * 2
        const r = 2.4 + Math.sin(time * 0.7 + i) * 0.7
        const x = h.x + Math.cos(a) * r
        const z = h.z + Math.sin(a) * r
        dyn.add('spirit', x, H(x, z) + 1.1 + Math.sin(time * 1.1 + i) * 0.4, z, 0.45, { tint: VIOLET })
      }
    }
  }
  for (const s of crowd.spirits) {
    const at = crowd.placeOf(s, gather)
    if (!at || s.fade <= 0) continue
    dyn.add('spirit', at.x, H(at.x, at.z) + at.y - 0.35, at.z, 0.75, { tint: hexTint(s.color), opacity: s.fade })
  }
  // company in clearings you're not in: unnamed lights round the fire, seen from afar
  for (const h of layout.hearths) {
    const n = Math.min(6, crowd.glows(h.clearing))
    if (!n || Math.hypot(h.x - cam.x, h.z - cam.z) > 80) continue
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + time * 0.05 + i
      const x = h.x + Math.cos(a) * 3.8
      const z = h.z + Math.sin(a) * 3.8
      dyn.add('spirit', x, H(x, z) + 0.9 + Math.sin(time * 1.3 + i * 2) * 0.12, z, 0.7, { opacity: 0.6 })
    }
  }
  // other travellers on the paths: faint, uncoloured lights in the distance
  for (const w of crowd.lights({ x: cam.x, z: cam.z })) {
    dyn.add('spirit', w.x, H(w.x, w.z) + 0.9, w.z, 0.6, { opacity: w.alpha * 0.85 })
  }
  // boats, Doom-style: side-on or end-on, whichever way you're looking at them
  for (const boat of boatsOnShore()) {
    const d = Math.hypot(boat.x - cam.x, boat.z - cam.z)
    if (d > 120) continue
    const view = Math.atan2(boat.z - cam.z, boat.x - cam.x) - boat.inland
    const along = Math.abs(Math.cos(view)) > 0.78
    const y = H(boat.x, boat.z) - 0.15
    if (along) dyn.add('boat_end', boat.x, y, boat.z, 1.45)
    else dyn.add('boat_side', boat.x, y, boat.z, 3.4, { flip: Math.sin(view) > 0 })
  }
  dyn.commit()
}

const tintCache = new Map()
function hexTint(hex) {
  if (!tintCache.has(hex)) tintCache.set(hex, rgb01(hex))
  return tintCache.get(hex)
}

function updateLights(dt) {
  const { layout, ctrl, terrain } = world
  const L = uniforms.uLights.value
  const C = uniforms.uLightColors.value
  const R = uniforms.uReflectLights.value
  const st = ctrl.state
  const night = 1 - light.day * 0.8
  L[0].set(st.x, terrain.height(st.x, st.z) + 1.3, st.z, 8)
  C[0].setRGB(0.18 * night, 0.22 * night, 0.3 * night) // your own faint spirit-light
  const lanterns = []
  layout.hearths.forEach((h, i) => {
    const theme = themeOf(h.clearing)
    const people = company.value.occupancy(h.clearing) + (here.value?.id === h.clearing ? 1 : 0)
    const swell = Math.max(0, (world.swell.get(h.clearing) || 0) - dt * 0.3)
    world.swell.set(h.clearing, swell)
    const flicker = 0.88 + 0.12 * Math.sin(time * 9.1 + i) * Math.sin(time * 5.3 + i * 2)
    const y = terrain.height(h.x, h.z) + 1.1
    L[i + 1].set(h.x, y, h.z, theme.light.radius + Math.min(people, 6) * 2 + swell * 10) // company and arrival brighten it
    const k = flicker * (1 + swell * 0.8) * (1 - light.day * 0.6)
    C[i + 1].setRGB(theme.light.color[0] * k, theme.light.color[1] * k, theme.light.color[2] * k)
    if (h.focal.startsWith('lantern') || h.focal.endsWith('fire')) lanterns.push({ h, y, d: Math.hypot(h.x - st.x, h.z - st.z) })
  })
  // the minor places that glow (a left lantern, a shrine's candle), nearest first, in the lights left over
  const free = MAX_LIGHTS - 1 - layout.hearths.length
  const lit = layout.sites
    .filter((site) => site.light)
    .map((site) => ({ site, d: Math.hypot(site.x - st.x, site.z - st.z) }))
    .sort((a, b) => a.d - b.d)
  for (let i = 0; i < free; i += 1) {
    const slot = 1 + layout.hearths.length + i
    const l = lit[i]
    if (!l || l.d > 90) {
      L[slot].set(0, -999, 0, 0.001)
      C[slot].setRGB(0, 0, 0)
      continue
    }
    const { site } = l
    const flicker = 0.9 + 0.1 * Math.sin(time * 8.3 + site.x) * Math.sin(time * 4.9 + site.z)
    const k = flicker * (1 - light.day * 0.7)
    L[slot].set(site.x, terrain.height(site.x, site.z) + 1, site.z, site.light.radius)
    C[slot].setRGB(site.light.color[0] * k, site.light.color[1] * k, site.light.color[2] * k)
  }
  lanterns.sort((a, b) => a.d - b.d)
  R.forEach((r, i) => {
    const l = lanterns[i]
    if (l && l.d < 60) r.set(l.h.x, l.y, l.h.z, 0.85 * (1 - light.day * 0.7))
    else r.set(0, -999, 0, 0)
  })
}

function bannerFor(title, subtitle, ms, minor = false) {
  if (bannerTimer) clearTimeout(bannerTimer)
  seq += 1
  const id = seq
  banner.value = { id, title, subtitle, minor }
  bannerTimer = setTimeout(() => banner.value?.id === id && (banner.value = null), ms)
}

/** Stepping into a clearing is an event: its name and line, a breath of its light. */
function arrive(c) {
  const theme = themeOf(c.id)
  const first = !world.found.has(c.id)
  world.found.add(c.id)
  bannerFor(c.name, first ? theme.subtitle : null, first ? 5200 : 3000)
  const [r, g, b] = theme.light.color.map((v) => Math.min(255, Math.round((v / 1.9) * 255)))
  seq += 1
  flash.value = { id: seq, color: `rgba(${r}, ${g}, ${b}, ${first ? 0.42 : 0.24})` }
  world.swell.set(c.id, 1)
}

function checkPlaces() {
  const { woods, ctrl, layout } = world
  const st = ctrl.state
  let inside = here.value
  if (inside && Math.hypot(st.x - inside.x, st.z - inside.z) > inside.r + DEPART_MARGIN) inside = null
  for (const c of woods.clearings) {
    const d = Math.hypot(st.x - c.x, st.z - c.z)
    if (d < c.r + 25) world.discovered.add(c.id)
    if (!inside && d < c.r) inside = c
  }
  if (inside !== here.value) {
    here.value = inside
    if (inside) arrive(inside)
  }

  const s = layout.summit
  const ds = Math.hypot(st.x - s.x, st.z - s.z)
  if (!atSummit.value && ds < s.r) {
    atSummit.value = true
    const first = !world.found.has('summit')
    world.found.add('summit')
    bannerFor(s.name, first ? 'the whole sky above, and the woods below' : null, first ? 5200 : 3000)
  } else if (atSummit.value && ds > s.r + 8) {
    atSummit.value = false
  }

  // the minor places: found the first time you come close, named quietly after that
  let near = ''
  for (const site of layout.sites) {
    const d = Math.hypot(st.x - site.x, st.z - site.z)
    if (d > site.clear + 2.5) continue
    if (!world.sitesFound.has(site.id)) {
      world.sitesFound.add(site.id)
      bannerFor(site.name, site.line, 4800, true)
      saveMemory()
    } else if (!banner.value) {
      near = site.name
    }
  }
  for (const l of woods.landmarks) {
    if (l.kind === 'bank' && Math.hypot(st.x - l.x, st.z - l.z) < 6) near = LANDMARK_LABELS.bank
  }
  caption.value = near
}

function frame(t) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0)
  last = t
  time += dt
  const { ctrl, terrain } = world

  const typing = document.activeElement === inputEl.value
  const k = (code) => !typing && keys.has(code)
  const input = {
    forward: (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) + touch.forward,
    turn: (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + touch.turn,
    strafe: (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0),
    run: k('ShiftLeft') || k('ShiftRight'),
  }
  const st = ctrl.update(dt, mapOpen.value ? {} : input)
  const lookKeys = (k('KeyR') || k('PageUp') ? 1 : 0) - (k('KeyF') || k('PageDown') ? 1 : 0)
  if (lookKeys) ctrl.lookBy(lookKeys * 1.2 * dt)

  const eye = terrain.height(st.x, st.z) + EYE_HEIGHT + Math.sin(st.bob) * 0.07
  camY = camY === null ? eye : camY + (eye - camY) * Math.min(1, dt * 12)
  camera.position.set(st.x, camY, st.z)
  camera.rotation.set(st.pitch, -st.yaw - Math.PI / 2, 0)

  advanceSky(dt)
  const fog = applyAtmosphere()
  world.view.sky.update(sky, light, camera.position, time, fog)

  company.value.update(dt, here.value, { x: st.x, z: st.z })
  updateDynamic()
  updateLights(dt)
  uniforms.uCam.value.set(st.x, camY, st.z)
  uniforms.uTime.value = time

  renderer.setRenderTarget(lowRes)
  renderer.render(world.view.scene, camera)
  renderer.setRenderTarget(null)
  renderer.render(post.scene, post.camera)

  checkPlaces()
  placeLabels()

  if (!world.lastReveal || Math.hypot(st.x - world.lastReveal.x, st.z - world.lastReveal.z) > 1.5) {
    mapView.reveal(st.x, st.z, 24)
    world.lastReveal = { x: st.x, z: st.z }
  }
  if (mapOpen.value) {
    mapView.render({
      player: { x: st.x, z: st.z },
      heading: st.yaw,
      dt,
      discovered: world.discovered,
      found: world.found,
      sitesFound: world.sitesFound,
      boat: boatsOnShore().find((b) => b.mine) ?? null,
    })
  }
  if (t - memorySavedAt > 20_000) {
    memorySavedAt = t
    saveMemory()
  }
}

// ---------------------------------------------------------------- chat

function say() {
  const text = draft.value.trim()
  if (!text || !here.value || !chatState.value.open) return
  if (company.value.myName !== undefined) company.value.myName = props.myName
  if (company.value.say(text)) draft.value = ''
}

// ---------------------------------------------------------------- input

function toggleMap() {
  mapOpen.value = !mapOpen.value
  if (mapOpen.value) nextTick(() => mapView?.resize())
}

function onKeyDown(e) {
  if (document.activeElement === inputEl.value) return
  if (e.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.code === 'Tab' || e.code === 'KeyM') {
    e.preventDefault()
    toggleMap()
    return
  }
  if (e.code === 'Escape' && mapOpen.value) {
    toggleMap()
    return
  }
  if (e.code === 'Enter' && here.value) {
    e.preventDefault()
    inputEl.value?.focus()
    return
  }
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code.startsWith('Page')) e.preventDefault()
  keys.add(e.code)
}

function onKeyUp(e) {
  keys.delete(e.code)
}

function onPointerDown(e) {
  if (e.pointerType === 'touch') {
    touch.id = e.pointerId
    touch.x = e.clientX
    touch.y = e.clientY
    touch.look = e.clientX > window.innerWidth * 0.45 // right side looks, left side walks
  } else if (e.button === 0) {
    drag = { x: e.clientX, y: e.clientY }
  }
  inputEl.value?.blur()
}

function onPointerMove(e) {
  if (e.pointerType === 'touch' && e.pointerId === touch.id) {
    const clamp = (v) => Math.max(-1, Math.min(1, v))
    if (touch.look) {
      world?.ctrl.turnBy((e.clientX - touch.x) * 0.006)
      world?.ctrl.lookBy(-(e.clientY - touch.y) * 0.006)
      touch.x = e.clientX
      touch.y = e.clientY
    } else {
      touch.forward = clamp(-(e.clientY - touch.y) / 70)
      touch.turn = clamp((e.clientX - touch.x) / 90)
    }
  } else if (drag && world) {
    world.ctrl.turnBy((e.clientX - drag.x) * 0.0055)
    world.ctrl.lookBy(-(e.clientY - drag.y) * 0.0045)
    drag = { x: e.clientX, y: e.clientY }
  }
}

function onPointerUp(e) {
  if (e.pointerId === touch.id) {
    touch.id = null
    touch.forward = 0
    touch.turn = 0
  }
  drag = null
}

const onBlur = () => keys.clear()

onMounted(() => {
  if (!initRenderer()) return
  build()
  resize()
  advanceSky(0)
  window.addEventListener('resize', resize)
  window.addEventListener('pagehide', saveMemory)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  window.addEventListener('blur', onBlur)
  if (import.meta.env.DEV) {
    window.__twilight = {
      get world() {
        return world
      },
      get sky() {
        return sky
      },
      get company() {
        return company.value
      },
      get map() {
        return mapView
      },
      camera,
      setMoment,
    }
  }
  raf = requestAnimationFrame(frame)
})

onUnmounted(() => {
  saveMemory()
  window.removeEventListener('pagehide', saveMemory)
  cancelAnimationFrame(raf)
  clearTimeout(bannerTimer)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  window.removeEventListener('blur', onBlur)
  world?.view.dispose()
  lowRes?.dispose()
  post?.material.dispose()
  renderer?.dispose()
})
</script>

<style scoped>
.tw {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #0a0d20;
  color: #dfe3f6;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  user-select: none;
}
.tw__gl {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  image-rendering: pixelated;
  touch-action: none;
  cursor: grab;
}
.tw__gl:active {
  cursor: grabbing;
}

.tw__labels {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tw__labels :deep(.tw__spirit) {
  position: absolute;
  left: 0;
  top: 0;
  display: none;
  text-align: center;
  white-space: nowrap;
  text-shadow: 0 1px 3px #000, 0 0 8px #000;
}
.tw__labels :deep(.tw__spirit-said) {
  display: block;
  max-width: 16rem;
  margin: 0 auto 0.15rem;
  white-space: normal;
  font-size: 0.95rem;
  font-style: italic;
  color: #f3f1ff;
}
.tw__labels :deep(.tw__spirit-name) {
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  opacity: 0.85;
}
.tw__labels :deep(.tw__spirit-name--button) {
  pointer-events: auto;
  cursor: pointer;
}
.tw__labels :deep(.tw__spirit-name--button:hover) {
  opacity: 1;
  text-decoration: underline dotted;
}

kbd {
  font: inherit;
  font-size: 0.72em;
  padding: 0 0.35em;
  border: 1px solid rgba(160, 170, 230, 0.3);
  border-radius: 3px;
  color: #a7acd0;
}

.tw__hud {
  position: absolute;
  top: 0.8rem;
  left: 1rem;
  right: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  pointer-events: none;
  text-shadow: 0 1px 6px #000;
}
.tw__hud h1 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: normal;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #b9bde6;
}
.tw__hud p {
  margin: 0.1rem 0 0;
  font-size: 0.85rem;
  font-style: italic;
  color: #8f95c4;
}
.tw__hud-buttons {
  display: flex;
  gap: 0.5rem;
  pointer-events: auto;
}

button,
select,
.tw__tools a,
.tw input:not([type='checkbox']):not([type='range']) {
  padding: 0.3rem 0.75rem;
  border: 1px solid rgba(150, 160, 230, 0.28);
  border-radius: 4px;
  background: rgba(8, 10, 28, 0.8);
  color: #dfe3f6;
  font: inherit;
  font-size: 0.85rem;
  text-decoration: none;
}
button {
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: rgba(190, 200, 255, 0.6);
}
button:disabled {
  opacity: 0.45;
}
button[aria-pressed='true'] {
  border-color: #ffc26b;
  color: #ffd99a;
}

.tw__title {
  position: absolute;
  top: 20%;
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  max-width: calc(100% - 2rem);
  text-align: center;
  pointer-events: none;
}
.tw__title-name {
  font-size: clamp(1.8rem, 5vw, 3.2rem);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: #ece6ff;
  text-shadow: 0 0 22px rgba(150, 110, 170, 0.9), 0 2px 4px #000;
  white-space: nowrap;
}
.tw__title--minor {
  top: 24%;
}
.tw__title--minor .tw__title-name {
  letter-spacing: 0.14em;
  color: #e4ddf3;
}
.tw__title--small .tw__title-name {
  font-size: clamp(1.3rem, 3.2vw, 2rem);
}
.tw__title-sub {
  font-size: clamp(0.95rem, 2vw, 1.2rem);
  font-style: italic;
  letter-spacing: 0.04em;
  color: #cfcbe8;
  text-shadow: 0 1px 6px #000;
}
.tw__flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at center, var(--flash) 0%, transparent 70%);
  animation: tw-flash 2.2s ease-out forwards;
}
@keyframes tw-flash {
  from { opacity: 1; }
  to { opacity: 0; }
}
.title-enter-active {
  transition: opacity 1.2s ease, letter-spacing 2s ease;
}
.title-leave-active {
  transition: opacity 1.6s ease;
}
.title-enter-from {
  opacity: 0;
  letter-spacing: 0.4em;
}
.title-leave-to {
  opacity: 0;
}

.tw__caption {
  position: absolute;
  bottom: 22%;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  font-style: italic;
  color: #c9cbe8;
  text-shadow: 0 1px 6px #000;
  pointer-events: none;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.8s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.tw__map {
  position: absolute;
  inset: 3.5rem 1rem 1rem;
  width: calc(100% - 2rem);
  height: calc(100% - 4.5rem);
  border: 1px solid rgba(150, 160, 230, 0.25);
  background: rgba(3, 5, 14, 0.92);
  cursor: pointer;
}

.tw__chat {
  position: absolute;
  left: 50%;
  bottom: 1rem;
  transform: translateX(-50%);
  width: min(34rem, calc(100% - 2rem));
  padding: 0.6rem 0.7rem 0.7rem;
  border: 1px solid rgba(150, 160, 230, 0.25);
  border-radius: 6px;
  background: rgba(6, 8, 24, 0.72);
  backdrop-filter: blur(3px);
}
.chat-enter-active,
.chat-leave-active {
  transition: opacity 0.6s ease, transform 0.6s ease;
}
.chat-enter-from,
.chat-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
.tw__log {
  max-height: 9.5rem;
  overflow-y: auto;
  margin-bottom: 0.5rem;
  scrollbar-width: thin;
}
.tw__quiet {
  margin: 0.2rem 0;
  font-style: italic;
  color: #8f95c4;
  font-size: 0.88rem;
}
.tw__line {
  margin: 0.15rem 0;
  font-size: 0.92rem;
  user-select: text;
}
.tw__who {
  margin-right: 0.45rem;
  font-weight: bold;
}
.tw__who--button {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-weight: bold;
  font-size: inherit;
  cursor: pointer;
}
.tw__who--button:hover {
  text-decoration: underline dotted;
}
.tw__notice {
  position: absolute;
  top: 4.2rem;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(90%, 28rem);
  margin: 0;
  padding: 0.4rem 1rem;
  border: 1px solid rgba(240, 190, 150, 0.35);
  border-radius: 999px;
  background: rgba(20, 12, 8, 0.82);
  color: #f3d9c4;
  font-size: 0.88rem;
  text-align: center;
  pointer-events: none;
}
.tw__say input:disabled {
  opacity: 0.6;
}
.tw__say {
  display: flex;
  gap: 0.4rem;
}
.tw__say input {
  flex: 1;
  min-width: 0;
}

.tw__tools {
  position: absolute;
  top: 3.6rem;
  right: 1rem;
  width: min(18rem, calc(100% - 2rem));
  padding: 0.8rem 0.9rem;
  border: 1px solid rgba(150, 160, 230, 0.25);
  border-radius: 6px;
  background: rgba(6, 8, 24, 0.9);
  font-size: 0.85rem;
  display: grid;
  gap: 0.6rem;
}
.tw__sky {
  display: grid;
  gap: 0.45rem;
  margin: 0;
  padding: 0.5rem 0.6rem 0.6rem;
  border: 1px solid rgba(150, 160, 230, 0.2);
  border-radius: 4px;
}
.tw__sky legend {
  padding: 0 0.3rem;
  color: #a7acd0;
}
.tw__sky-now {
  margin: 0;
  font-style: italic;
  color: #c9cbe8;
}
.tw__row--wrap {
  flex-wrap: wrap;
}
.tw__tools h2 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: normal;
  letter-spacing: 0.06em;
}
.tw__tools label {
  display: grid;
  gap: 0.25rem;
}
.tw__check {
  display: flex !important;
  align-items: center;
  gap: 0.4rem;
}
.tw__row {
  display: flex;
  gap: 0.35rem;
}
.tw__row input {
  flex: 1;
  min-width: 0;
}
.tw__row--links {
  justify-content: space-between;
}
.tw__muted {
  margin: 0;
  font-style: italic;
  color: #8f95c4;
}

.tw__hint {
  position: absolute;
  bottom: 0.8rem;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  width: max-content;
  max-width: calc(100% - 2rem);
  text-align: center;
  font-size: 0.8rem;
  color: #7d82ad;
  text-shadow: 0 1px 4px #000;
  pointer-events: none;
}
.tw__narrow {
  display: none;
}
.tw__failed {
  position: absolute;
  inset: 40% 1rem auto;
  text-align: center;
}

@media (max-width: 720px) {
  .tw__wide,
  .tw__hud kbd {
    display: none;
  }
  .tw__narrow {
    display: inline;
  }
  .tw__title-name {
    font-size: 1.5rem;
  }
}
</style>
