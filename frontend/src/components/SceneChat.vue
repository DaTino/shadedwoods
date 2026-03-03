<template>
  <div class="scene-chat">
    <div class="scene-chat__messages" ref="messagesEl">
      <div
        v-for="(m, i) in messages"
        :key="i"
        class="scene-chat__message"
        :style="messageStyle(m)"
      >
        <span
          class="scene-chat__author"
          :style="{ color: shadeColor(m.shade_id) }"
        >
          Shade {{ m.shade_id }}:
        </span>
        <span class="scene-chat__text">{{ m.text }}</span>
      </div>
    </div>
    <form class="scene-chat__form" @submit.prevent="onSubmit">
      <input
        v-model="inputText"
        type="text"
        placeholder="Say something…"
        maxlength="2000"
      />
      <button type="submit">Send</button>
    </form>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { shadeColor } from '../utils/colors'

const props = defineProps({
  messages: { type: Array, default: () => [] },
  sendSay: { type: Function, required: true },
})

const inputText = ref('')
const messagesEl = ref(null)
const now = ref(Date.now())
let timer = null

function onSubmit() {
  const t = (inputText.value || '').trim()
  if (t) {
    props.sendSay(t)
    inputText.value = ''
  }
}

watch(
  () => props.messages.length,
  () => {
    nextTick(() => {
      if (messagesEl.value) {
        messagesEl.value.scrollTop = messagesEl.value.scrollHeight
      }
    })
  },
)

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

const MAX_AGE_MS = 180_000 // 3 minutes

function messageStyle(m) {
  if (!m.ts) return {}
  const ts = Date.parse(m.ts)
  if (Number.isNaN(ts)) return {}
  const age = now.value - ts
  if (age <= 0) return {}
  const ratio = Math.max(0, Math.min(age / MAX_AGE_MS, 1))
  const opacity = 1 - ratio
  return {
    opacity,
    transition: 'opacity 0.5s linear',
  }
}
</script>

<style scoped>
.scene-chat {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}

.scene-chat__messages {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  max-width: 40%;
  width: 100%;
  margin: 0 auto;
  overflow-y: auto;
  padding: 0.5rem 0.75rem 0.25rem;
  pointer-events: auto;
}

.scene-chat__message {
  font-size: 0.9rem;
  margin-bottom: 0.25rem;
  text-shadow: 0 0 3px #000;
}

.scene-chat__author {
  margin-right: 0.35rem;
}

.scene-chat__text {
  color: #f0f0f0;
}

.scene-chat__form {
  width: 40%;
  display: flex;
  gap: 0.5rem;
  margin: 0 auto 0.75rem auto;
  pointer-events: auto;
}

.scene-chat__form input {
  flex: 1;
  padding: 0.5rem 0.75rem;
  background: rgba(20, 20, 20, 0.8);
  border: 1px solid #444;
  border-radius: 4px;
  color: #e0e0e0;
}

.scene-chat__form button {
  padding: 0.5rem 1rem;
  background: #3a4a3a;
  color: #c0e0c0;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.scene-chat__form button:hover {
  background: #4a5a4a;
}
</style>

