<script setup>
// Every sound the woods' games make, played the way the games play it, to listen and tune.
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { SOUND_FILES, sound } from '../woods/games/sound.js'
import { STONE_NOTES } from '../woods/games/runebreak.js'

const audio = sound()
const looping = reactive({})
const volume = ref(audio.volume)
const quiet = ref(audio.muted)
const timers = new Set()

function later(fn, ms) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms)
  timers.add(id)
}

function aThrow() {
  audio.play('throw', { volume: 0.5 })
  let t = 350
  let gap = 520
  for (let n = 1; n <= 9; n += 1) {
    later(() => audio.play('skip', { volume: 0.5, rate: 0.9 + Math.min(0.5, n * 0.04) }), t)
    t += gap
    gap *= 0.84
  }
  later(() => audio.play('splash', { volume: 0.55 }), t + 120)
}

function strikes() {
  STONE_NOTES.forEach((rate, i) => later(() => audio.play('strike', { volume: 0.55, rate }), i * 260))
}

function motes() {
  ;[0, 2, 4, 5, 7].forEach((k, i) =>
    audio.chime(392 * 2 ** (k / 12), { volume: 0.06 + (i + 1) * 0.015, duration: 0.5, delay: i * 0.28 })
  )
}

function cleared() {
  ;[1, 5 / 4, 3 / 2].forEach((k, i) => audio.chime(261.6 * k, { volume: 0.07, duration: 1.6, delay: i * 0.12 }))
}

const GROUPS = [
  {
    title: 'Moth to the Lantern',
    where: 'The Left Lantern, after dusk',
    items: [
      { name: 'night', label: 'Night', note: 'Crickets, all through the game', loop: 0.45 },
      { name: 'flame', label: "The lantern's flame", note: 'The fire, sped up and quiet', loop: 0.25 },
      { name: 'flutter', label: 'Wings', note: 'Hold: a wingbeat every third of a second, as when you hold to fly out', hold: true },
      { name: 'leaf', label: 'A leaf knocks you', play: () => audio.play('leaf', { volume: 0.5 }) },
      { name: 'mote', label: 'Gathering motes', note: 'Chimes', play: motes },
      { name: 'burn', label: 'Too near the flame', note: 'The fire, slowed and loud', play: () => audio.play('burn', { volume: 0.8 }) },
    ],
  },
  {
    title: 'Skipping Stones',
    where: 'Any sandy or shingle beach, facing the lake',
    items: [
      { name: 'lapping', label: 'Waves on the shore', loop: 0.4 },
      { name: 'throw', label: 'The throw', play: () => audio.play('throw', { volume: 0.5 }) },
      { name: 'skip', label: 'One skip', play: () => audio.play('skip', { volume: 0.5, rate: 0.9 }) },
      { name: 'splash', label: 'Going under', note: 'Slowed, to sound deeper', play: () => audio.play('splash', { volume: 0.55 }) },
      { name: 'throw-run', label: 'A whole throw', note: 'Throw, nine skips coming quicker, then under', play: aThrow },
    ],
  },
  {
    title: 'Runebreak',
    where: 'The Stone Circle',
    items: [
      { name: 'fire', label: 'The fire', loop: 0.35 },
      { name: 'strike', label: 'The spark strikes a stone', note: 'Each of the seven stones rings its own note', play: strikes },
      { name: 'knock', label: 'Your arc catches the spark', play: () => audio.play('knock', { volume: 0.6 }) },
      { name: 'hiss', label: 'A spark goes out', play: () => audio.play('hiss', { volume: 0.5 }) },
      { name: 'cleared', label: 'Level cleared', note: 'Chimes', play: cleared },
    ],
  },
]

function fileOf(item) {
  return SOUND_FILES[item.name]?.file || (item.name === 'throw-run' ? 'throw · skip · splash' : 'made in code')
}

function toggle(item) {
  audio.wake()
  if (looping[item.name]) {
    audio.stopLoop(item.name)
    looping[item.name] = false
  } else {
    audio.loop(item.name, { volume: item.loop })
    looping[item.name] = true
  }
}

function play(item) {
  audio.wake()
  item.play()
}

let flutterId = null
function flutterStart() {
  audio.wake()
  flutterStop()
  const beat = () => audio.play('flutter', { volume: 0.18, rate: 0.9 + Math.random() * 0.3 })
  beat()
  flutterId = setInterval(beat, 320)
}
function flutterStop() {
  if (flutterId) clearInterval(flutterId)
  flutterId = null
}

function stopAll() {
  audio.stopAll()
  Object.keys(looping).forEach((k) => (looping[k] = false))
  timers.forEach(clearTimeout)
  timers.clear()
  flutterStop()
}

function setVolume() {
  audio.set({ volume: Number(volume.value), muted: quiet.value })
}

onMounted(() => audio.preload(Object.keys(SOUND_FILES)))
onBeforeUnmount(stopAll)
</script>

<template>
  <main class="sc">
    <section class="sc__page">
      <h1>Sound check</h1>
      <p class="sc__intro">
        Every sound the games make, played as the games play them. The recordings are in
        <code>public/sounds</code> (sources in <code>SOURCES.md</code>), and their speed and volume are in
        <code>SOUND_FILES</code> in <code>sound.js</code>.
      </p>
      <div class="sc__controls">
        <label>Volume <input v-model="volume" type="range" min="0" max="1" step="0.05" @input="setVolume" /></label>
        <label><input v-model="quiet" type="checkbox" @change="setVolume" /> Quiet</label>
        <button type="button" @click="stopAll">Stop all</button>
      </div>

      <div v-for="group in GROUPS" :key="group.title" class="sc__group">
        <h2>{{ group.title }} <span>{{ group.where }}</span></h2>
        <div v-for="item in group.items" :key="item.name" class="sc__row">
          <button
            v-if="item.loop"
            type="button"
            :class="{ on: looping[item.name] }"
            @click="toggle(item)"
          >
            {{ looping[item.name] ? 'Stop' : 'Loop' }}
          </button>
          <button
            v-else-if="item.hold"
            type="button"
            @pointerdown="flutterStart"
            @pointerup="flutterStop"
            @pointerleave="flutterStop"
          >
            Hold
          </button>
          <button v-else type="button" @click="play(item)">Play</button>
          <div>
            <div class="sc__label">{{ item.label }}</div>
            <div class="sc__note">
              <span v-if="item.note">{{ item.note }} · </span><code>{{ fileOf(item) }}</code>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.sc {
  min-height: 100vh;
  display: grid;
  place-items: start center;
  padding: 2rem 1rem;
  background: radial-gradient(ellipse at 50% 0%, #1b2236 0%, #0a0d18 70%);
}
.sc__page {
  width: min(40rem, 100%);
  padding: 1.1rem 1.5rem 1.3rem;
  border-radius: 3px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #e0cb9a 60%, #c7aa74 100%);
  box-shadow: 0 0 0 2px #5a3d1f inset, 0 0 0 6px #e4d2a6 inset, 0 10px 40px rgba(0, 0, 0, 0.6);
  color: #2b1a10;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
}
h1 {
  margin: 0;
  font-weight: normal;
  font-style: italic;
  letter-spacing: 0.08em;
}
.sc__intro {
  margin: 0.2rem 0 0.8rem;
  font-size: 0.85rem;
  opacity: 0.75;
}
.sc__controls {
  display: flex;
  gap: 1.2rem;
  align-items: center;
  flex-wrap: wrap;
  font-size: 0.9rem;
}
.sc__group h2 {
  margin: 1.1rem 0 0.3rem;
  font-weight: normal;
  font-size: 1.1rem;
}
.sc__group h2 span {
  font-size: 0.8rem;
  font-style: italic;
  opacity: 0.65;
  margin-left: 0.4rem;
}
.sc__row {
  display: grid;
  grid-template-columns: 4.2rem 1fr;
  gap: 0.8rem;
  align-items: center;
  padding: 0.4rem 0;
  border-top: 1px solid rgba(58, 36, 20, 0.22);
}
.sc__label {
  font-size: 0.95rem;
}
.sc__note {
  font-size: 0.78rem;
  opacity: 0.7;
}
code {
  font-size: 0.74rem;
}
button {
  padding: 0.3rem 0.5rem;
  border: 1px solid #5a3d1f;
  border-radius: 3px;
  background: rgba(255, 248, 228, 0.6);
  color: #2b1a10;
  font-family: inherit;
  cursor: pointer;
  touch-action: none;
}
button:hover {
  background: rgba(255, 248, 228, 0.9);
}
button.on {
  background: #5a3d1f;
  color: #f2e4c2;
}
</style>
