<template>
  <div class="tw">
    <canvas ref="glCanvas" class="tw__gl" @pointerdown="onPointerDown" />
    <div ref="labelsEl" class="tw__labels" aria-hidden="true" />
    <!-- Join the Stars draws on the sky through this, at the woods' own pixel size -->
    <canvas
      v-show="woodsGame === 'stars'"
      ref="overlayEl"
      class="tw__overlay"
      :width="overlay.w"
      :height="overlay.h"
      :style="{ width: `${overlay.w * overlay.scale}px`, height: `${overlay.h * overlay.scale}px` }"
      @pointerdown="onOverlayPointer($event, true)"
      @pointermove="onOverlayPointer($event, null)"
      @pointerup="onOverlayPointer($event, false)"
      @pointercancel="onOverlayPointer($event, false)"
    />
    <div v-if="flash" :key="flash.id" class="tw__flash" :style="{ '--flash': flash.color }" aria-hidden="true" />
    <div v-if="veil > 0" class="tw__veil" :style="{ opacity: veil }" aria-hidden="true" />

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

    <Transition name="fade">
      <p v-if="tip && !notice" :key="tip.id" class="tw__tip" role="status">{{ tip.text }}</p>
    </Transition>

    <header class="tw__hud">
      <div>
        <h1>The twilight woods</h1>
        <p>{{ here ? here.name : atSummit ? summitName : myName ? `You are ${myName}` : '' }}</p>
      </div>
      <div class="tw__hud-buttons">
        <button
          type="button"
          class="tw__lantern"
          :aria-pressed="lanternState.raised"
          :title="lanternState.raised ? 'Others on the road can see you. Lower it to walk unseen.' : 'No one on the road can see you, nor you them.'"
          @click="toggleLantern"
        >
          {{ lanternState.raised ? 'Lantern raised' : lanternState.relightIn > 0 ? `Lantern lowered · ${Math.ceil(lanternState.relightIn)}` : 'Lantern lowered' }} <kbd>L</kbd>
        </button>
        <button type="button" :aria-pressed="mapOpen" @click="toggleMap">Map <kbd>Tab</kbd></button>
        <button type="button" :aria-pressed="toolsOpen" @click="toolsOpen = !toolsOpen">Tools</button>
        <button type="button" :aria-pressed="journalOpen" @click="journalOpen = !journalOpen">Journal <kbd>J</kbd></button>
        <slot name="hud" />
      </div>
    </header>

    <canvas v-show="mapOpen" ref="mapCanvas" class="tw__map" @pointerdown.stop="toggleMap" />

    <CompassRose v-show="!mapOpen" ref="compass" class="tw__compass" />

    <!-- sitting in a clearing: who's here, the talk, and the clearing's game -->
    <Transition name="panel">
      <ClearingPanel
        v-if="seated && here && !mapOpen && !cabinet"
        ref="panel"
        v-model:draft="draft"
        :name="here.name"
        :line="themeOf(here.id).subtitle"
        :people="people"
        :lines="visibleLog"
        :open="chatState.open"
        :note="chatState.note"
        :quiet="`Say something ${gatherWord}, or just stay a while.`"
        :game="clearingGame"
        @say="say"
        @play="openGame(clearingGame)"
        @stand="stand"
        @select-shade="(who, el) => selectShade(who.shadeId, who.name, el)"
      />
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
      <label>
        Sound
        <input v-model.number="volume" type="range" min="0" max="1" step="0.05" :disabled="muted" />
      </label>
      <label class="tw__check"><input v-model="muted" type="checkbox" /> Quiet</label>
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

    <p v-if="!here && !mapOpen && !gamePrompt && !skipHud.active && !woodsGame && !greetOpen && !someoneNear && !roadSaid.length" class="tw__hint">
      <span class="tw__wide">W/S walk · A/D turn · Q/E sidestep · Shift run · drag or R/F to look up and down · Tab map · J journal · L lantern · Enter greet</span>
      <span class="tw__narrow">Left side: drag to walk · right side: drag to look</span>
    </p>

    <!-- on your feet: what's being said here, and what you can do, one above the other -->
    <div v-if="!seated && !mapOpen && !cabinet && !skipHud.active && !woodsGame && !woodsIntro" class="tw__foot">
      <!-- out on the road: greetings from those you pass, and your own -->
      <div v-if="!here && roadSaid.length" class="tw__strip" role="log" aria-live="polite" aria-label="Greetings on the road">
        <p v-for="g in roadSaid" :key="g.id">
          <span class="tw__who" :style="{ color: g.color }">{{ g.name }}</span><span v-if="g.text">{{ g.text }}</span><span v-else class="tw__quiet">waves.</span>
        </p>
      </div>
      <div v-if="!here && greetOpen" class="tw__greet" role="group" aria-label="Greet">
        <template v-if="lanternState.raised">
          <button v-for="g in greetChoices" :key="g.phrase" type="button" @click="pickGreeting(g)"><kbd>{{ g.phrase + 1 }}</kbd> {{ g.label }}</button>
        </template>
        <p v-else class="tw__quiet">Raise your lantern to greet anyone.</p>
      </div>
      <button v-else-if="!here && someoneNear" type="button" class="tw__play" @click="openGreetings">
        <kbd>Enter</kbd> Greet
      </button>
      <Transition name="fade">
        <div v-if="here && (lastSaid.length || !chatState.open)" class="tw__strip" role="log" aria-live="polite" aria-label="Talk in this clearing">
          <p v-for="m in lastSaid" :key="m.id" :style="{ opacity: m.opacity }">
            <span class="tw__who" :style="{ color: m.color }">{{ m.name }}</span><span>{{ m.text }}</span>
          </p>
          <p v-if="!chatState.open" class="tw__quiet">{{ chatState.note }}</p>
        </div>
      </Transition>
      <button v-if="gamePrompt" type="button" class="tw__play" :class="{ 'tw__play--off': !gamePrompt.available }" :disabled="!gamePrompt.available" @click="openGame(gamePrompt)">
        <template v-if="gamePrompt.available"><kbd>Space</kbd> {{ gamePrompt.label }}</template>
        <template v-else>{{ gamePrompt.note }}</template>
      </button>
      <button v-if="here && chatState.open" type="button" class="tw__play" @click="sit()">
        <kbd>{{ gamePrompt?.available ? 'Enter' : 'Space' }}</kbd> Sit {{ gatherWord }}
      </button>
    </div>
    <SkippingHud v-if="skipHud.active" :hud="skipHud.state" :note="SKIPPING.fieldNote" />
    <GameIntro v-if="woodsIntro" woods :title="woodsIntro.title" :help="woodsIntro.help" @start="beginWoods" />
    <WoodsGameHud
      v-if="woodsGame && woodsHud"
      :title="WOODS_META[woodsGame].title"
      :lines="woodsLines"
      :meter="woodsMeter"
      :lean="WOODS_PLAY[woodsGame] ? (woodsHud.lean ?? null) : null"
      :end="woodsHud.end"
      :help="WOODS_META[woodsGame].help"
      :note="WOODS_META[woodsGame].fieldNote"
    />
    <Cabinet
      v-if="cabinet"
      :key="cabinet.key"
      :game="cabinet.game"
      :place="cabinet.place"
      :day="day"
      :bests="bests"
      :traces="traces"
      :storage="journalStorage"
      :extra="cabinet.extra"
      @close="closeGame"
    />
    <Journal v-if="journalOpen" :games="JOURNAL_GAMES" :day="day" :storage="journalStorage" @close="journalOpen = false" />
  </div>
</template>

<script setup>
import * as THREE from 'three'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useNow } from '../composables/useNow'
import { generateDecor } from './map/decor.js'
import { generateWoods } from './map/generator.js'
import { makeRng } from './map/rng.js'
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
import { lightingFor, moonPhaseName, momentsOf, PLACES, raDecToVector, skyAt, toWorld } from './sky/astro.js'
import starData from './sky/stars.json'
import { DEPART_MARGIN } from './travel.js'
import { GREETINGS, greetingLabel, greetingWords, INVITE, nearestKnown } from './road.js'
import Cabinet from './games/Cabinet.vue'
import Journal from './games/Journal.vue'
import SkippingHud from './games/SkippingHud.vue'
import WoodsGameHud from './games/WoodsGameHud.vue'
import GameIntro from './games/GameIntro.vue'
import ClearingPanel from './ClearingPanel.vue'
import CompassRose from './CompassRose.vue'
import { bearingOf } from './compass.js'
import { makeRoom } from './labels.js'
import { seatedView } from './seat.js'
import { createBests } from './games/bests.js'
import { journalFor, markFound, practiceStorage, recordRound } from './games/journal.js'
import { createGateway } from './gateway.js'
import { createLeafBoats, LEAF_BOATS } from './games/leafboats.js'
import { BE_THE_SCARECROW, createScarecrow } from './games/scarecrow.js'
import { createSteppingStones, STEPPING_STONES } from './games/steppingstones.js'
import { createStillness, STILLNESS } from './games/stillness.js'
import { cairnSpots, clearingGameAt, findGameAt } from './games/places.js'
import { createSkipping, SKIPPING } from './games/skipping.js'
import { gameById, JOURNAL_GAMES } from './games/registry.js'
import { sound } from './games/sound.js'
import { createStars, STARS } from './games/stars.js'
import { createTraces } from './games/traces.js'
import { createTraceView } from './games/traceview.js'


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
  /** The arcade: carry you to this game's spot (and to night, if it needs the dark). Demo only. */
  play: { type: String, default: null },
  /** Keep scores and keepsakes in the arcade's practice journal, not your real one. */
  practice: { type: Boolean, default: false },
  /**
   * Whose map to remember for the day (an account's key, or 'demo'): what you've explored is kept
   * on this device for that account only. null keeps nothing.
   */
  remember: { type: String, default: null },
  /** Grow these nine clearings instead of the day's pick (the demo's ?visit=). [{id, name}] in grid order. */
  clearings: { type: Array, default: null },
  /** The demo's ?visit=: start in this clearing, at midnight (its northern lights on, if it has them). */
  visit: { type: String, default: null },
})
const emit = defineEmits(['select-shade', 'regrow'])

const todaySeed = () => new Date().toISOString().slice(0, 10)
const seedInput = ref(props.seed)
const summitName = SUMMIT_NAME

const glCanvas = ref(null)
const mapCanvas = ref(null)
const labelsEl = ref(null)
const panel = ref(null) // the sitting panel (its input has focus(), blur())
const compass = ref(null)
/** Sitting in a clearing: its id, or null while you're on your feet. */
const seated = ref(null)
/** The clearing's own game, offered once you've sat down. */
const clearingGame = shallowRef(null)
const failed = ref('')
const here = ref(null) // the clearing you're standing in
const atSummit = ref(false)
const banner = ref(null)
const flash = ref(null)
const veil = ref(0) // the mist, as you fall from the Far Bluff
const caption = ref('')
const mapOpen = ref(false)
const toolsOpen = ref(false)
const pixelHeight = ref(220)
const dither = ref(true)
const visibility = ref(1)
const draft = ref('')
const company = shallowRef(null)
// out on the road: your lantern, and the set greetings
const tip = ref(null) // {id, text}: a word about your lantern
const greetOpen = ref(false)
const greetChoices = ref([]) // [{phrase, label, roomId}] worked out when the row opens
const roadHeard = ref([]) // [{id, name, color, text, at}]: greetings given and received
const someoneNear = ref(false) // a raised lantern close enough to greet
const lanternTick = ref(0) // (the demo's lantern isn't reactive: nudge whatever shows it)
let tipTimer = null
let tipSeq = 0
let roadSeq = 0
let lastNear = 0
// the small games
const cabinet = shallowRef(null) // {key, game, place, extra}
const journalOpen = ref(false)
const gamePrompt = ref(null) // {id, label, available, note, ...}
const skipHud = shallowRef({ active: false, state: {} })
const woodsGame = ref(null) // 'stars' | 'leafboats' | one of WOODS_PLAY, while one plays out in the woods
/** The games played out in the woods with their own camera and hud: on a bench, in a scarecrow, on the stones. */
const WOODS_PLAY = { stillness: STILLNESS, scarecrow: BE_THE_SCARECROW, steppingstones: STEPPING_STONES }
const WOODS_META = { stars: STARS, leafboats: LEAF_BOATS, ...WOODS_PLAY }
/** The arcade, carrying you to a woods game at a minor place: make sure today's woods have one. */
const SITE_FOR_PLAY = { stillness: 'bench', scarecrow: 'scarecrow', gate: 'arch' }
const woodsHud = shallowRef(null)
const woodsIntro = ref(null) // a woods game's title screen, before it starts: {game, title, help}
const overlayEl = ref(null)
const overlay = ref({ w: 4, h: 4, scale: 1 })
const traces = computed(() => createTraces({ live: !props.demo, seed: props.seed }))
const journalStorage = props.practice ? practiceStorage : globalThis.localStorage
const woodsInput = { pressed: false, taps: new Set(), pointer: null }
let woodsSpot = null
let tracesAt = -Infinity
let frameDt = 0
let warmth = 0 // tonight's jars of fireflies, warming the pool's light
let carried = false
const woodsLines = computed(() => {
  const h = woodsHud.value
  if (!h) return []
  if (WOODS_PLAY[woodsGame.value]) return h.lines
  if (woodsGame.value === 'stars') {
    const tally = `${h.joined} joined · ${h.score}`
    if (h.phase === 'figure') return [h.figure || 'Join the figure', tally, ...(h.shower ? [h.shower] : [])]
    return [h.message || 'Look up…', tally]
  }
  if (h.phase === 'pick') return [`Choose a leaf: ← oak (quick but twitchy) or maple (steady but slow) →`, `Now: ${h.leaf} · Space to drop it`]
  return [`${h.toGo} to go · ${h.time.toFixed(1)}s`, h.seeds ? `${h.seeds} seed${h.seeds === 1 ? '' : 's'} gathered` : 'puff ← → to steer']
})
const woodsMeter = computed(() => {
  const h = woodsHud.value
  if (!h) return null
  if (WOODS_PLAY[woodsGame.value]) return h.meter
  if (woodsGame.value === 'stars') return h.phase === 'figure' ? h.time / h.timeMax : null
  return h.phase === 'float' ? 1 - h.toGo / Math.max(1, h.total) : null
})
const day = computed(() => props.seed.slice(0, 10))
const bests = computed(() => createBests({ live: !props.demo, seed: props.seed }))
const audio = sound()
const volume = ref(audio.volume)
const muted = ref(audio.muted)
watch([volume, muted], ([v, m]) => audio.set({ volume: v, muted: m }))
let skipPressed = false
let skipPlace = null // the beach (or pool) you're skipping from
let promptAt = 0
let cabinetKey = 0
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
/** The last few things said, for those passing through. */
const lastSaid = computed(() => visibleLog.value.slice(-3))
/** Your lantern: {raised, relightIn}, looked at afresh each second (for the relighting count). */
const lanternState = computed(() => (now.value && lanternTick.value >= 0 && company.value?.lantern?.()) || { raised: true, relightIn: 0 })
const ROAD_SAID_MS = 6000
/** Greetings on the road, for a few seconds: [{id, name, color, text}] (text null for a wave). */
const roadSaid = computed(() => roadHeard.value.filter((g) => now.value - g.at < ROAD_SAID_MS).slice(-2))
/** Who else is in this clearing (looked at afresh each second, with the clock). */
const people = computed(() => (now.value && company.value?.people(here.value?.id)) || [])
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
  campfire: 'by the fire',
  stumpfire: 'by the smouldering stump',
  foxfire: 'by the glowing logs',
}
const gatherWord = computed(() => GATHER_WORDS[themeOf(here.value?.id).focal] || 'here')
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
let seatBlend = 0 // 0 on your feet … 1 settled in your seat
let seatView = null // the view you're settling into (or getting up from)
let seatShift = { x: 0, y: 0 } // how far the picture moves over, so the panel doesn't cover the fire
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
  world?.gateway?.dispose()
  world?.skipping?.dispose()
  world?.stars?.dispose()
  world?.leafboats?.dispose()
  Object.values(world?.play ?? {}).forEach((g) => g.dispose())
  world?.traceView?.dispose()
  woodsGame.value = null
  woodsIntro.value = null
  seated.value = null
  seatBlend = 0
  woodsHud.value = null
  world?.view.dispose()
  saveMemory()
  const woods = generateWoods(props.seed, props.clearings ? { rooms: props.clearings } : {})
  if (props.demo && props.play === 'steppingstones' && !woods.bridges.some((b) => b.kind === 'stones')) {
    // the arcade, carrying you to the stepping stones on a day the stream has none: lay some
    const b = woods.bridges[woods.bridges.length - 1]
    if (b) b.kind = 'stones'
  }
  const hill = chooseHill(woods)
  const shore = createShore(woods, { hill }) // the woods are an island
  woods.stream = runStreamToLake(woods.stream, shore)
  const decor = generateDecor(woods)
  const sites = placeSites(woods, { hill, shore, want: props.demo ? SITE_FOR_PLAY[props.play] : null })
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
    seats: new Map(), // clearing id -> the view from your seat there (worked out when you first sit)
  }
  mapView = createParchmentMap(mapCanvas.value, { woods, layout, hill, sites, seed: props.seed })
  recallMemory()
  const map = mapView
  setTimeout(() => map === mapView && map.prepare(), 1500) // ink the sheet before you first open it
  // how a greeting on the road is worded here: by the time of day, and today's clearing names
  world.speak = (phrase, roomId) => greetingWords(phrase, { hour: new Date(skyClock).getHours(), clearing: woods.clearings.find((c) => c.id === roomId)?.name })
  here.value = null
  camY = null
  clearLabels()
  company.value?.dispose?.()
  company.value = props.makeCompany(world)
  greetOpen.value = false
  roadHeard.value = []
  world.skipping = createSkipping({
    scene: view.scene,
    terrain,
    layout,
    woods,
    sound: audio,
    light: () => light,
    finish: finishSkip,
  })
  skipHud.value = { active: false, state: world.skipping.hud }
  world.stars = createStars({ catalogue: starData.stars, sound: audio, traces: traces.value, day: day.value, storage: journalStorage, finish: (r) => finishWoods('stars', 'knoll', r) })
  world.leafboats = createLeafBoats({ scene: view.scene, terrain, woods, sound: audio, traces: traces.value, day: day.value, finish: (r) => finishWoods('leafboats', woodsSpot?.place, r) })
  const finishAt = (id) => (r) => finishWoods(id, woodsSpot?.place, r)
  world.play = {
    stillness: createStillness({
      scene: view.scene,
      terrain,
      woods,
      sound: audio,
      day: day.value,
      heard: () => journalFor('stillness', day.value, journalStorage).best?.keepsake?.tales ?? [],
      finish: (r) => finishWoods('stillness', null, r), // (a tale heard goes in the journal, not tonight's bests)
    }),
    scarecrow: createScarecrow({ terrain, sound: audio, day: day.value, finish: finishAt('scarecrow') }),
    steppingstones: createSteppingStones({ terrain, woods, crossings: view.crossings, sound: audio, finish: finishAt('steppingstones') }),
  }
  world.gateway = createGateway({
    world,
    uniforms,
    res: post.material.uniforms.uLowRes.value,
    hooks: {
      banner: bannerFor,
      sound: audio,
      finish: (r) => finishWoods('gate', null, r),
      kindsEver: () => journalFor('gate', day.value, journalStorage).best?.keepsake?.kinds ?? [],
      found: () => markFound('gate', journalStorage),
    },
  })
  world.gateway?.resize(lowRes.width, lowRes.height)
  world.cairns = cairnSpots({ shore, stream: woods.stream, summit: layout.summit })
  world.traceView = createTraceView({ scene: view.scene, traces: traces.value, terrain, shore, stream: woods.stream, cairns: world.cairns })
  tracesAt = -Infinity
  // the northern lights show over Northlight Heath on some nights: the day's seed decides which
  world.auroraTonight = makeRng(`${props.seed}/aurora`).next() < 0.45 || Boolean(props.visit)
  if (props.visit && props.demo && !carried) {
    carried = true
    nextTick(() => setMoment('midnight'))
  }
  if (props.play && props.demo && !carried) {
    carried = true
    nextTick(() => carryTo(props.play))
    return
  }
  if (props.landing != null && !props.spawn) {
    bannerFor('The Twilight Woods', 'you have come ashore on the island', 5600)
    const narrow = window.matchMedia('(max-width: 720px)').matches
    setTimeout(() => showTip(`Your lantern is raised: others on the road can see you. ${narrow ? 'Tap Lantern' : 'Press L'} to lower it.`, 9000), 6000)
  }
}

watch(
  () => props.seed,
  (next) => {
    seedInput.value = next
    if (renderer) build()
  },
)

// What you've explored today stays on this device (never the server), for today's woods only, and
// for each account apart. Trips from the arcade (?play) and visits (?visit) are carried straight to
// a place, so they neither remember nor add to it.
const memoryKey = () => (props.remember && !props.play && !props.visit ? `shadedwoods.map.${props.remember}` : null)
let memorySavedAt = 0

function saveMemory() {
  const key = memoryKey()
  if (!world || !mapView || !key) return
  try {
    const memory = {
      seed: world.woods.seed,
      ...mapView.snapshot(),
      discovered: [...world.discovered],
      found: [...world.found],
      sitesFound: [...world.sitesFound],
    }
    localStorage.setItem(key, JSON.stringify(memory))
  } catch {
    // storage full or unavailable: the map just won't outlast the page
  }
}

function recallMemory() {
  try {
    localStorage.removeItem('shadedwoods.map') // (the old memory, shared by every account: let it go)
    const key = memoryKey()
    if (!key) return
    const memory = JSON.parse(localStorage.getItem(key) || 'null')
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
  world?.gateway?.resize(lw, lh)
  overlay.value = { w: lw, h: lh, scale }
  post.material.uniforms.uLowRes.value.set(lw, lh)
  camera.aspect = lw / lh
  // On tall (portrait) screens, widen the view so you can still see around you (~62° across).
  const minHorizontal = (62 * Math.PI) / 180
  const neededVertical = (2 * Math.atan(Math.tan(minHorizontal / 2) / camera.aspect) * 180) / Math.PI
  camera.fov = Math.min(100, Math.max(68, neededVertical))
  camera.updateProjectionMatrix()
  if (mapOpen.value) mapView?.resize()
  measurePanel()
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
  const shown = []
  const me = seated.value ? crowd.me(here.value?.id) : null
  ;(me ? [...crowd.spirits, me] : crowd.spirits).forEach((s) => {
    live.add(s.key)
    const el = labelFor(s)
    const at = crowd.placeOf(s, gather)
    const dist = at ? Math.hypot(at.x - st.x, at.z - st.z) : Infinity
    if (!at || s.fade < 0.6 || dist > 24 || mapOpen.value) {
      el.style.display = 'none'
      return
    }
    project.set(at.x, terrain.height(at.x, at.z) + at.y + 0.6, at.z).project(camera)
    if (project.z > 1 || Math.abs(project.x) > 1.1 || Math.abs(project.y) > 1.1) {
      el.style.display = 'none'
      return
    }
    el.style.display = 'block'
    shown.push({ el, x: ((project.x + 1) / 2) * window.innerWidth, y: ((1 - project.y) / 2) * window.innerHeight })
    el.style.opacity = String(Math.min(1, (24 - dist) / 8))
    el.children[0].textContent = s.said?.text ?? ''
    el.children[1].textContent = s === me && s.name !== 'You' ? `${s.name} (you)` : s.name
    el.children[1].style.color = s.color
  })
  // names and words make room for each other: the lowest stay put, the rest move up clear of them
  for (const l of shown) Object.assign(l, { w: l.el.offsetWidth, h: l.el.offsetHeight })
  makeRoom(shown)
  for (const l of shown) l.el.style.transform = `translate(-50%, -100%) translate(${l.x}px, ${l.y}px)`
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
  const FLICKERING = { whitefire: 1.2, bluefire: 1.2, campfire: 1.2, stumpfire: 2.3, foxfire: 2.4 } // focal -> width
  for (const h of layout.hearths) {
    const w = FLICKERING[h.focal]
    if (w) dyn.add(`${h.focal}_${frame}`, h.x, H(h.x, h.z), h.z, w)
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
    dyn.add('spirit', at.x, H(at.x, at.z) + at.y - 0.35, at.z, 0.75 * (1 + 0.35 * (s.glow || 0)), { tint: hexTint(s.color), opacity: s.fade })
  }
  // and you, once you've sat down, where the others see you
  const me = seatBlend > 0 ? crowd.me(here.value?.id) : null
  const myPlace = me && crowd.placeOf(me, gather)
  if (myPlace) dyn.add('spirit', myPlace.x, H(myPlace.x, myPlace.z) + myPlace.y - 0.35, myPlace.z, 0.75, { tint: hexTint(me.color), opacity: seatBlend })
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
  world.skipping?.draw(dyn)
  if (woodsGame.value === 'leafboats') {
    world.leafboats.update(frameDt, { left: woodsInput.taps.has('left'), right: woodsInput.taps.has('right'), pressed: woodsInput.pressed }, dyn)
  }
  const playing = world.play?.[woodsGame.value]
  if (playing) playing.update(frameDt, { taps: woodsInput.taps, pressed: woodsInput.pressed, held: woodsHeld() }, dyn)
  for (const g of Object.values(world.play ?? {})) g.ambient?.(frameDt, dyn, { x: cam.x, z: cam.z, yaw: cam.yaw })
  world.traceView.update(dyn, { x: cam.x, z: cam.z }, time, light.day) // cairns left standing, lanterns on the lake
  world.gateway?.drawWoods(dyn, time)
  dyn.commit()
}

const tintCache = new Map()
/** Whoever you're walking as: in the woods, or over on the Far Bluff. */
const walkerNow = () => (world?.gateway?.active ? world.gateway.walk : world?.ctrl)

function hexTint(hex) {
  if (!tintCache.has(hex)) tintCache.set(hex, rgb01(hex))
  return tintCache.get(hex)
}

const ROAD_LANTERN = [1.25, 0.95, 0.6] // a lantern carried on the road: warm, like the Left Lantern

function updateLights(dt) {
  const { layout, ctrl, terrain } = world
  const L = uniforms.uLights.value
  const C = uniforms.uLightColors.value
  const R = uniforms.uReflectLights.value
  const st = ctrl.state
  const night = 1 - light.day * 0.8
  const lowered = !lanternState.value.raised
  L[0].set(st.x, terrain.height(st.x, st.z) + 1.3, st.z, lowered ? 4.5 : 8)
  const own = lowered ? 0.55 : 1 // lowered, it's barely an ember
  C[0].setRGB(0.18 * night * own, 0.22 * night * own, 0.3 * night * own) // your own faint spirit-light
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
    const c = h.clearing === 'clearing_1' && warmth > 0 ? mix(theme.light.color, [1.5, 1.1, 0.55], warmth * 0.6) : theme.light.color
    C[i + 1].setRGB(c[0] * k, c[1] * k, c[2] * k)
    if (h.focal.startsWith('lantern') || h.focal.endsWith('fire')) lanterns.push({ h, y, d: Math.hypot(h.x - st.x, h.z - st.z) })
  })
  // the minor places that glow (a left lantern, a shrine's candle) and the lanterns of others out on
  // the road, nearest first, in the lights left over
  const free = MAX_LIGHTS - 1 - layout.hearths.length
  const lit = layout.sites
    .filter((site) => site.light)
    .map((site) => {
      const flicker = 0.9 + 0.1 * Math.sin(time * 8.3 + site.x) * Math.sin(time * 4.9 + site.z)
      return { x: site.x, y: 1, z: site.z, radius: site.light.radius, color: site.light.color, k: flicker * (1 - light.day * 0.7) }
    })
  for (const s of company.value.spirits) {
    if (!s.road || s.fade <= 0) continue
    const at = company.value.placeOf(s, world.gather)
    if (!at) continue
    const glow = s.glow || 0
    lit.push({ x: at.x, y: at.y, z: at.z, radius: 6 + glow * 5, color: ROAD_LANTERN, k: s.fade * (1 + glow * 0.8) * (1 - light.day * 0.7) })
  }
  for (const l of lit) l.d = Math.hypot(l.x - st.x, l.z - st.z)
  lit.sort((a, b) => a.d - b.d)
  for (let i = 0; i < free; i += 1) {
    const slot = 1 + layout.hearths.length + i
    const l = lit[i]
    if (!l || l.d > 90) {
      L[slot].set(0, -999, 0, 0.001)
      C[slot].setRGB(0, 0, 0)
      continue
    }
    L[slot].set(l.x, terrain.height(l.x, l.z) + l.y, l.z, l.radius)
    C[slot].setRGB(l.color[0] * l.k, l.color[1] * l.k, l.color[2] * l.k)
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

const ahead = new THREE.Vector3()
const standingAt = new THREE.Vector3()
const standingTurn = new THREE.Quaternion()
const seatTurn = new THREE.Quaternion()
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

/** Ease the camera from where you stand into your seat by the fire, and back when you get up. */
function settle(dt) {
  const was = seatBlend
  const step = calm.matches ? 1 : dt / 1.2
  seatBlend = Math.max(0, Math.min(1, seatBlend + (seated.value ? step : -step)))
  if (!seatBlend || !seatView) {
    if (was) camera.clearViewOffset()
    return
  }
  const k = smoothstep(0, 1, seatBlend)
  standingAt.copy(camera.position)
  standingTurn.copy(camera.quaternion)
  camera.position.set(...seatView.from)
  camera.lookAt(...seatView.at)
  seatTurn.copy(camera.quaternion)
  camera.position.lerpVectors(standingAt, camera.position, k)
  camera.quaternion.slerpQuaternions(standingTurn, seatTurn, k)
  const { w, h, scale } = overlay.value
  camera.setViewOffset(w, h, (seatShift.x / scale) * k, (seatShift.y / scale) * k, w, h)
}

function frame(t) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0)
  last = t
  time += dt
  const { ctrl, terrain } = world

  const typing = isTyping()
  const k = (code) => !typing && keys.has(code)
  const input = {
    forward: (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) + touch.forward,
    turn: (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + touch.turn,
    strafe: (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0),
    run: k('ShiftLeft') || k('ShiftRight'),
  }
  const playing = cabinet.value || skipHud.value.active || journalOpen.value || woodsGame.value || woodsIntro.value
  if (skipHud.value.active && (input.forward || input.turn || input.strafe)) stopSkipping() // walking away stops it
  const gw = world.gateway
  const walker = gw?.active ? gw.walk : ctrl
  const before = { x: walker.state.x, z: walker.state.z }
  walker.update(dt, mapOpen.value || playing || seated.value || gw?.view ? {} : input)
  gw?.afterMove(dt, ctrl.state, before, { when: skyClock, place: place() })
  if (gw?.takeJump()) camY = null // crossed over: no easing from where you were
  const beyond = !!gw?.active
  const st = beyond ? gw.walk.state : ctrl.state
  if (woodsGame.value === 'stars') {
    // look up toward the figure
    const look = world.stars.look
    if (look) {
      const yaw = Math.atan2(look[2], look[0])
      const pitch = Math.max(-0.6, Math.min(1.35, Math.asin(look[1])))
      const k = Math.min(1, dt * 2.5)
      st.yaw += (((yaw - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k
      st.pitch += (pitch - st.pitch) * k
    }
  }
  if (skipHud.value.active) {
    world.skipping.update(dt, { pressed: skipPressed })
    skipPressed = false
  }
  if (t - promptAt > 150 && !playing && !beyond) {
    promptAt = t
    gamePrompt.value = seated.value ? null : findGame()
    clearingGame.value = seated.value ? clearingGameAt(seated.value, light.day) : null
  }
  const lookKeys = (k('KeyR') || k('PageUp') ? 1 : 0) - (k('KeyF') || k('PageDown') ? 1 : 0)
  if (lookKeys && !seated.value) walker.lookBy(lookKeys * 1.2 * dt)

  const eye = (beyond ? gw.groundAt(st.x, st.z) : terrain.height(st.x, st.z)) + EYE_HEIGHT + Math.sin(st.bob) * 0.07
  camY = camY === null ? eye : camY + (eye - camY) * Math.min(1, dt * 12)
  camera.position.set(st.x, camY, st.z)
  camera.rotation.set(st.pitch, -st.yaw - Math.PI / 2, 0)
  const leafView = woodsGame.value === 'leafboats' ? world.leafboats.view : null
  if (leafView) {
    // follow the leaf downstream, from just above
    camera.position.set(...leafView.from)
    camera.lookAt(...leafView.at)
  }
  const playView = world.play?.[woodsGame.value]?.view
  if (playView) {
    // on the bench, inside the scarecrow, on the stones
    camera.position.set(...playView.from)
    camera.lookAt(...playView.at)
  }
  if (gw?.view) {
    // over the edge of the Far Bluff, falling
    camera.position.set(...gw.view.from)
    camera.lookAt(...gw.view.at)
  }

  if (!leafView && !playView) settle(dt)
  camera.getWorldDirection(ahead)
  compass.value?.point(bearingOf(ahead.x, ahead.z))

  advanceSky(dt)
  const fog = applyAtmosphere()
  world.view.sky.update(sky, light, beyond ? gw.woodsEye(camera) : camera.position, time, fog)
  world.view.sky.setAurora(auroraNow(st))

  company.value.update(dt, here.value, { x: st.x, z: st.z })
  if (t - lastNear > 250) {
    lastNear = t
    someoneNear.value = !here.value && !!company.value.nearby?.({ x: st.x, z: st.z }) && lanternState.value.raised
  }
  frameDt = dt
  updateDynamic()
  lookForTraces()
  updateLights(dt)
  uniforms.uCam.value.copy(camera.position)
  uniforms.uTime.value = time

  if (gw) gw.render(renderer, camera, lowRes, { when: skyClock, place: place(), sky, light, fog, time, dt })
  else {
    renderer.setRenderTarget(lowRes)
    renderer.render(world.view.scene, camera)
  }
  renderer.setRenderTarget(null)
  renderer.render(post.scene, post.camera)
  veil.value = Math.max(gw?.veil ?? 0, world.play?.[woodsGame.value]?.veil ?? 0) // (crossing to the bluff; or something walking through the scarecrow)
  if (woodsGame.value === 'stars') playStars(dt)
  if (woodsHud.value?.end && (woodsInput.pressed || woodsInput.pointer?.tapped)) replayWoods()
  woodsInput.pressed = false
  woodsInput.taps.clear()
  if (woodsInput.pointer) woodsInput.pointer.tapped = false

  if (beyond || world.play?.[woodsGame.value]?.view) {
    // over there, the woods' names and places are far away; and looking out through the scarecrow's eyes (or from the bench, or the stones), they'd only be in the way
    for (const el of labelNodes.values()) el.style.display = 'none'
    caption.value = ''
  } else {
    checkPlaces()
    placeLabels()
  }

  if (!beyond && (!world.lastReveal || Math.hypot(st.x - world.lastReveal.x, st.z - world.lastReveal.z) > 1.5)) {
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

// ---------------------------------------------------------------- the small games

/** Is there a game to play here? (Where each game is found: games/places.js.) */
function findGame() {
  const st = world.ctrl.state
  return findGameAt({
    at: { x: st.x, z: st.z, yaw: st.yaw },
    atSummit: atSummit.value,
    summit: world.layout.summit,
    day: light.day,
    sites: world.layout.sites,
    cairns: world.cairns,
    myBoat: boatsOnShore().find((b) => b.mine) ?? null,
    skipping: world.skipping,
    leafboats: world.leafboats,
    stepping: world.play.steppingstones,
  })
}

/** Off a woods game's title screen and into it. */
function beginWoods() {
  const intro = woodsIntro.value
  if (!intro) return
  woodsIntro.value = null
  keys.clear()
  const game = intro.game
  if (game.id === 'skipping') {
    skipPlace = game.spot.place
    world.skipping.start(game.spot)
    skipHud.value = { active: true, state: world.skipping.hud }
    return
  }
  woodsSpot = game
  startWoods(game.id)
}

/** Directions held down, for the woods games that turn (the scarecrow) or watch for it (the bench). */
function woodsHeld() {
  const k = (c) => keys.has(c)
  return { left: k('KeyA') || k('ArrowLeft'), right: k('KeyD') || k('ArrowRight'), up: k('KeyW') || k('ArrowUp'), down: k('KeyS') || k('ArrowDown') }
}

/** Keep the gathering clear of the panel: beside it on a wide screen, above it on a narrow one. */
function measurePanel() {
  const el = panel.value?.$el
  if (!el) return
  seatShift = window.innerWidth <= 720 ? { x: 0, y: el.offsetHeight / 2 } : { x: (el.offsetWidth + 16) / 2, y: 0 }
}

/** Sit down with whoever's in this clearing. talk: start typing straight away. */
function sit({ talk = false } = {}) {
  const c = here.value
  if (!c || seated.value || !chatState.value.open) return
  audio.wake()
  keys.clear()
  Object.assign(touch, { id: null, forward: 0, turn: 0 })
  drag = null
  if (!world.seats.has(c.id)) {
    const tallOf = (b) => (b.w * (atlas.cells[b.sprite]?.h ?? 1)) / (atlas.cells[b.sprite]?.w ?? 1)
    world.seats.set(c.id, seatedView({ hearth: world.gather.get(c.id), clearing: c, boards: world.layout.boards, height: world.terrain.height, tallOf }))
  }
  seatView = world.seats.get(c.id)
  seated.value = c.id
  gamePrompt.value = null
  clearingGame.value = clearingGameAt(c.id, light.day)
  nextTick(() => {
    measurePanel()
    if (talk) panel.value?.focus()
  })
}

/** Back on your feet, where you sat down. */
function stand() {
  panel.value?.blur()
  seated.value = null
  promptAt = 0
}
// carried off, or the woods have regrown: you're not sitting there any more
watch(here, (c) => seated.value && c?.id !== seated.value && stand())

function openGame(game) {
  if (!game?.available || cabinet.value || skipHud.value.active || woodsGame.value || woodsIntro.value) return
  audio.wake()
  keys.clear()
  markFound(game.id, journalStorage) // found: it has a page in your journal now
  if (game.id === 'skipping' || game.id === 'stars' || game.id === 'leafboats' || WOODS_PLAY[game.id]) {
    // the games played out in the woods: their title screen first, over the woods
    const meta = gameById(game.id)?.game ?? WOODS_META[game.id]
    woodsIntro.value = { game, title: meta.title, help: meta.help ?? '' }
    return
  }
  const entry = gameById(game.id)
  if (!entry) return
  const extra = {
    dayLight: light.day, // the games that change after dark keep the woods' hours
    ...(game.id === 'runebreak'
      ? { net: company.value.runebreakNet() }
      : game.id === 'toadstool'
        ? { net: company.value.toadstoolNet() }
        : game.id === 'foxfire'
        ? { net: company.value.foxfireNet() }
        : game.id === 'darkness'
        ? { shades: 1 + company.value.occupancy(here.value?.id) }
        : game.id === 'rowing'
          ? { landing: props.landing }
          : game.id === 'northlight'
            ? { aurora: world.auroraTonight }
            : {}),
  }
  cabinetKey += 1
  cabinet.value = { key: cabinetKey, game: entry.game, place: game.place, extra }
}

function closeGame() {
  const id = cabinet.value?.game.id
  cabinet.value = null
  keys.clear()
  if (id === 'cairn' || id === 'rowing') world.traceView.refresh() // see what you left
}

// the games played out in the woods: the stars over the knoll, a leaf on the stream

function startWoods(id) {
  woodsInput.pointer = null
  if (id === 'stars') {
    world.stars.start({
      dirOf: (i) => {
        const star = starData.stars[i]
        return toWorld(sky.eqjToWorld, raDecToVector(star[0], star[1]))
      },
      date: new Date(skyClock),
    })
    woodsHud.value = world.stars.hud
  } else if (id === 'leafboats') {
    world.leafboats.start(woodsSpot.spot)
    woodsHud.value = world.leafboats.hud
  } else {
    world.play[id].start({ ...woodsSpot, ...(woodsSpot.spot || {}), yaw: world.ctrl.state.yaw })
    woodsHud.value = world.play[id].hud
  }
  woodsGame.value = id
}

function replayWoods() {
  const id = woodsGame.value
  if (!id) return
  if (id === 'stars') world.stars.stop()
  else if (id === 'leafboats') world.leafboats.stop()
  else world.play[id]?.stop()
  if (id === 'stars') tracesAt = -Infinity // your lines join tonight's sky
  startWoods(id)
}

function stopWoodsGame() {
  if (woodsGame.value === 'stars') {
    world.stars.stop()
    world.ctrl.state.pitch = 0
    tracesAt = -Infinity
  }
  if (woodsGame.value === 'leafboats') world.leafboats.stop()
  const landed = world.play?.[woodsGame.value]?.landed // (swept down the stream: you walk on from where you washed up)
  world.play?.[woodsGame.value]?.stop()
  if (landed) Object.assign(world.ctrl.state, { x: landed.x, z: landed.z, yaw: landed.yaw, pitch: 0 })
  woodsGame.value = null
  woodsHud.value = null
  keys.clear()
}

const projected = new THREE.Vector3()
/** A direction in the sky to a pixel on the stars' overlay. */
function projectToOverlay(dir) {
  projected.set(dir[0], dir[1], dir[2]).multiplyScalar(400).add(camera.position).project(camera)
  const { w, h } = overlay.value
  return {
    x: ((projected.x + 1) / 2) * w,
    y: ((1 - projected.y) / 2) * h,
    visible: projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2,
  }
}

function playStars(dt) {
  const size = [overlay.value.w, overlay.value.h]
  world.stars.update(dt, woodsInput, projectToOverlay, size)
  const g = overlayEl.value?.getContext('2d')
  if (g) world.stars.draw(g, projectToOverlay, size)
}

function onOverlayPointer(e, down) {
  const rect = overlayEl.value.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / rect.width) * overlay.value.w
  const y = ((e.clientY - rect.top) / rect.height) * overlay.value.h
  const was = woodsInput.pointer?.down ?? false
  woodsInput.pointer = { x, y, down: down === null ? was : down, tapped: down === true || woodsInput.pointer?.tapped }
  if (down) {
    audio.wake()
    overlayEl.value.setPointerCapture?.(e.pointerId)
  }
}

/** A round in the woods is over: into the journal, and tonight's best here. */
async function finishWoods(game, place, { score, keepsake }) {
  const result = recordRound(game, { day: day.value, score, keepsake }, journalStorage)
  const tonight = place ? await bests.value.submit(game, place, score) : null
  return { newBest: result.newBest && result.plays > 1, newToday: result.newToday, tonight }
}

/** Now and then, see what tonight's play has left: lines in the sky, the pool's warmth. */
function lookForTraces() {
  if (time - tracesAt < 120) return
  tracesAt = time
  const t = traces.value
  const view = world.view
  t.list('stars', 'knoll').then((list) => {
    const counts = new Map()
    for (const { data } of list) {
      const lines = data?.line ? [[...data.line, data.count ?? 1]] : (data?.lines ?? []).map((l) => [...l, 1])
      for (const [a, b, n] of lines) {
        const k = a < b ? `${a}-${b}` : `${b}-${a}`
        counts.set(k, (counts.get(k) ?? 0) + n)
      }
    }
    if (world?.view === view) view.sky.setLines([...counts].map(([k, count]) => ({ a: +k.split('-')[0], b: +k.split('-')[1], count })))
  })
  t.tally('fireflyjar', 'clearing_1').then((n) => (warmth = Math.max(0, Math.min(1, (n ?? 0) / 300))))
}

/** How bright the northern lights are from where you stand: only on an aurora night, after dark, near
 * a clearing that has them (Northlight Heath). */
function auroraNow(st) {
  if (!world.auroraTonight) return 0
  const dark = 1 - smoothstep(0.08, 0.35, light.day)
  if (dark <= 0) return 0
  let near = 0
  for (const c of world.woods.clearings) {
    if (!themeOf(c.id).aurora) continue
    near = Math.max(near, 1 - smoothstep(c.r, c.r + 35, Math.hypot(st.x - c.x, st.z - c.z)))
  }
  return dark * near
}

/** The arcade sent you: go to the game's spot (and to night, if it needs the dark). */
function carryTo(id) {
  const { ctrl, layout, woods } = world
  const st = ctrl.state
  const put = (x, z, yaw) => Object.assign(st, { x, z, yaw, pitch: 0 })
  if (id === 'stars') {
    put(layout.summit.x + 0.6, layout.summit.z + 0.6, 0)
    setMoment('midnight')
    bannerFor(SUMMIT_NAME, 'carried here from the arcade, at midnight', 4000)
  } else if (id === 'leafboats') {
    const b = woods.bridges.find((br) => br.kind === 'bridge')
    if (b) put(b.x, b.z, b.angle)
    bannerFor('A footbridge', 'carried here from the arcade', 4000)
  } else if (id === 'skipping') {
    for (let k = 0; k < 64; k += 1) {
      const land = landingAt(layout.shore, woods.stream, (k / 64) * Math.PI * 2 - Math.PI)
      if (layout.shore.at(land.stand.x, land.stand.z).kind !== 'sand') continue
      put(land.stand.x, land.stand.z, land.stand.yaw + Math.PI) // facing the water
      break
    }
    bannerFor('A sandy beach', 'carried here from the arcade', 4000)
  } else if (id === 'gate' && world.gateway) {
    const g = world.gateway.gate
    put(g.x - Math.cos(g.yaw) * 6, g.z - Math.sin(g.yaw) * 6, g.yaw)
    setMoment('dusk')
    bannerFor('The Gate to Nowhere', 'carried here from the arcade, at dusk', 4000)
  } else if (SITE_FOR_PLAY[id]) {
    const site = layout.sites.find((s) => s.kind === SITE_FOR_PLAY[id])
    if (site) {
      put(site.x - 2, site.z - 2, Math.atan2(2, 2))
      setMoment('dusk')
      bannerFor(site.name, 'carried here from the arcade, at dusk', 4000)
    }
  } else if (id === 'steppingstones') {
    const b = woods.bridges.find((br) => br.kind === 'stones')
    if (b) {
      const back = b.span / 2 + 1.6
      put(b.x - Math.cos(b.angle) * back, b.z - Math.sin(b.angle) * back, b.angle)
      bannerFor('The stepping stones', 'carried here from the arcade', 4000)
    }
  }
}

function stopSkipping() {
  world.skipping.stop()
  skipHud.value = { active: false, state: world.skipping.hud }
}

/** A thrown stone has settled: into the journal, and tonight's best on this beach. */
async function finishSkip({ score, keepsake }) {
  const place = skipPlace
  const result = recordRound('skipping', { day: day.value, score, keepsake }, journalStorage)
  const tonight = place ? await bests.value.submit('skipping', place, score) : null
  return { newBest: result.newBest && result.plays > 1, newToday: result.newToday, tonight, best: journalFor('skipping', day.value, journalStorage).best?.score }
}

// ---------------------------------------------------------------- chat

function say() {
  const text = draft.value.trim()
  if (!text || !here.value || !chatState.value.open) return
  if (company.value.myName !== undefined) company.value.myName = props.myName
  if (company.value.say(text)) draft.value = ''
}

// ---------------------------------------------------------------- the road: your lantern, and greetings

const LANTERN_TIPS = {
  raised: 'Your lantern is raised: others on the road can see you, and you them.',
  lowered: 'Your lantern is lowered: no one on the road can see you, nor you them.',
  relighting: 'Your lantern takes a moment to relight.',
}

function showTip(text, ms = 4500) {
  if (tipTimer) clearTimeout(tipTimer)
  tipSeq += 1
  const id = tipSeq
  tip.value = { id, text }
  tipTimer = setTimeout(() => tip.value?.id === id && (tip.value = null), ms)
}

function toggleLantern() {
  const crowd = company.value
  if (!crowd?.lantern) return
  const { raised, relightIn } = crowd.lantern()
  if (!raised && relightIn > 0) {
    showTip(`${LANTERN_TIPS.relighting} (${Math.ceil(relightIn)} s)`, 2500)
    return
  }
  if (crowd.setLantern(!raised)) showTip(raised ? LANTERN_TIPS.lowered : LANTERN_TIPS.raised)
  if (raised) greetOpen.value = false
  lanternTick.value += 1
}

/** The greetings row, worded for now and here: the invitation names the nearest clearing you know. */
function openGreetings() {
  const st = world.ctrl.state
  const invite = nearestKnown(world.woods.clearings, world.discovered, { x: st.x, z: st.z })
  const context = { hour: new Date(skyClock).getHours(), clearing: invite?.name }
  greetChoices.value = GREETINGS.map((_, phrase) => ({ phrase, label: greetingLabel(phrase, context), roomId: phrase === INVITE ? invite?.id : undefined }))
  greetOpen.value = true
}

function hearOnTheRoad(name, color, text) {
  roadSeq += 1
  roadHeard.value = [...roadHeard.value.filter((g) => Date.now() - g.at < ROAD_SAID_MS), { id: roadSeq, name, color, text, at: Date.now() }]
}

function pickGreeting(choice) {
  greetOpen.value = false
  if (!lanternState.value.raised) {
    showTip('Raise your lantern to greet anyone.', 2500)
    return
  }
  if (!company.value.greet(choice.phrase, choice.roomId)) return // (a breath between greetings)
  const words = choice.phrase === 0 ? null : choice.label
  hearOnTheRoad(props.myName ? `${props.myName} (you)` : 'You', '#ecfff3', words)
}

// someone near you on the road greeted you
watch(
  () => company.value?.onGreeting?.value,
  (g) => {
    if (!g) return
    const s = company.value.spirits.find((x) => x.shadeId ? x.shadeId === g.shadeId : x.name === g.name)
    hearOnTheRoad(g.name, s?.color ?? '#ecfff3', g.words)
  },
)
watch(here, (h) => h && (greetOpen.value = false))

// ---------------------------------------------------------------- input

function toggleMap() {
  mapOpen.value = !mapOpen.value
  if (mapOpen.value) nextTick(() => mapView?.resize())
}

/** Typing something (in the panel, or the tools), so the keys aren't for walking. */
const isTyping = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) && !['checkbox', 'range'].includes(document.activeElement.type)
const WALKING = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function onKeyDown(e) {
  if (e.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (cabinet.value || journalOpen.value) return // they have their own keys
  if (woodsIntro.value) {
    // a woods game's title screen: Space or Enter begins, Esc turns away
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault()
      if (!e.repeat) beginWoods()
    } else if (e.code === 'Escape') woodsIntro.value = null
    else if (e.code.startsWith('Arrow')) e.preventDefault()
    return
  }
  if (woodsGame.value) {
    if (e.code === 'Escape') {
      stopWoodsGame()
      return
    }
    const dir = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }[e.code]
    if (dir || e.code === 'Space') e.preventDefault()
    if (dir) keys.add(e.code) // (held, for turning; you can't walk while playing)
    if (e.repeat) return
    if (dir) woodsInput.taps.add(dir)
    if (e.code === 'Space') {
      woodsInput.taps.add('button')
      woodsInput.pressed = true
    }
    return
  }
  if (skipHud.value.active) {
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) skipPressed = true
      return
    }
    if (e.code === 'Escape') {
      stopSkipping()
      return
    }
  }
  if (seated.value && !mapOpen.value) {
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return // the button's own
    if (e.code === 'Escape') {
      stand()
      return
    }
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat && clearingGame.value?.available && chatState.value.open) openGame(clearingGame.value)
      return
    }
    if (e.code === 'Enter') {
      e.preventDefault()
      panel.value?.focus()
      return
    }
    if (WALKING.has(e.code)) stand() // up, and off you go
  }
  if (e.code === 'KeyL' && !mapOpen.value) {
    if (!e.repeat) toggleLantern()
    return
  }
  if (greetOpen.value && !mapOpen.value) {
    // the greetings row: a number picks one (and you keep walking); Enter or Esc puts it away
    const n = /^(Digit|Numpad)([1-9])$/.exec(e.code)?.[2]
    if (n) {
      const choice = greetChoices.value[Number(n) - 1]
      if (choice && !e.repeat) pickGreeting(choice)
      return
    }
    if (e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault()
      greetOpen.value = false
      return
    }
  }
  if (e.code === 'Space' && !mapOpen.value && (gamePrompt.value?.available || here.value)) {
    e.preventDefault()
    if (e.repeat) return
    if (gamePrompt.value?.available) openGame(gamePrompt.value)
    else sit()
    return
  }
  if (e.code === 'KeyJ' && !mapOpen.value) {
    journalOpen.value = true
    keys.clear()
    return
  }
  if (e.code === 'Tab' || e.code === 'KeyM') {
    e.preventDefault()
    toggleMap()
    return
  }
  if (e.code === 'Escape' && mapOpen.value) {
    toggleMap()
    return
  }
  if (e.code === 'Enter' && here.value && !mapOpen.value) {
    e.preventDefault()
    sit({ talk: true })
    return
  }
  if (e.code === 'Enter' && !here.value && !mapOpen.value) {
    e.preventDefault()
    if (!e.repeat) openGreetings()
    return
  }
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code.startsWith('Page')) e.preventDefault()
  keys.add(e.code)
}

function onKeyUp(e) {
  keys.delete(e.code)
}

function onPointerDown(e) {
  if (seated.value) {
    panel.value?.blur() // (the view holds still while you're sitting)
    return
  }
  if (WOODS_PLAY[woodsGame.value]) {
    woodsInput.taps.add('button') // a tap: notice it, or hop
    woodsInput.pressed = true
    return
  }
  if (woodsGame.value === 'leafboats') {
    // tap the left or right of the screen to puff (and, while choosing, to choose and drop)
    const side = e.clientX < window.innerWidth / 2 ? 'left' : 'right'
    woodsInput.taps.add(side)
    if (woodsHud.value?.phase === 'pick' || woodsHud.value?.end) woodsInput.pressed = true
    return
  }
  if (skipHud.value.active) {
    skipPressed = true // a tap sets the meter
    return
  }
  if (e.pointerType === 'touch') {
    touch.id = e.pointerId
    touch.x = e.clientX
    touch.y = e.clientY
    touch.look = e.clientX > window.innerWidth * 0.45 // right side looks, left side walks
  } else if (e.button === 0) {
    drag = { x: e.clientX, y: e.clientY }
  }
}

function onPointerMove(e) {
  if (e.pointerType === 'touch' && e.pointerId === touch.id) {
    const clamp = (v) => Math.max(-1, Math.min(1, v))
    if (touch.look) {
      walkerNow()?.turnBy((e.clientX - touch.x) * 0.006)
      walkerNow()?.lookBy(-(e.clientY - touch.y) * 0.006)
      touch.x = e.clientX
      touch.y = e.clientY
    } else {
      touch.forward = clamp(-(e.clientY - touch.y) / 70)
      touch.turn = clamp((e.clientX - touch.x) / 90)
    }
  } else if (drag && world) {
    walkerNow()?.turnBy((e.clientX - drag.x) * 0.0055)
    walkerNow()?.lookBy(-(e.clientY - drag.y) * 0.0045)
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
  clearTimeout(tipTimer)
  company.value?.dispose?.()
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  window.removeEventListener('blur', onBlur)
  world?.skipping?.dispose()
  world?.stars?.dispose()
  world?.leafboats?.dispose()
  Object.values(world?.play ?? {}).forEach((g) => g.dispose())
  world?.traceView?.dispose()
  world?.gateway?.dispose()
  audio.stopAll()
  world?.view.dispose()
  lowRes?.dispose()
  post?.material.dispose()
  renderer?.dispose()
})
</script>

<style scoped>
.tw__overlay {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 3;
  image-rendering: pixelated;
  touch-action: none;
  cursor: crosshair;
}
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
.tw__veil {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at center, #e4e8ec 0%, #c8ced6 60%, #aab2bc 100%);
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

.tw__compass {
  position: absolute;
  left: 1rem;
  bottom: 1rem;
}
.tw__foot {
  position: absolute;
  left: 50%;
  bottom: 1.1rem;
  transform: translateX(-50%);
  width: min(34rem, calc(100% - 13rem));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.55rem;
  pointer-events: none;
}
.tw__foot > button {
  pointer-events: auto;
}
.tw__strip {
  width: 100%;
  text-align: center;
  text-shadow: 0 1px 4px #000, 0 0 8px #000;
  font-size: 0.92rem;
}
.tw__strip p {
  margin: 0.12rem 0;
  overflow-wrap: anywhere;
}
.panel-enter-active,
.panel-leave-active {
  transition: opacity 0.5s ease;
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
}
.tw__quiet {
  margin: 0.2rem 0;
  font-style: italic;
  color: #8f95c4;
  font-size: 0.88rem;
}
.tw__who {
  margin-right: 0.45rem;
  font-weight: bold;
}
.tw__play {
  padding: 0.45rem 1rem;
  border: 1px solid #5a3d1f;
  border-radius: 999px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #dcc595 100%);
  color: #2b1a10;
  font-style: italic;
  font-size: 0.92rem;
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.5);
  cursor: pointer;
}
.tw__play kbd {
  color: #5a3d1f;
  border-color: rgba(90, 61, 31, 0.4);
  margin-right: 0.3rem;
}
.tw__play--off {
  background: rgba(8, 10, 28, 0.75);
  color: #a7acd0;
  border-color: rgba(150, 160, 230, 0.28);
  cursor: default;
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

.tw__tip {
  position: absolute;
  top: 4.2rem;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(90%, 30rem);
  margin: 0;
  padding: 0.4rem 1rem;
  border: 1px solid rgba(255, 194, 107, 0.35);
  border-radius: 999px;
  background: rgba(16, 12, 24, 0.82);
  color: #f6e2bf;
  font-size: 0.88rem;
  font-style: italic;
  text-align: center;
  pointer-events: none;
}
.tw__lantern[aria-pressed='false'] {
  color: #8f95c4;
}
.tw__greet {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.4rem;
  pointer-events: auto;
}
.tw__greet button {
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  font-style: italic;
}
.tw__greet kbd {
  margin-right: 0.25rem;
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
  .tw__hud-buttons {
    gap: 0.3rem;
  }
  .tw__hud-buttons :deep(button) {
    padding: 0.3rem 0.5rem;
  }
  .tw__hud h1 {
    font-size: 0.95rem;
  }
  .tw__compass {
    top: 3.4rem; /* under the buttons, clear of the title */
    right: 1rem;
    bottom: auto;
    left: auto;
    width: 3.6rem;
    height: 3.6rem;
  }
  .tw__foot {
    width: calc(100% - 1.5rem);
  }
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
