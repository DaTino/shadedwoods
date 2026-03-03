<template>
  <div class="scene">
    <div class="scene-bg scene-bg--back" :style="bgStyle(previousRoomId || room?.room_id)"></div>
    <div class="scene-bg scene-bg--front" :style="frontBgStyle"></div>
    <div class="nav-pad">
      <button
        class="nav-btn nav-btn--up"
        :disabled="!northExit"
        @click="northExit && sendMove(northExit.to_room_id)"
      >
        ↑
      </button>

      <div class="nav-pad__middle-row">
        <button
          class="nav-btn nav-btn--left"
          :disabled="!westExit"
          @click="westExit && sendMove(westExit.to_room_id)"
        >
          ←
        </button>
        <button class="nav-btn nav-btn--center" disabled>
          •
        </button>
        <button
          class="nav-btn nav-btn--right"
          :disabled="!eastExit"
          @click="eastExit && sendMove(eastExit.to_room_id)"
        >
          →
        </button>
      </div>

      <button
        class="nav-btn nav-btn--down"
        :disabled="!southExit"
        @click="southExit && sendMove(southExit.to_room_id)"
      >
        ↓
      </button>

      <div class="scene-name">
        {{ room.room_name }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  room: { type: Object, required: true },
  sendMove: { type: Function, required: true },
})

const previousRoomId = ref(null)
const topOpacity = ref(1)
const FADE_MS = 400

function findExit(dir) {
  const exits = props.room?.exits || []
  return exits.find(
    (e) => (e.direction || '').toLowerCase() === dir.toLowerCase(),
  )
}

function bgStyle(roomId) {
  const backgroundImage = roomId
    ? `url(/rooms/${roomId}.png)`
    : 'url(/clearing-bg.svg)'
  return {
    backgroundImage,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
}

const northExit = computed(() => findExit('north'))
const eastExit = computed(() => findExit('east'))
const southExit = computed(() => findExit('south'))
const westExit = computed(() => findExit('west'))

const frontBgStyle = computed(() => ({
  ...bgStyle(props.room?.room_id),
  opacity: topOpacity.value,
}))

watch(
  () => props.room?.room_id,
  (newId, oldId) => {
    if (oldId != null && newId != null && oldId !== newId) {
      previousRoomId.value = oldId
      topOpacity.value = 0
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          topOpacity.value = 1
        })
      })
      setTimeout(() => {
        previousRoomId.value = newId
      }, FADE_MS)
    }
  },
)
</script>

<style scoped>
.scene {
  width: min(80vw, 1100px);
  max-width: none;
  aspect-ratio: 16/9;
  max-height: 70vh;
  border-radius: 8px;
  border: 1px solid #333;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background-color: #2a3a2a;
  overflow: hidden;
}

.scene-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}
.scene-bg--front {
  z-index: 1;
  transition: opacity 0.4s ease-out;
}

.nav-pad {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  z-index: 2;
}

.nav-pad__middle-row {
  display: flex;
  gap: 0.15rem;
}

.nav-btn {
  width: 2rem;
  height: 2rem;
  border-radius: 4px;
  border: 1px solid #4a5a4a;
  background: rgba(30, 40, 30, 0.85);
  color: #c0e0c0;
  font-size: 0.9rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-btn[disabled] {
  opacity: 0.4;
  cursor: default;
}

.nav-btn:hover:not([disabled]) {
  background: #4a5a4a;
}

.scene-name {
  margin-top: 0.25rem;
  font-size: 0.95rem;
  text-shadow: 0 0 4px #000;
  color: #f0f0f0;
}
</style>
