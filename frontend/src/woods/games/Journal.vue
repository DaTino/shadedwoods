<template>
  <div class="jr" role="dialog" aria-label="Your journal" @pointerdown.self="emit('close')">
    <article class="jr__page">
      <header class="jr__head">
        <h2>Your journal</h2>
        <button type="button" class="jr__close" aria-label="Close the journal" @click="emit('close')">✕</button>
      </header>
      <p class="jr__intro">Kept on this device, and nowhere else.</p>
      <p v-if="!found.length" class="jr__blank">
        Empty, for now. The woods keep small games in their places; each one you come upon gets a page
        here.
      </p>
      <section v-for="game in found" :key="game.id" class="jr__game">
        <canvas :ref="(el) => (canvases[game.id] = el)" width="72" height="48" class="jr__keepsake" />
        <div>
          <h3>{{ game.title }}</h3>
          <p v-if="entries[game.id].best">
            Best ever {{ show(game, entries[game.id].best.score) }}<span v-if="entries[game.id].today"> · today {{ show(game, entries[game.id].today.score) }}</span>
            · played {{ entries[game.id].plays }} time{{ entries[game.id].plays === 1 ? '' : 's' }}
          </p>
          <p v-else class="jr__blank">Found, but not yet played to the end. {{ game.where }}</p>
          <p class="jr__note">{{ game.fieldNote }}</p>
          <p v-for="line in linesOf(game)" :key="line" class="jr__credit">{{ line }}</p>
        </div>
      </section>
    </article>
  </div>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, reactive } from 'vue'
import { journalFor } from './journal.js'

const props = defineProps({
  /** [{id, title, fieldNote, where, drawKeepsake(g, data, w, h)}] */
  games: { type: Array, required: true },
  day: { type: String, required: true },
  /** Where the journal is kept (the arcade keeps a practice one). */
  storage: { type: Object, default: () => globalThis.localStorage },
})
const emit = defineEmits(['close'])

const canvases = {}
const show = (game, n) => (game.showScore ? game.showScore(n) : n)
/** Lines some games keep under their keepsake (whose story a tale is, for one). */
const linesOf = (game) => game.keepsakeLines?.(entries[game.id].best?.keepsake) ?? []
const entries = reactive(Object.fromEntries(props.games.map((g) => [g.id, journalFor(g.id, props.day, props.storage)])))
/** Only the games you've found: the rest stay a surprise. */
const found = props.games.filter((g) => entries[g.id].found)

function onKey(e) {
  if (e.code === 'Escape' || e.code === 'KeyJ') {
    e.preventDefault()
    e.stopPropagation()
    emit('close')
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKey, true)
  await nextTick()
  for (const game of found) {
    const c = canvases[game.id]
    const data = entries[game.id].best?.keepsake
    if (!c || !data) continue
    const g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    game.drawKeepsake(g, data, c.width, c.height)
  }
})
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<style scoped>
.jr {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(2, 3, 10, 0.55);
  z-index: 20;
}
.jr__credit {
  margin: 0.2rem 0 0;
  font-size: 0.78rem;
  font-style: italic;
  opacity: 0.85;
}
.jr__page {
  width: min(34rem, calc(100vw - 2rem));
  max-height: calc(100vh - 4rem);
  overflow-y: auto;
  padding: 1rem 1.3rem 1.1rem;
  border-radius: 3px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #e0cb9a 60%, #c7aa74 100%);
  box-shadow: 0 0 0 2px #5a3d1f inset, 0 0 0 6px #e4d2a6 inset, 0 10px 40px rgba(0, 0, 0, 0.6);
  color: #2b1a10;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
}
.jr__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.jr__head h2 {
  margin: 0;
  font-weight: normal;
  font-style: italic;
  letter-spacing: 0.08em;
}
.jr__close {
  border: none;
  background: none;
  color: #5a3d1f;
  cursor: pointer;
  font-size: 1rem;
}
.jr__intro {
  margin: 0.1rem 0 0.8rem;
  font-size: 0.82rem;
  font-style: italic;
  opacity: 0.7;
}
.jr__game {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 0.9rem;
  padding: 0.6rem 0;
  border-top: 1px solid rgba(58, 36, 20, 0.25);
}
.jr__game h3 {
  margin: 0;
  font-weight: normal;
  font-size: 1rem;
}
.jr__game p {
  margin: 0.15rem 0;
  font-size: 0.88rem;
}
.jr__keepsake {
  width: 72px;
  height: 48px;
  image-rendering: pixelated;
  background: rgba(255, 250, 235, 0.35);
  border: 1px solid rgba(58, 36, 20, 0.3);
}
.jr__blank {
  font-style: italic;
  opacity: 0.7;
}
.jr__note {
  font-style: italic;
  opacity: 0.75;
}
</style>
