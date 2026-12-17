<template>
  <div class="cab" role="dialog" :aria-label="game.title" @pointerdown.self="close">
    <div class="cab__frame">
      <header class="cab__head">
        <h2>{{ game.title }}</h2>
        <button type="button" class="cab__close" aria-label="Leave the game" @click="close">✕</button>
      </header>
      <div class="cab__screen" :style="{ width: `${size[0] * scale}px`, height: `${size[1] * scale}px` }">
        <canvas
          ref="canvasEl"
          :width="size[0]"
          :height="size[1]"
          :style="{ width: `${size[0] * scale}px`, height: `${size[1] * scale}px` }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @pointerleave="onPointerLeave"
        />
        <GameIntro v-if="!started" :title="game.title" :help="game.help" @start="begin" />
        <div v-if="ended" class="cab__end">
          <p class="cab__end-line">{{ ended.message }}</p>
          <p class="cab__end-score">{{ show(ended.score) }}</p>
          <p v-if="ended.newBest" class="cab__end-best">Your best ever. It's in your journal.</p>
          <p v-else-if="ended.newToday" class="cab__end-best">Your best today.</p>
          <p v-if="ended.tonight != null" class="cab__end-tonight">Tonight's best here: {{ show(ended.tonight) }}</p>
          <p class="cab__note">{{ game.fieldNote }}</p>
          <p v-if="!game.continuous" class="cab__end-again">Space or tap to play again · Esc to leave</p>
        </div>
      </div>
      <p class="cab__status">
        <span v-if="status.message" class="cab__message">{{ status.message }}</span>
        <span>Score {{ show(status.score) }}</span>
        <span v-if="mine.today">· your best today {{ show(mine.today.score) }}</span>
        <span v-if="tonight != null">· tonight's best here {{ show(tonight) }}</span>
      </p>
      <p class="cab__help">{{ game.help }} · Esc to leave</p>
    </div>
  </div>
</template>

<script setup>
// The inset screen the woods' small games play in: a low-resolution pixel canvas in a parchment
// frame. Handles input, the score line, the journal and tonight's best; the game does the rest.
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import GameIntro from './GameIntro.vue'
import { journalFor, markFound, recordRound } from './journal.js'
import { sound } from './sound.js'

const props = defineProps({
  /**
   * The game: {id, title, size, help, fieldNote, sounds, controls?, continuous?, scoredByServer?,
   * showScore?(n), create(ctx)}. showScore turns a score into what to show (e.g. a fish's length). controls: 'one' (default: Space, ↑ or W is the button, ←/→ steer) or 'dirs'
   * (arrows/WASD are four directions; Space is the button).
   */
  game: { type: Object, required: true },
  /** Where it's played (for tonight's best here). */
  place: { type: String, required: true },
  /** The woods' day (for "your best today"). */
  day: { type: String, required: true },
  /** {get(game, place), submit(game, place, score)} */
  bests: { type: Object, required: true },
  /** Anything else the game needs (e.g. its connection, for games played together). */
  extra: { type: Object, default: () => ({}) },
  /** Tonight's tallies and traces ({tally, addTally, list, leave}), for games that leave some. */
  traces: { type: Object, default: null },
  /** Where the journal is kept (the arcade keeps a practice one). */
  storage: { type: Object, default: () => globalThis.localStorage },
})
const emit = defineEmits(['close'])

const canvasEl = ref(null)
const show = (n) => (n != null && props.game.showScore ? props.game.showScore(n) : n)
const size = props.game.size
const scale = ref(3)
const status = ref({ score: 0 })
const ended = ref(null)
const tonight = ref(null)
markFound(props.game.id, props.storage) // it has a page in your journal now
const mine = ref(journalFor(props.game.id, props.day, props.storage))
const instance = shallowRef(null)
/** The title screen first: the game waits (drawn, still, behind it) until you click or press Space. */
const started = ref(false)

const dirs = props.game.controls === 'dirs'
// held/pressed: the button; left/right/up/down: held directions; taps: what was pressed this frame;
// space/touching: the Space key held, a finger (or mouse button) held, for games that tell them apart
const input = { held: false, pressed: false, left: false, right: false, up: false, down: false, space: false, touching: false, taps: new Set(), keys: new Set(), pointer: null }
const DIR_OF = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
const keys = new Set()
let pointerDown = false
let raf = 0
let last = 0
let endedAt = 0
let statusAt = 0

function fit() {
  const maxW = Math.min(window.innerWidth - 40, 760)
  const maxH = window.innerHeight - 200
  scale.value = Math.max(1, Math.floor(Math.min(maxW / size[0], maxH / size[1])))
}

/** The game calls this when a round is over. */
async function finish({ score, keepsake = null, message = '' }) {
  const result = recordRound(props.game.id, { day: props.day, score, keepsake }, props.storage)
  mine.value = journalFor(props.game.id, props.day, props.storage)
  endedAt = performance.now()
  ended.value = { score, message, newBest: result.newBest && result.plays > 1, newToday: result.newToday, tonight: tonight.value }
  if (!props.game.scoredByServer) {
    const best = await props.bests.submit(props.game.id, props.place, score)
    if (best != null) tonight.value = best
  }
  if (ended.value) ended.value = { ...ended.value, tonight: tonight.value }
  if (props.game.continuous) setTimeout(() => (ended.value = null), 3800)
}

function restart() {
  ended.value = null
  instance.value?.restart()
}

/** Off the title screen and into the game: a fresh start, by the clock as it is now. */
function begin() {
  if (started.value) return
  started.value = true
  input.pressed = false
  input.taps.clear()
  input.keys.clear()
  keys.clear()
  sound().wake()
  instance.value?.restart()
}

function close() {
  emit('close')
}

function frame(t) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0)
  last = t
  const game = instance.value
  if (!game) return
  input.held = pointerDown || keys.has('Space') || (!dirs && (keys.has('ArrowUp') || keys.has('KeyW')))
  input.left = keys.has('ArrowLeft') || keys.has('KeyA')
  input.right = keys.has('ArrowRight') || keys.has('KeyD')
  input.up = keys.has('ArrowUp') || keys.has('KeyW')
  input.down = keys.has('ArrowDown') || keys.has('KeyS')
  input.space = keys.has('Space')
  input.touching = pointerDown
  if (!started.value) {
    // the title screen: the game waits behind it
  } else if (ended.value && !props.game.continuous) {
    if (input.pressed && t - endedAt > 600) restart()
  } else {
    game.update(dt, input)
  }
  input.pressed = false
  input.taps.clear()
  input.keys.clear()
  const g = canvasEl.value?.getContext('2d')
  if (g) {
    g.imageSmoothingEnabled = false
    game.draw(g, t / 1000)
  }
  if (started.value && t - statusAt > 100) {
    // (not on the title screen: a game's clock-driven lines, like a countdown, would run on behind it)
    statusAt = t
    status.value = game.status()
    if (status.value.tonight !== undefined && status.value.tonight !== null) tonight.value = status.value.tonight
  }
}

function toLogical(e) {
  const rect = canvasEl.value.getBoundingClientRect()
  return { x: ((e.clientX - rect.left) / rect.width) * size[0], y: ((e.clientY - rect.top) / rect.height) * size[1] }
}

function onPointerDown(e) {
  sound().wake()
  pointerDown = true
  input.pressed = true
  input.pointer = { ...toLogical(e), active: true }
  canvasEl.value.setPointerCapture?.(e.pointerId)
}
function onPointerMove(e) {
  input.pointer = { ...toLogical(e), active: pointerDown || e.pointerType === 'mouse' }
}
function onPointerUp() {
  pointerDown = false
}
function onPointerLeave() {
  if (!pointerDown) input.pointer = null
}

function onKeyDown(e) {
  if (e.code === 'Escape') {
    e.preventDefault()
    close()
    return
  }
  if (!started.value && ['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
    // on the title screen: Space or Enter begins; nothing else reaches the game yet
    e.preventDefault()
    e.stopPropagation()
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) begin()
    return
  }
  if (started.value && props.game.keys?.includes(e.code)) {
    // keys a game asks for besides these (the carillon's: a row of keys, one to a bell)
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) input.keys.add(e.code)
    return
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) {
      if (e.code === 'Space' || (!dirs && (e.code === 'ArrowUp' || e.code === 'KeyW'))) input.pressed = true
      if (e.code === 'Space') input.taps.add('button')
      if (DIR_OF[e.code]) input.taps.add(DIR_OF[e.code])
    }
    keys.add(e.code)
  }
}
function onKeyUp(e) {
  keys.delete(e.code)
}

onMounted(async () => {
  fit()
  const audio = sound()
  audio.wake()
  audio.preload(props.game.sounds || [])
  instance.value = props.game.create({
    sound: audio,
    personalBest: mine.value.best?.score ?? null,
    finish,
    day: props.day,
    place: props.place,
    traces: props.traces,
    storage: props.storage,
    now: () => Date.now(),
    ...props.extra,
  })
  if (import.meta.env.DEV) window.__cabinet = instance.value // for poking at in dev tools
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('keyup', onKeyUp, true)
  window.addEventListener('resize', fit)
  raf = requestAnimationFrame(frame)
  tonight.value = await props.bests.get(props.game.id, props.place)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('keydown', onKeyDown, true)
  window.removeEventListener('keyup', onKeyUp, true)
  window.removeEventListener('resize', fit)
  instance.value?.dispose?.()
})
</script>

<style scoped>
.cab {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(2, 3, 10, 0.55);
  z-index: 20;
}
.cab__frame {
  padding: 0.8rem 1rem 0.7rem;
  border-radius: 4px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #e0cb9a 60%, #c7aa74 100%);
  box-shadow:
    0 0 0 2px #5a3d1f inset,
    0 0 0 6px #e4d2a6 inset,
    0 0 0 7px rgba(70, 45, 20, 0.6) inset,
    0 10px 40px rgba(0, 0, 0, 0.6);
  color: #2b1a10;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  max-width: calc(100vw - 1rem);
}
.cab__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}
.cab__head h2 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: normal;
  font-style: italic;
  letter-spacing: 0.08em;
}
.cab__close {
  border: none;
  background: none;
  color: #5a3d1f;
  font-size: 1rem;
  cursor: pointer;
  padding: 0.1rem 0.3rem;
}
.cab__screen {
  position: relative;
  margin: 0 auto;
  border: 2px solid #3a2414;
  box-shadow: 0 0 0 1px #e4d2a6;
  background: #05060d;
}
.cab__screen canvas {
  display: block;
  image-rendering: pixelated;
  touch-action: none;
  cursor: pointer;
}
.cab__end {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 0.25rem;
  padding: 1rem;
  text-align: center;
  background: rgba(5, 6, 13, 0.72);
  color: #e9dcc0;
  pointer-events: none;
}
.cab__end p {
  margin: 0;
}
.cab__end-line {
  font-style: italic;
  color: #cdbf9f;
}
.cab__end-score {
  font-size: 2rem;
  letter-spacing: 0.1em;
  color: #ffe7a8;
}
.cab__end-best {
  color: #ffd99a;
}
.cab__end-tonight {
  font-size: 0.85rem;
  color: #b9ad90;
}
.cab__note {
  max-width: 26rem;
  margin-top: 0.4rem !important;
  font-size: 0.82rem;
  font-style: italic;
  color: #a99d82;
}
.cab__end-again {
  margin-top: 0.5rem !important;
  font-size: 0.8rem;
  color: #8f8470;
}
.cab__status {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  justify-content: center;
  margin: 0.55rem 0 0.15rem;
  font-size: 0.9rem;
}
.cab__message {
  font-style: italic;
  margin-right: 0.3rem;
}
.cab__help {
  margin: 0;
  text-align: center;
  font-size: 0.78rem;
  font-style: italic;
  color: rgba(43, 26, 16, 0.65);
}
</style>
