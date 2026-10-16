<template>
  <TransitionGroup
    tag="div"
    name="orb"
    class="shade-orbs"
    role="group"
    aria-label="Shades in this clearing"
    :css="!pageHidden"
  >
    <!-- Other shades are buttons (block / report); our own orb is just a light. -->
    <component
      :is="orb.isMe ? 'div' : 'button'"
      v-for="orb in orbs"
      :key="orb.id"
      :type="orb.isMe ? undefined : 'button'"
      class="orb"
      :class="[`orb--${orb.side}`, { 'orb--me': orb.isMe, 'orb--away': orb.away, 'orb--blocked': orb.blocked }]"
      :style="{
        left: `${orb.x}%`,
        top: `${orb.y}%`,
        '--orb-color': orb.color,
        '--orb-delay': `${orb.delay}s`,
      }"
      :aria-hidden="orb.isMe ? 'true' : undefined"
      :aria-label="orb.isMe ? undefined : `${orb.name}${orb.blocked ? ' (blocked)' : ''}: block or report`"
      :aria-haspopup="orb.isMe ? undefined : 'dialog'"
      @click="orb.isMe || emit('select', { shade_id: orb.id, name: orb.name, el: $event.currentTarget })"
    >
      <div class="orb__flame" aria-hidden="true" />
      <div class="orb__core" :class="{ 'orb__core--speaking': orb.bubble }" aria-hidden="true" />
      <div class="orb__name" aria-hidden="true">{{ orb.name }}<span v-if="orb.isMe" class="orb__you"> · you</span><span v-else-if="orb.blocked" class="orb__you"> · blocked</span></div>
      <div v-if="orb.bubble" class="orb__bubble" :style="{ opacity: orb.bubbleOpacity }" aria-hidden="true">
        {{ orb.bubble }}
      </div>
    </component>
  </TransitionGroup>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useNow } from '../composables/useNow'
import { hashString, shadeColor } from '../utils/colors'

const props = defineProps({
  presence: { type: Array, default: () => [] }, // [{ shade_id, name }]
  roomId: { type: String, default: null },
  messages: { type: Array, default: () => [] },
  myShadeId: { type: String, default: null },
  transitionState: { type: String, default: null },
  blocked: { type: Object, default: () => ({}) }, // shade_id -> name
})
const emit = defineEmits(['select'])

const now = useNow()
const BUBBLE_MS = 6000

// Hidden tabs pause requestAnimationFrame, which would leave departed orbs stuck mid-transition
// until the tab is shown again; skip the animation while hidden.
const pageHidden = ref(document.hidden)
const onVisibilityChange = () => {
  pageHidden.value = document.hidden
}
onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onUnmounted(() => document.removeEventListener('visibilitychange', onVisibilityChange))

// Slots alternate left/right of the chat column; within a side, an inner column of 5 rows
// (filled from the middle outwards) then a staggered outer column. 20 slots = room capacity.
const ROWS = [55, 43, 66, 33, 75]
const INNER_X = 19
const OUTER_X = 11
const OUTER_Y_OFFSET = 5

function slotPosition(slot) {
  const side = slot % 2 === 0 ? 'left' : 'right'
  const k = Math.floor(slot / 2) % (ROWS.length * 2)
  const outer = k >= ROWS.length
  const xFromEdge = outer ? OUTER_X : INNER_X
  return {
    side,
    x: side === 'left' ? xFromEdge : 100 - xFromEdge,
    y: ROWS[k % ROWS.length] + (outer ? OUTER_Y_OFFSET : 0),
  }
}

// Sticky slot per shade so nobody jumps when others come and go; a new room starts fresh.
const slots = ref({})
watch(
  [() => props.presence.map((p) => p.shade_id), () => props.roomId],
  ([ids, roomId], [, prevRoomId] = []) => {
    const kept = roomId === prevRoomId ? slots.value : {}
    const next = {}
    const used = new Set()
    ids.forEach((id) => {
      if (id in kept) {
        next[id] = kept[id]
        used.add(next[id])
      }
    })
    let free = 0
    ids.forEach((id) => {
      if (id in next) return
      while (used.has(free)) free += 1
      next[id] = free
      used.add(free)
    })
    slots.value = next
  },
  { immediate: true },
)

function latestBubble(id) {
  for (let i = props.messages.length - 1; i >= 0; i -= 1) {
    const m = props.messages[i]
    if (m.shade_id !== id) continue
    const age = now.value - Date.parse(m.ts)
    if (Number.isNaN(age) || age > BUBBLE_MS) return null
    return { text: m.text, opacity: 1 - Math.max(0, age) / BUBBLE_MS }
  }
  return null
}

const orbs = computed(() =>
  props.presence.map((p) => {
    const id = p.shade_id
    const { side, x, y } = slotPosition(slots.value[id] ?? 0)
    const h = hashString(id)
    const isMe = id === props.myShadeId
    const bubble = latestBubble(id)
    return {
      id,
      name: p.name,
      side,
      // a little organic jitter, stable per shade
      x: x + ((h % 7) - 3) * 0.4,
      y: y + (((h >> 3) % 7) - 3) * 0.4,
      color: shadeColor(id),
      delay: (h % 10) * 0.3,
      isMe,
      away: isMe && props.transitionState === 'out',
      blocked: id in props.blocked,
      bubble: bubble?.text ?? null,
      bubbleOpacity: bubble?.opacity ?? 0,
    }
  }),
)
</script>

<style scoped>
.shade-orbs {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.orb {
  position: absolute;
  display: block;
  width: 26px;
  height: 26px;
  margin: -13px 0 0 -13px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  transition: opacity 0.28s ease-out;
}
.orb--away {
  opacity: 0;
}
button.orb {
  pointer-events: auto;
  cursor: pointer;
}
button.orb:hover .orb__name,
button.orb:focus-visible .orb__name {
  opacity: 1;
}
button.orb:hover .orb__core {
  filter: brightness(1.25);
}
button.orb:focus-visible {
  outline: none;
}
button.orb:focus-visible .orb__core {
  outline: 2px solid var(--moss);
  outline-offset: 4px;
}
.orb--blocked {
  opacity: 0.3;
}

.orb-enter-active,
.orb-leave-active {
  transition: opacity 0.6s ease, transform 0.6s ease;
}
.orb-enter-from,
.orb-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.85);
}

.orb__core {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff 0%, var(--orb-color) 45%, color-mix(in srgb, var(--orb-color) 60%, #000) 100%);
  box-shadow: 0 0 18px var(--orb-color), 0 0 42px color-mix(in srgb, var(--orb-color) 35%, transparent);
  animation: orb-bob 3.2s ease-in-out infinite;
  animation-delay: calc(var(--orb-delay) * -1);
}
.orb--me .orb__core {
  outline: 1.5px solid color-mix(in srgb, var(--orb-color) 70%, transparent);
  outline-offset: 4px;
}
.orb__core--speaking {
  animation: orb-bob 3.2s ease-in-out infinite, orb-flare 0.8s ease-out;
}

.orb__flame {
  position: absolute;
  bottom: 50%;
  left: 50%;
  width: 60%;
  height: 160%;
  border-radius: 50%;
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--orb-color) 90%, transparent) 0%,
    color-mix(in srgb, var(--orb-color) 40%, transparent) 40%,
    transparent 100%
  );
  filter: blur(1px);
  animation: orb-flame 1.2s ease-in-out infinite alternate;
  animation-delay: calc(var(--orb-delay) * -1);
}

.orb__name {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 0.72rem;
  letter-spacing: 0.03em;
  color: color-mix(in srgb, var(--orb-color) 75%, #fff);
  opacity: 0.8;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
}
.orb__you {
  opacity: 0.7;
  font-style: italic;
}

.orb__bubble {
  position: absolute;
  bottom: calc(100% + 26px);
  max-width: 200px;
  padding: 0.25rem 0.6rem;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--orb-color) 50%, transparent);
  background: rgba(8, 12, 9, 0.85);
  color: var(--ink);
  font-size: 0.78rem;
  line-height: 1.3;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  transition: opacity 1s linear;
}
.orb--left .orb__bubble {
  left: -8px;
}
.orb--right .orb__bubble {
  right: -8px;
}

@keyframes orb-bob {
  0%, 100% { transform: translateY(-4px); }
  50% { transform: translateY(4px); }
}

@keyframes orb-flame {
  0% { transform: translateX(-50%) scaleY(0.9) scaleX(0.9); opacity: 0.6; }
  50% { transform: translateX(-50%) scaleY(1.1) scaleX(1); opacity: 0.8; }
  100% { transform: translateX(-50%) scaleY(1.2) scaleX(0.95); opacity: 0.5; }
}

@keyframes orb-flare {
  0% { filter: brightness(1); }
  50% { filter: brightness(1.6); }
  100% { filter: brightness(1); }
}

@media (max-width: 720px) {
  .orb {
    width: 18px;
    height: 18px;
    margin: -9px 0 0 -9px;
  }
  .orb:not(.orb--me) .orb__name {
    display: none;
  }
  .orb__bubble {
    max-width: 120px;
    bottom: calc(100% + 18px);
  }
}
</style>
