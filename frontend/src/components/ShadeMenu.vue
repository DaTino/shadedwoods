<template>
  <div
    ref="el"
    class="shade-menu"
    role="dialog"
    :aria-label="`${shade.name}: block or report`"
    :style="{ left: `${pos.left}px`, top: `${pos.top}px`, visibility: placed ? 'visible' : 'hidden' }"
    @keydown="onKeydown"
  >
    <p class="shade-menu__name" :style="{ color: shadeColor(shade.shade_id) }">{{ shade.name }}</p>

    <div v-if="step === 'actions'" class="shade-menu__actions">
      <button v-if="isBlocked" type="button" class="shade-menu__item" @click="emit('unblock')">
        Unblock
        <span class="shade-menu__hint">Hear their words again</span>
      </button>
      <button v-else type="button" class="shade-menu__item" @click="emit('block')">
        Block
        <span class="shade-menu__hint">{{ onRoad ? "You won't see each other on the road" : "Their words won't reach you" }}</span>
      </button>
      <button type="button" class="shade-menu__item" @click="step = 'report'">
        Report…
        <span class="shade-menu__hint">Ask the woods keepers to look</span>
      </button>
    </div>

    <form v-else class="shade-menu__report" @submit.prevent="emit('report', reason)">
      <fieldset>
        <legend>What are they doing?</legend>
        <label v-for="r in REASONS" :key="r.value" class="shade-menu__reason">
          <input v-model="reason" type="radio" name="report-reason" :value="r.value" />
          {{ r.label }}
        </label>
      </fieldset>
      <p class="shade-menu__note">Reports are about conduct, not opinions.{{ onRoad ? '' : ' What they said here recently is included.' }}</p>
      <div class="shade-menu__buttons">
        <button type="button" class="shade-menu__secondary" @click="step = 'actions'">Back</button>
        <button type="submit" class="shade-menu__primary" :disabled="!reason">Send report</button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { shadeColor } from '../utils/colors'

const props = defineProps({
  shade: { type: Object, required: true }, // { shade_id, name }
  anchor: { type: Object, required: true }, // viewport rect of what was clicked
  trigger: { type: Object, default: null }, // the clicked element: focus returns to it on Escape
  isBlocked: { type: Boolean, default: false },
  /** Met out on the road, not in a clearing: blocking hides you from each other there. */
  onRoad: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'block', 'unblock', 'report'])

// Conduct only; mirrors ReportReason on the server.
const REASONS = [
  { value: 'spam', label: 'Spam or flooding' },
  { value: 'sexual', label: 'Unwanted sexual content' },
  { value: 'harassment', label: 'Harassing or targeting someone' },
  { value: 'following', label: 'Following someone between clearings' },
  { value: 'threats', label: 'Threats or intimidation' },
]
const MARGIN = 8

const el = ref(null)
const step = ref('actions')
const reason = ref(null)
const pos = ref({ left: 0, top: 0 })
const placed = ref(false)

// Below the anchor, centred on it, kept on screen; above it if there's no room below.
function place() {
  if (!el.value) return
  const { width, height } = el.value.getBoundingClientRect()
  const a = props.anchor
  const left = Math.min(Math.max(MARGIN, a.left + a.width / 2 - width / 2), window.innerWidth - width - MARGIN)
  let top = a.top + a.height + MARGIN
  if (top + height > window.innerHeight - MARGIN) top = Math.max(MARGIN, a.top - height - MARGIN)
  pos.value = { left, top }
  placed.value = true
}

function focusFirst() {
  el.value?.querySelector('button:not(:disabled), input')?.focus()
}

watch(step, async () => {
  await nextTick()
  place()
  focusFirst()
})

// Keys stay inside the menu so arrows/WASD don't walk and Enter doesn't jump to the chat box.
function onKeydown(event) {
  event.stopPropagation()
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    props.trigger?.focus?.()
  }
}

function onPointerDown(event) {
  if (el.value?.contains(event.target) || props.trigger?.contains?.(event.target)) return
  emit('close')
}
const onResize = () => emit('close')

onMounted(async () => {
  document.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('resize', onResize)
  place()
  await nextTick() // hidden until placed, and hidden elements can't take focus
  focusFirst()
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('resize', onResize)
})
</script>

<style scoped>
.shade-menu {
  position: fixed;
  z-index: 20;
  width: max-content;
  max-width: min(18rem, calc(100vw - 16px));
  padding: 0.5rem;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(8, 12, 9, 0.94);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(8px);
  color: var(--ink);
  font-size: 0.88rem;
}

.shade-menu__name {
  margin: 0.15rem 0.5rem 0.4rem;
  font-weight: bold;
  letter-spacing: 0.02em;
}

.shade-menu__actions {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.shade-menu__item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.1rem;
  width: 100%;
  min-width: 13rem;
  padding: 0.45rem 0.6rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease;
}
.shade-menu__item:hover {
  background: rgba(60, 90, 60, 0.35);
}
.shade-menu__hint {
  font-size: 0.78rem;
  font-style: italic;
  color: var(--ink-dim);
}

.shade-menu__report fieldset {
  margin: 0;
  padding: 0 0.5rem;
  border: 0;
}
.shade-menu__report legend {
  padding: 0;
  margin-bottom: 0.35rem;
  color: var(--ink-dim);
  font-style: italic;
}
.shade-menu__reason {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0;
  cursor: pointer;
}
.shade-menu__reason input {
  margin: 0;
  accent-color: var(--moss);
}
.shade-menu__note {
  margin: 0.45rem 0.5rem 0;
  font-size: 0.75rem;
  line-height: 1.35;
  color: var(--ink-faint);
}
.shade-menu__buttons {
  display: flex;
  justify-content: flex-end;
  gap: 0.4rem;
  margin-top: 0.6rem;
}
.shade-menu__buttons button {
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.shade-menu__secondary {
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink-dim);
}
.shade-menu__primary {
  border: 1px solid transparent;
  background: var(--moss-deep);
  color: var(--moss-strong);
}
.shade-menu__primary:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
