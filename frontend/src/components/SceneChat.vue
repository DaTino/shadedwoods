<template>
  <div class="scene-chat">
    <div
      ref="listEl"
      class="scene-chat__messages"
      role="log"
      aria-live="polite"
      aria-label="Messages in this clearing"
      @scroll="onScroll"
    >
      <p v-if="!messages.length" class="scene-chat__empty">The clearing is quiet.</p>
      <div
        v-for="m in messages"
        :key="m.id"
        class="scene-chat__message"
        :class="{ 'scene-chat__message--mine': m.shade_id === myShadeId }"
        :style="{ opacity: opacityFor(m) }"
      >
        <span v-if="m.shade_id === myShadeId" class="scene-chat__author" :style="{ color: shadeColor(m.shade_id) }">{{ m.name }}</span>
        <button
          v-else
          type="button"
          class="scene-chat__author"
          :style="{ color: shadeColor(m.shade_id) }"
          title="Block or report"
          aria-haspopup="dialog"
          @click="emit('select-shade', { shade_id: m.shade_id, name: m.name, el: $event.currentTarget })"
        >{{ m.name }}</button>
        <span class="scene-chat__text">{{ m.text }}</span>
      </div>
    </div>
    <form class="scene-chat__form" @submit.prevent="onSubmit">
      <input
        ref="inputEl"
        v-model="text"
        type="text"
        :placeholder="disabled ? 'Finding the path…' : 'Say something…  (Enter)'"
        :disabled="disabled"
        maxlength="2000"
        aria-label="Message"
        autocomplete="off"
        enterkeyhint="send"
        @keydown.esc="inputEl?.blur()"
      />
      <button type="submit" :disabled="disabled || !text.trim()">Say</button>
    </form>
  </div>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useNow } from '../composables/useNow'
import { shadeColor } from '../utils/colors'

const props = defineProps({
  messages: { type: Array, default: () => [] },
  roomId: { type: String, default: null },
  myShadeId: { type: String, default: null },
  disabled: { type: Boolean, default: false },
  bounced: { type: Object, default: null }, // { id, text } of a message the server rejected
  sendSay: { type: Function, required: true },
})
const emit = defineEmits(['select-shade'])

const MAX_AGE_MS = 180_000 // 3 minutes; messages fade out over this window
const now = useNow()
const text = ref('')
const listEl = ref(null)
const inputEl = ref(null)
let stickToBottom = true

function onSubmit() {
  const t = text.value.trim()
  if (t && props.sendSay(t)) text.value = ''
}

function opacityFor(m) {
  const age = now.value - Date.parse(m.ts)
  if (Number.isNaN(age) || age <= 0) return 1
  return Math.max(0.08, 1 - age / MAX_AGE_MS)
}

function onScroll() {
  const el = listEl.value
  if (el) stickToBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40
}

function scrollToBottom() {
  nextTick(() => {
    if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight
  })
}

// New room: always jump to latest. New message: only if already at the bottom (or it's ours).
watch(
  () => props.roomId,
  () => {
    stickToBottom = true
    scrollToBottom()
  },
)
watch(
  () => props.messages.at(-1)?.id,
  () => {
    if (stickToBottom || props.messages.at(-1)?.shade_id === props.myShadeId) {
      stickToBottom = true
      scrollToBottom()
    }
  },
)

// Give a rejected message back so it can be edited, unless something new is already being typed.
watch(
  () => props.bounced?.id,
  () => {
    if (props.bounced && !text.value.trim()) text.value = props.bounced.text
  },
)

// Enter anywhere (outside a field) focuses the chat box.
function onKeydown(event) {
  if (event.key !== 'Enter' || event.defaultPrevented) return
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName))) return
  event.preventDefault()
  inputEl.value?.focus()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  scrollToBottom()
})
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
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
  width: 40%;
  margin-top: 9%; /* % of width: clears the north path on a 3:2 scene */
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.5rem 0.75rem;
  pointer-events: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(200, 220, 200, 0.2) transparent;
  /* older lines dissolve into the trees */
  mask-image: linear-gradient(to bottom, transparent 0%, #000 25%);
}
/* push content to the bottom while keeping it scrollable */
.scene-chat__messages > :first-child {
  margin-top: auto;
}

.scene-chat__empty {
  margin: 0;
  text-align: center;
  font-style: italic;
  font-size: 0.85rem;
  color: var(--ink-dim);
  opacity: 0.7;
  text-shadow: 0 1px 6px #000;
}

.scene-chat__message {
  font-size: 0.92rem;
  line-height: 1.4;
  text-shadow: 0 1px 4px #000, 0 0 12px rgba(0, 0, 0, 0.8);
  transition: opacity 1s linear;
  overflow-wrap: anywhere;
}
.scene-chat__author {
  margin-right: 0.4rem;
  font-weight: bold;
  letter-spacing: 0.02em;
}
button.scene-chat__author {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-weight: bold;
  text-shadow: inherit;
  cursor: pointer;
}
button.scene-chat__author:hover {
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.scene-chat__text {
  color: var(--ink);
}
.scene-chat__message--mine .scene-chat__text {
  color: #fff;
}

.scene-chat__form {
  width: 40%;
  display: flex;
  gap: 0.5rem;
  margin: 0.5rem auto 7%; /* % of width: sits above the south path */
  pointer-events: auto;
}
.scene-chat__form input {
  flex: 1;
  min-width: 0;
  padding: 0.55rem 0.85rem;
  background: rgba(8, 12, 9, 0.72);
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink);
  font: inherit;
  font-size: 0.92rem;
  backdrop-filter: blur(6px);
  transition: border-color 0.2s ease;
}
.scene-chat__form input::placeholder {
  color: var(--ink-faint);
}
.scene-chat__form input:focus {
  outline: none;
  border-color: var(--moss);
}
.scene-chat__form button {
  padding: 0.55rem 1.1rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--moss-deep);
  color: var(--moss-strong);
  font: inherit;
  font-size: 0.92rem;
  cursor: pointer;
  transition: background 0.2s ease, opacity 0.2s ease;
}
.scene-chat__form button:hover:not(:disabled) {
  background: #3f5c3f;
}
.scene-chat__form button:disabled {
  opacity: 0.45;
  cursor: default;
}

/* Narrow screens: chat sits below the scene instead of over it */
@media (max-width: 720px) {
  .scene-chat {
    position: static;
    flex: 1;
    min-height: 0;
    pointer-events: auto;
    background: var(--bg);
  }
  .scene-chat__messages {
    width: 100%;
    margin-top: 0;
    mask-image: linear-gradient(to bottom, transparent 0%, #000 15%);
  }
  .scene-chat__form {
    width: 100%;
    margin: 0;
    padding: 0.5rem 0.75rem calc(0.5rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
  }
}
</style>
