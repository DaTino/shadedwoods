<script setup>
// The arcade: every game in the woods in one place, to playtest. Games that play in the inset
// screen open right here; games that play out in the 3D woods open the offline woods, carry you to
// the spot, and set the sky to night if they need it. Nothing here touches your real journal,
// tonight's bests or the woods' traces: the arcade keeps its own practice copies on this device.
import { computed, nextTick, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import Cabinet from '../woods/games/Cabinet.vue'
import Journal from '../woods/games/Journal.vue'
import { createBests } from '../woods/games/bests.js'
import { journalFor, practiceStorage as practice } from '../woods/games/journal.js'
import { GAMES } from '../woods/games/registry.js'
import { createLocalTable } from '../woods/games/runebreak-sim.js'
import { createLocalPond } from '../woods/games/toadstool-sim.js'
import { createLocalLog } from '../woods/games/threads-sim.js'
import { createTraces } from '../woods/games/traces.js'

const PRACTICE = '.arcade'
const day = new Date().toISOString().slice(0, 10)
const bests = createBests({ live: false, seed: 'arcade' })
const traces = createTraces({ live: false, seed: 'arcade' })

const cabinet = shallowRef(null)
const journalOpen = ref(false)
const shades = ref(1)
const keepsakes = reactive({})
const entries = reactive({})
let key = 0

const cards = computed(() => GAMES)

function refresh() {
  for (const { game } of GAMES) entries[game.id] = journalFor(game.id, day, practice)
  nextTick(drawKeepsakes)
}

function drawKeepsakes() {
  for (const { game } of GAMES) {
    const c = keepsakes[game.id]
    const data = entries[game.id]?.best?.keepsake
    if (!c) continue
    const g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    if (data && game.drawKeepsake) game.drawKeepsake(g, data, c.width, c.height)
  }
}

function extraFor(game) {
  if (game.id === 'runebreak') return { net: createLocalTable('me') }
  if (game.id === 'toadstool') return { net: createLocalPond('me', { bots: shades.value - 1, day }) } // (the others: simple frogs, to try it with company)
  if (game.id === 'foxfire') return { net: createLocalLog('me', { bots: shades.value - 1, day }) } // (the others grow as wisps do)
  return { shades: shades.value, arcade: true }
}

function play(entry) {
  if (entry.mode === 'woods') {
    window.location.href = `/prototype/woods?play=${entry.game.id}` // (the woods keep its scores in the practice journal too)
    return
  }
  key += 1
  cabinet.value = { key, game: entry.game, extra: extraFor(entry.game) }
}

function closeGame() {
  cabinet.value = null
  refresh()
}

function clearPractice() {
  if (!window.confirm('Forget every practice score, keepsake and trace kept by the arcade?')) return
  Object.keys(localStorage)
    .filter((k) => k.endsWith(PRACTICE) || k === 'shadedwoods.bests.arcade' || k === 'shadedwoods.traces.arcade')
    .forEach((k) => localStorage.removeItem(k))
  refresh()
}

watch(journalOpen, (open) => !open && refresh())
onMounted(refresh)
</script>

<template>
  <main class="ar">
    <header class="ar__head">
      <h1>The Arcade</h1>
      <p>
        Every game in the woods, to playtest. Inset-screen games open here; games in the woods open the
        offline woods at the spot (by night, if they need it). Scores, keepsakes and traces here are
        practice ones, kept apart from your real journal.
      </p>
      <div class="ar__tools">
        <label title="For games that change with company">
          Shades present
          <select v-model.number="shades">
            <option v-for="n in 4" :key="n" :value="n">{{ n }}</option>
          </select>
        </label>
        <button type="button" @click="journalOpen = true">Practice journal</button>
        <button type="button" @click="clearPractice">Clear practice</button>
      </div>
    </header>

    <section class="ar__grid">
      <article v-for="entry in cards" :key="entry.game.id" class="ar__card">
        <canvas :ref="(el) => (keepsakes[entry.game.id] = el)" width="72" height="48" class="ar__keepsake" />
        <div class="ar__body">
          <h2><span class="ar__n">{{ entry.n }}</span> {{ entry.game.title }}</h2>
          <p class="ar__where">{{ entry.where }} · {{ entry.when }}</p>
          <p class="ar__kind">
            {{ entry.mode === 'woods' ? 'In the 3D woods' : 'Inset screen' }}<span v-if="entry.together"> · {{ entry.together }}</span>
          </p>
          <p v-if="entries[entry.game.id]?.best" class="ar__best">
            Practice best {{ entry.game.showScore ? entry.game.showScore(entries[entry.game.id].best.score) : entries[entry.game.id].best.score }} · played {{ entries[entry.game.id].plays }}
          </p>
        </div>
        <button type="button" class="ar__play" @click="play(entry)">{{ entry.mode === 'woods' ? 'Go there' : 'Play' }}</button>
      </article>
    </section>

    <Cabinet
      v-if="cabinet"
      :key="cabinet.key"
      :game="cabinet.game"
      place="arcade"
      :day="day"
      :bests="bests"
      :traces="traces"
      :storage="practice"
      :extra="cabinet.extra"
      @close="closeGame"
    />
    <Journal v-if="journalOpen" :games="GAMES.map((e) => ({ ...e.game, where: `${e.where}, ${e.when}.` }))" :day="day" :storage="practice" @close="journalOpen = false" />
  </main>
</template>

<style scoped>
.ar {
  min-height: 100vh;
  padding: 1.5rem 1rem 3rem;
  background: radial-gradient(ellipse at 50% 0%, #1b2236 0%, #0a0d18 70%);
  color: #e9dcc0;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
}
.ar__head {
  max-width: 60rem;
  margin: 0 auto 1rem;
}
.ar__head h1 {
  margin: 0;
  font-weight: normal;
  font-style: italic;
  letter-spacing: 0.08em;
}
.ar__head p {
  margin: 0.3rem 0 0.6rem;
  font-size: 0.9rem;
  color: #b9ad90;
  max-width: 44rem;
}
.ar__tools {
  display: flex;
  gap: 1rem;
  align-items: center;
  flex-wrap: wrap;
  font-size: 0.9rem;
}
.ar__grid {
  max-width: 60rem;
  margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
  gap: 0.8rem;
}
.ar__card {
  display: grid;
  grid-template-columns: 72px 1fr;
  grid-template-rows: 1fr auto;
  gap: 0.4rem 0.8rem;
  padding: 0.7rem 0.8rem;
  border-radius: 3px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #e0cb9a 60%, #c7aa74 100%);
  box-shadow: 0 0 0 2px #5a3d1f inset, 0 0 0 5px #e4d2a6 inset, 0 6px 24px rgba(0, 0, 0, 0.5);
  color: #2b1a10;
}
.ar__keepsake {
  width: 72px;
  height: 48px;
  image-rendering: pixelated;
  background: rgba(90, 61, 31, 0.08);
  border: 1px solid rgba(90, 61, 31, 0.25);
}
.ar__body h2 {
  margin: 0;
  font-size: 1.02rem;
  font-weight: normal;
}
.ar__n {
  display: inline-block;
  min-width: 1.4rem;
  font-style: italic;
  opacity: 0.55;
}
.ar__body p {
  margin: 0.12rem 0;
  font-size: 0.8rem;
}
.ar__where {
  font-style: italic;
  opacity: 0.75;
}
.ar__kind {
  opacity: 0.65;
}
.ar__best {
  color: #6b3f12;
}
.ar__play {
  grid-column: 1 / -1;
  justify-self: end;
}
button,
select {
  padding: 0.3rem 0.7rem;
  border: 1px solid #5a3d1f;
  border-radius: 3px;
  background: rgba(255, 248, 228, 0.7);
  color: #2b1a10;
  font-family: inherit;
  cursor: pointer;
}
.ar__tools button,
.ar__tools select {
  background: rgba(238, 223, 187, 0.9);
}
button:hover {
  background: rgba(255, 248, 228, 0.95);
}
</style>
