<template>
  <div class="scene">
    <div class="scene__bg" :style="bgStyle(backRoomId)" />
    <div class="scene__bg scene__bg--front" :style="frontStyle" />
    <div class="scene__vignette" />

    <div class="scene__title">
      <h2>{{ room.room_name }}</h2>
      <p>{{ occupantsLabel }}</p>
    </div>

    <!-- Paths at the edges of the clearing -->
    <button
      v-for="exit in exits"
      :key="exit.direction"
      class="exit"
      :class="`exit--${exit.direction}`"
      :disabled="!canMove"
      :aria-label="`Walk ${exit.direction} to ${exit.to_room_name}`"
      @click="go(exit)"
    >
      <span class="exit__glow" aria-hidden="true" />
      <span class="exit__label" aria-hidden="true">
        {{ ARROWS[exit.direction] }} {{ exit.to_room_name }}
      </span>
    </button>

    <!-- Compact compass; same paths, for those who prefer buttons (hidden from AT: duplicates the edges) -->
    <div class="dpad" aria-hidden="true">
      <button
        v-for="dir in DIRECTIONS"
        :key="dir"
        tabindex="-1"
        class="dpad__btn"
        :class="`dpad__btn--${dir}`"
        :disabled="!exitByDirection[dir] || !canMove"
        :title="exitByDirection[dir] ? `${dir} · ${exitByDirection[dir].to_room_name}` : ''"
        @click="go(exitByDirection[dir])"
      >
        {{ ARROWS[dir] }}
      </button>
      <span class="dpad__center" :class="{ 'dpad__center--resting': !canMove }" />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { decodeRoomImage, preloadRoomImages, roomImage } from '../utils/rooms'

const props = defineProps({
  room: { type: Object, required: true },
  occupants: { type: Number, default: 1 },
  canMove: { type: Boolean, default: true },
  sendMove: { type: Function, required: true },
})

const DIRECTIONS = ['north', 'west', 'east', 'south']
const ARROWS = { north: '↑', south: '↓', east: '→', west: '←' }
const KEY_DIRECTIONS = {
  ArrowUp: 'north', w: 'north', W: 'north',
  ArrowDown: 'south', s: 'south', S: 'south',
  ArrowLeft: 'west', a: 'west', A: 'west',
  ArrowRight: 'east', d: 'east', D: 'east',
}

const exits = computed(() => (props.room.exits || []).filter((e) => ARROWS[e.direction]))
const exitByDirection = computed(() => Object.fromEntries(exits.value.map((e) => [e.direction, e])))

const occupantsLabel = computed(() => {
  const others = props.occupants - 1
  if (others <= 0) return 'Just you, for now'
  return `You and ${others} other shade${others === 1 ? '' : 's'}`
})

function go(exit) {
  if (exit && props.canMove) props.sendMove(exit.to_room_id)
}

// --- Background crossfade: the back layer holds the previous room until the new one is decoded ---
const backRoomId = ref(props.room.room_id)
const frontRoomId = ref(props.room.room_id)
const frontVisible = ref(true)

function bgStyle(roomId) {
  return { backgroundImage: `url(${roomImage(roomId)}), url(/clearing-bg.svg)` }
}

const frontStyle = computed(() => ({
  ...bgStyle(frontRoomId.value),
  opacity: frontVisible.value ? 1 : 0,
  transition: frontVisible.value ? 'opacity 0.6s ease' : 'none',
}))

watch(
  () => props.room.room_id,
  async (newId) => {
    backRoomId.value = frontRoomId.value
    frontVisible.value = false
    frontRoomId.value = newId
    await decodeRoomImage(newId)
    if (frontRoomId.value !== newId) return
    requestAnimationFrame(() => {
      frontVisible.value = true
    })
  },
)

watch(exits, (list) => preloadRoomImages(list.map((e) => e.to_room_id)), { immediate: true })

// --- Keyboard: arrows / WASD walk, unless typing ---
function onKeydown(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
  const dir = KEY_DIRECTIONS[event.key]
  if (!dir) return
  event.preventDefault()
  go(exitByDirection.value[dir])
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background-color: #1a241c;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55), inset 0 0 0 1px var(--line);
}

.scene__bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
}

.scene__vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at center, transparent 45%, rgba(5, 8, 6, 0.55) 100%),
    linear-gradient(to bottom, rgba(5, 8, 6, 0.45) 0%, transparent 18%, transparent 70%, rgba(5, 8, 6, 0.6) 100%);
}

.scene__title {
  position: absolute;
  top: 1rem;
  left: 1.25rem;
  pointer-events: none;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.9);
}
.scene__title h2 {
  margin: 0;
  font-size: clamp(1.1rem, 2.2vw, 1.6rem);
  font-weight: normal;
  letter-spacing: 0.04em;
  color: var(--ink);
}
.scene__title p {
  margin: 0.15rem 0 0;
  font-size: 0.85rem;
  font-style: italic;
  color: var(--ink-dim);
}

/* --- Edge paths --- */
.exit {
  position: absolute;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  color: var(--ink);
  font: inherit;
}
.exit:disabled {
  cursor: default;
}
.exit--north { top: 0; left: 25%; right: 25%; height: 11%; }
.exit--south { bottom: 0; left: 25%; right: 25%; height: 9%; }
.exit--west { left: 0; top: 22%; bottom: 22%; width: 7%; }
.exit--east { right: 0; top: 22%; bottom: 22%; width: 7%; }

.exit__glow {
  position: absolute;
  inset: 0;
  opacity: 0.35;
  transition: opacity 0.35s ease;
}
.exit--north .exit__glow { background: radial-gradient(ellipse 50% 100% at 50% 0%, rgba(210, 240, 200, 0.4), transparent 70%); }
.exit--south .exit__glow { background: radial-gradient(ellipse 50% 100% at 50% 100%, rgba(210, 240, 200, 0.4), transparent 70%); }
.exit--west .exit__glow { background: radial-gradient(ellipse 100% 50% at 0% 50%, rgba(210, 240, 200, 0.4), transparent 70%); }
.exit--east .exit__glow { background: radial-gradient(ellipse 100% 50% at 100% 50%, rgba(210, 240, 200, 0.4), transparent 70%); }

.exit__label {
  position: absolute;
  white-space: nowrap;
  font-size: 0.85rem;
  letter-spacing: 0.03em;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: rgba(8, 12, 9, 0.7);
  border: 1px solid var(--line);
  opacity: 0;
  transition: opacity 0.25s ease, transform 0.25s ease;
  pointer-events: none;
}
.exit--north .exit__label { top: 0.6rem; left: 50%; transform: translate(-50%, -4px); }
.exit--south .exit__label { bottom: 0.6rem; left: 50%; transform: translate(-50%, 4px); }
.exit--west .exit__label { left: 0.6rem; top: 50%; transform: translate(-4px, -50%); }
.exit--east .exit__label { right: 0.6rem; top: 50%; transform: translate(4px, -50%); }

.exit:not(:disabled):hover .exit__glow,
.exit:not(:disabled):focus-visible .exit__glow {
  opacity: 1;
}
.exit:not(:disabled):hover .exit__label,
.exit:focus-visible .exit__label {
  opacity: 1;
}
.exit--north:hover .exit__label, .exit--north:focus-visible .exit__label { transform: translate(-50%, 0); }
.exit--south:hover .exit__label, .exit--south:focus-visible .exit__label { transform: translate(-50%, 0); }
.exit--west:hover .exit__label, .exit--west:focus-visible .exit__label { transform: translate(0, -50%); }
.exit--east:hover .exit__label, .exit--east:focus-visible .exit__label { transform: translate(0, -50%); }
.exit:focus-visible {
  outline: none;
}

/* --- Compass --- */
.dpad {
  position: absolute;
  right: 1rem;
  bottom: 1rem;
  display: grid;
  grid-template-columns: repeat(3, 2rem);
  grid-template-rows: repeat(3, 2rem);
  gap: 0.15rem;
}
.dpad__btn--north { grid-area: 1 / 2; }
.dpad__btn--west { grid-area: 2 / 1; }
.dpad__btn--east { grid-area: 2 / 3; }
.dpad__btn--south { grid-area: 3 / 2; }
.dpad__center {
  grid-area: 2 / 2;
  place-self: center;
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--moss-strong);
  box-shadow: 0 0 8px var(--moss-strong);
  transition: opacity 0.3s ease;
}
.dpad__center--resting {
  opacity: 0.25;
}
.dpad__btn {
  border-radius: 6px;
  border: 1px solid var(--line);
  background: rgba(10, 16, 12, 0.7);
  color: var(--moss-strong);
  font-size: 0.9rem;
  cursor: pointer;
  transition: background 0.2s ease, opacity 0.2s ease;
  backdrop-filter: blur(4px);
}
.dpad__btn:disabled {
  opacity: 0.3;
  cursor: default;
}
.dpad__btn:not(:disabled):hover {
  background: rgba(60, 90, 60, 0.75);
}

@media (max-width: 720px) {
  .scene {
    border-radius: 0;
  }
  .dpad {
    display: none;
  }
  .exit__glow {
    opacity: 0.6;
  }
  .scene__title {
    top: 0.6rem;
    left: 0.75rem;
  }
}
</style>
