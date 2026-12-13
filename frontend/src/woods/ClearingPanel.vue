<template>
  <section class="cp" :aria-label="`Sitting in ${name}`">
    <header class="cp__head">
      <h2>{{ name }}</h2>
      <p>{{ line }}</p>
      <p class="cp__people">
        <template v-if="people.length">
          <span class="cp__with">With you:</span>
          <template v-for="p in people" :key="p.key">
            <button v-if="p.shadeId" type="button" class="cp__who cp__who--button" :style="{ color: p.color }" :title="`${p.name}: block or report`" @click="emit('select-shade', p, $event.currentTarget)">{{ p.name }}</button>
            <span v-else class="cp__who" :style="{ color: p.color }">{{ p.name }}</span>
          </template>
        </template>
        <span v-else class="cp__with">No one else is here just now.</span>
      </p>
    </header>

    <div ref="logEl" class="cp__log" role="log" aria-live="polite">
      <p v-if="!lines.length" class="cp__quiet">{{ open ? quiet : note }}</p>
      <p v-for="m in lines" :key="m.id" class="cp__line" :style="{ opacity: 0.55 + m.opacity * 0.45 }">
        <button v-if="m.shadeId && !m.mine" type="button" class="cp__who cp__who--button" :style="{ color: m.color }" :title="`${m.name}: block or report`" @click="emit('select-shade', m, $event.currentTarget)">{{ m.name }}</button>
        <span v-else class="cp__who" :style="{ color: m.color }">{{ m.name }}</span>
        <span>{{ m.text }}</span>
      </p>
      <p v-if="lines.length && !open" class="cp__quiet">{{ note }}</p>
    </div>

    <form class="cp__say" @submit.prevent="emit('say')">
      <input
        ref="inputEl"
        v-model="draft"
        maxlength="300"
        :placeholder="open ? 'Say something…  (Enter)' : '…'"
        :disabled="!open"
        aria-label="Message"
        autocomplete="off"
        @keydown.esc="emit('stand')"
        @keydown.space="$event.repeat && !draft && $event.preventDefault()"
      />
      <button type="submit" :disabled="!open || !draft.trim()">Say</button>
    </form>

    <footer class="cp__foot">
      <template v-if="game">
        <button v-if="game.available" type="button" class="cp__play" :disabled="!open" @click="emit('play')">{{ game.label }} <kbd>Space</kbd></button>
        <p v-else class="cp__quiet">{{ game.note }}</p>
      </template>
      <button type="button" class="cp__stand" @click="emit('stand')">Stand up <kbd>Esc</kbd></button>
    </footer>
  </section>
</template>

<script setup>
// Beside the fire: who's here, what's being said, the clearing's game, and a way back to your feet.
// Shown while you're sitting in a clearing; the woods behind it hold still on the gathering.
import { nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  /** The clearing's line, under its name. */
  line: { type: String, default: '' },
  /** Who else is here: [{key, shadeId?, name, color}]. */
  people: { type: Array, default: () => [] },
  /** What's been said: [{id, shadeId?, name, color, text, mine, opacity}]. */
  lines: { type: Array, default: () => [] },
  /** Can you talk here? If not, note says why. */
  open: { type: Boolean, default: true },
  note: { type: String, default: null },
  /** Shown while nobody has said anything. */
  quiet: { type: String, default: '' },
  /** The clearing's own game: {label, available, note}, or null. */
  game: { type: Object, default: null },
})
const draft = defineModel('draft', { type: String, default: '' })
const emit = defineEmits(['say', 'play', 'stand', 'select-shade'])

const inputEl = ref(null)
const logEl = ref(null)
const toEnd = () => logEl.value && (logEl.value.scrollTop = logEl.value.scrollHeight)
watch(() => props.lines.at(-1)?.id, () => nextTick(toEnd))
onMounted(toEnd)

defineExpose({
  focus: () => inputEl.value?.focus(),
  blur: () => inputEl.value?.blur(),
})
</script>

<style scoped>
.cp {
  position: absolute;
  top: 3.8rem;
  right: 1rem;
  bottom: 1rem;
  width: min(25rem, 40vw);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem 1rem;
  border: 1px solid rgba(150, 160, 230, 0.25);
  border-radius: 6px;
  background: rgba(6, 8, 24, 0.74);
  backdrop-filter: blur(3px);
  color: #dfe3f6;
}
.cp p {
  margin: 0;
}
.cp__head h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: normal;
  letter-spacing: 0.06em;
  color: #ffe7a8;
}
.cp__head p {
  font-size: 0.88rem;
  font-style: italic;
  color: #a7acd0;
}
.cp__head .cp__people {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 0.6rem;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(150, 160, 230, 0.18);
  font-style: normal;
}
.cp__with {
  color: #8f95c4;
}
.cp__log {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}
.cp__line {
  padding: 0.18rem 0;
  font-size: 1rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
  user-select: text;
}
.cp__line .cp__who {
  margin-right: 0.45rem;
}
.cp__quiet {
  font-style: italic;
  font-size: 0.92rem;
  color: #8f95c4;
}
.cp__who {
  font-weight: bold;
}
.cp button {
  border: 1px solid rgba(150, 160, 230, 0.28);
  border-radius: 4px;
  padding: 0.4rem 0.8rem;
  background: rgba(8, 10, 28, 0.8);
  color: #dfe3f6;
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
}
.cp button:hover:not(:disabled),
.cp button:focus-visible {
  border-color: rgba(190, 200, 255, 0.6);
}
.cp button:disabled {
  opacity: 0.5;
  cursor: default;
}
.cp .cp__who--button {
  padding: 0;
  border: 0;
  background: none;
  font-size: inherit;
  font-weight: bold;
}
.cp .cp__who--button:hover,
.cp .cp__who--button:focus-visible {
  text-decoration: underline dotted;
}
.cp__say {
  display: flex;
  gap: 0.4rem;
}
.cp__say input {
  flex: 1;
  min-width: 0;
  padding: 0.45rem 0.7rem;
  border: 1px solid rgba(150, 160, 230, 0.28);
  border-radius: 4px;
  background: rgba(8, 10, 28, 0.8);
  color: #dfe3f6;
  font: inherit;
  font-size: 1rem;
}
.cp__say input:disabled {
  opacity: 0.6;
}
.cp__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.cp .cp__play {
  border-color: #5a3d1f;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #dcc595 100%);
  color: #2b1a10;
  font-style: italic;
}
.cp .cp__stand {
  margin-left: auto;
}
.cp kbd {
  margin-left: 0.25rem;
  padding: 0 0.35em;
  border: 1px solid currentColor;
  border-radius: 3px;
  font: inherit;
  font-size: 0.72em;
  font-style: normal;
  opacity: 0.65;
}
@media (max-width: 720px) {
  .cp {
    top: auto;
    left: 0.6rem;
    right: 0.6rem;
    bottom: 0.6rem;
    width: auto;
    height: 48vh;
    padding: 0.7rem 0.8rem;
    gap: 0.45rem;
  }
  .cp kbd {
    display: none;
  }
}
</style>
