<template>
  <div class="gi" :class="{ 'gi--woods': woods }" role="dialog" :aria-label="`${title}: how to play`" @pointerdown.stop="emit('start')">
    <p class="gi__title">{{ title }}</p>
    <ul class="gi__controls">
      <li v-for="(line, i) in lines" :key="i">{{ line }}</li>
    </ul>
    <button type="button" class="gi__start" @pointerdown.stop="emit('start')">Begin <kbd>Space</kbd></button>
    <p class="gi__leave">or click anywhere · Esc to leave</p>
  </div>
</template>

<script setup>
// A game's title screen: what it is, and how to play it, over the game itself (seen faintly behind),
// until you click or press Space. The parent handles the keys; this just shows the card.
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  /** The game's help line: controls separated by ' · '. */
  help: { type: String, default: '' },
  /** Over the 3D woods, rather than over a game's own screen. */
  woods: { type: Boolean, default: false },
})
const emit = defineEmits(['start'])

/** One control per line, capitalised; leaving is said once, at the bottom. */
const lines = computed(() =>
  props.help
    .split(' · ')
    .map((l) => l.trim())
    .filter((l) => l && !/^esc\b/i.test(l))
    .map((l) => l[0].toUpperCase() + l.slice(1)),
)
</script>

<style scoped>
.gi {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 0.45rem;
  padding: 1rem 1.4rem;
  text-align: center;
  background: rgba(8, 8, 14, 0.66); /* the game shows through, faintly */
  color: #e9dcc0;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  cursor: pointer;
  z-index: 2;
}
.gi--woods {
  position: fixed;
  inset: auto;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(30rem, calc(100vw - 2rem));
  padding: 1.4rem 1.6rem 1.2rem;
  border-radius: 4px;
  box-shadow:
    0 0 0 1px rgba(233, 220, 192, 0.25) inset,
    0 10px 40px rgba(0, 0, 0, 0.5);
  z-index: 25;
}
.gi p {
  margin: 0;
}
.gi__title {
  font-size: 1.35rem;
  letter-spacing: 0.06em;
  color: #ffe7a8;
}
.gi__controls {
  display: grid;
  gap: 0.25rem;
  margin: 0.2rem 0 0.4rem;
  padding: 0;
  list-style: none;
  font-size: 0.95rem;
  line-height: 1.35;
  max-width: 26rem;
}
.gi__controls li::before {
  content: '· ';
  color: #b9ad90;
}
.gi__start {
  margin-top: 0.2rem;
  padding: 0.35rem 1rem;
  border: 1px solid #c8b080;
  border-radius: 3px;
  background: rgba(233, 220, 192, 0.12);
  color: #ffe7a8;
  font: inherit;
  font-size: 1rem;
  cursor: pointer;
}
.gi__start:hover,
.gi__start:focus-visible {
  background: rgba(233, 220, 192, 0.22);
}
.gi__start kbd {
  margin-left: 0.3rem;
  padding: 0 0.3rem;
  border: 1px solid rgba(233, 220, 192, 0.4);
  border-radius: 2px;
  font-size: 0.75rem;
  font-family: inherit;
  color: #cdbf9f;
}
.gi__leave {
  font-size: 0.8rem;
  color: #8f8470;
}
</style>
