<template>
  <div class="shade-orbs">
    <div
      v-for="orb in orbs"
      :key="orb.id"
      class="shade-orb-shell"
      :class="[
        `shade-orb-shell--${orb.side}`,
        { 'shade-orb-shell--fade-out': orb.fadeOut },
      ]"
      :style="{ top: `${orb.offset}%` }"
    >
      <div
        class="shade-orb-core"
        :class="{ 'shade-orb-core--speaking': orb.bubble }"
        :style="{
          background: orb.color,
          boxShadow: `0 0 18px ${orb.color}`,
        }"
      />
      <div
        class="shade-orb-flame"
        :style="{
          background: orb.flame,
          animationDelay: `${orb.delay}s`,
        }"
      />
      <div
        v-if="orb.bubble"
        class="shade-orb-bubble"
        :style="{
          opacity: orb.bubbleOpacity,
          borderColor: orb.color,
        }"
      >
        {{ orb.bubble }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { shadeColor } from '../utils/colors'

const props = defineProps({
  presence: { type: Array, default: () => [] },
  messages: { type: Array, default: () => [] },
  myShadeId: { type: String, default: null },
  transitionState: { type: String, default: null },
  leavingShadeIds: { type: Array, default: () => [] },
})

const now = ref(Date.now())
let timer = null

onMounted(() => {
  if (!timer) {
    timer = setInterval(() => {
      now.value = Date.now()
    }, 1000)
  }
})

onUnmounted(() => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
})

const BUBBLE_MS = 6000

const orbs = computed(() => {
  const pres = props.presence || []
  const leaving = props.leavingShadeIds || []
  const list = [...pres]
  leaving.forEach((id) => {
    if (!list.includes(id)) list.push(id)
  })
  const msgs = props.messages || []
  const myId = props.myShadeId
  const trans = props.transitionState
  return list.map((id, index) => {
    const side = index % 2 === 0 ? 'left' : 'right'
    const slot = Math.floor(index / 2)
    const offset = 35 + slot * 15 // percentage from top
    const color = shadeColor(id)
    const flame = flameGradient(color)
    const delay = (index % 5) * 0.15
    const isMeLeaving = myId && id === myId && trans === 'out'
    const isOtherLeaving = leaving.includes(id)
    const fadeOut = isMeLeaving || isOtherLeaving

    // Find latest recent message for this shade within BUBBLE_MS
    let latestText = null
    let age = 0
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      const m = msgs[i]
      if (!m || m.shade_id !== id || !m.ts) continue
      const ts = Date.parse(m.ts)
      if (Number.isNaN(ts)) continue
      const diff = now.value - ts
      if (diff > BUBBLE_MS || diff < 0) continue
      latestText = m.text
      age = diff
      break
    }

    let bubble = null
    let bubbleOpacity = 0
    if (latestText) {
      bubble = latestText
      const ratio = Math.max(0, Math.min(age / BUBBLE_MS, 1))
      bubbleOpacity = 1 - ratio
    }

    return { id, side, offset, color, flame, delay, bubble, bubbleOpacity, fadeOut }
  })
})

function hexToRgb(hex) {
  if (!hex) return { r: 255, g: 255, b: 255 }
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return { r: 255, g: 255, b: 255 }
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return { r, g, b }
}

function flameGradient(color) {
  const { r, g, b } = hexToRgb(color)
  return `linear-gradient(
    to top,
    rgba(${r}, ${g}, ${b}, 0.9) 0%,
    rgba(${r}, ${g}, ${b}, 0.4) 40%,
    rgba(${r}, ${g}, ${b}, 0.0) 100%
  )`
}
</script>

<style scoped>
.shade-orbs {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.shade-orb-shell {
  position: absolute;
  width: 26px;
  height: 26px;
  transform-origin: center bottom;
}

.shade-orb-shell--left {
  left: 10%;
}

.shade-orb-shell--right {
  right: 10%;
}

.shade-orb-shell--fade-out {
  opacity: 0;
  transition: opacity 0.28s ease-out;
}
.shade-orb-shell:not(.shade-orb-shell--fade-out) {
  transition: opacity 0.28s ease-out;
}

.shade-orb-core {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  animation: shade-bob 3s ease-in-out infinite;
}

.shade-orb-core--speaking {
  animation: shade-bob 3s ease-in-out infinite, shade-flare 0.8s ease-out;
}

.shade-orb-flame {
  position: absolute;
  bottom: 50%;
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
  height: 160%;
  border-radius: 999px;
  opacity: 0.7;
  filter: blur(1px);
  pointer-events: none;
  animation: shade-flame 1.2s ease-in-out infinite alternate;
}

.shade-orb-bubble {
  position: absolute;
  bottom: 110%;
  left: 50%;
  transform: translateX(-50%);
  max-width: 160px;
  padding: 0.2rem 0.4rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  background: rgba(10, 10, 10, 0.9);
  color: #f5f5f5;
  font-size: 0.75rem;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  pointer-events: none;
}

@keyframes shade-bob {
  0%,
  100% {
    transform: translateY(-4px);
  }
  50% {
    transform: translateY(4px);
  }
}

@keyframes shade-flame {
  0% {
    transform: translateX(-50%) scaleY(0.9) scaleX(0.9);
    opacity: 0.6;
  }
  50% {
    transform: translateX(-50%) scaleY(1.1) scaleX(1.0);
    opacity: 0.8;
  }
  100% {
    transform: translateX(-50%) scaleY(1.2) scaleX(0.95);
    opacity: 0.5;
  }
}

@keyframes shade-flare {
  0% {
    filter: brightness(1);
  }
  50% {
    filter: brightness(1.5);
  }
  100% {
    filter: brightness(1);
  }
}
</style>

