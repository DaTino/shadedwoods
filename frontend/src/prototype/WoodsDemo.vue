<template>
  <TwilightWoods
    :seed="seed"
    :landing="landing"
    :spawn="visit"
    :clearings="clearings"
    :visit="visit"
    :make-company="makeCompany"
    :my-name="myName"
    :play="play"
    :practice="!!play"
    remember="demo"
    demo
    @regrow="regrow"
  />
</template>

<script setup>
// The woods offline, with simulated spirits: try any seed without a server or an account.
import { computed, ref } from 'vue'
import TwilightWoods from '../woods/TwilightWoods.vue'
import { createDemoCompany } from '../woods/company.js'
import { CLEARING_POOL, clearingsFor } from '../woods/map/rooms.js'

const query = new URLSearchParams(window.location.search)
const seed = ref(query.get('seed') || new Date().toISOString().slice(0, 10))
const play = query.get('play') // from the arcade: carry you to that game's spot
// ?visit=clearing_14: start in that clearing (put into the day's nine if it isn't), at midnight
const visit = CLEARING_POOL.some((r) => r.id === query.get('visit')) ? query.get('visit') : null
const clearings = computed(() => {
  if (!visit) return null
  const today = clearingsFor(seed.value)
  return today.some((r) => r.id === visit) ? today : today.map((r, i) => (i === 4 ? CLEARING_POOL.find((p) => p.id === visit) : r))
})
const adjectives = ['Pale', 'Ash', 'Dim', 'Quiet', 'Faint', 'Misty', 'Gloam', 'Still', 'Wan', 'Hushed']
const nouns = ['Moth', 'Wren', 'Owl', 'Hare', 'Heron', 'Lantern', 'Ember', 'Reed', 'Wisp', 'Candle']
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const myName = `${pick(adjectives)} ${pick(nouns)}`
const landing = Math.random() * Math.PI * 2 // you arrive by boat, somewhere round the island

const makeCompany = (world) => createDemoCompany(world, seed.value)

function regrow(next) {
  seed.value = next
  const url = new URL(window.location.href)
  url.searchParams.set('seed', next)
  window.history.replaceState(null, '', url)
}
</script>
