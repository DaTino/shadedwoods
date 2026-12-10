<template>
  <div class="wg" role="status">
    <p class="wg__title">{{ title }}</p>
    <template v-if="end">
      <p class="wg__line">{{ end.message }}</p>
      <p class="wg__score">{{ end.score }}</p>
      <p v-if="end.newBest" class="wg__best">Your best ever. It's in your journal.</p>
      <p v-else-if="end.newToday" class="wg__best">Your best today.</p>
      <p v-if="end.tonight != null" class="wg__tonight">Tonight's best here: {{ end.tonight }}</p>
      <p class="wg__note">{{ note }}</p>
      <p class="wg__hint">{{ again }}</p>
    </template>
    <template v-else>
      <p v-for="(line, i) in lines" :key="i" :class="i === 0 ? 'wg__line' : 'wg__sub'">{{ line }}</p>
      <div v-if="meter != null" class="wg__bar"><span class="wg__fill" :class="{ 'wg__fill--low': meter < 0.25 }" :style="{ width: `${Math.max(0, meter) * 100}%` }" /></div>
      <p class="wg__hint">{{ help }}</p>
    </template>
  </div>
</template>

<script setup>
// The heads-up line for the games played out in the woods (the stars, the leaf boats): what's
// happening, a meter, and how it ended.
defineProps({
  title: { type: String, required: true },
  lines: { type: Array, default: () => [] },
  /** 0–1, or null for none (time left, distance to go). */
  meter: { type: Number, default: null },
  /** {message, score, newBest?, newToday?, tonight?} once a round is over. */
  end: { type: Object, default: null },
  help: { type: String, default: '' },
  note: { type: String, default: '' },
  again: { type: String, default: 'Space to play again · Esc to stop' },
})
</script>

<style scoped>
.wg {
  position: absolute;
  left: 50%;
  bottom: 1.2rem;
  transform: translateX(-50%);
  width: min(24rem, calc(100% - 2rem));
  padding: 0.6rem 0.9rem 0.5rem;
  border-radius: 4px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #dcc595 100%);
  box-shadow: 0 0 0 2px #5a3d1f inset, 0 6px 24px rgba(0, 0, 0, 0.5);
  color: #2b1a10;
  text-align: center;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  pointer-events: none;
}
.wg p {
  margin: 0.1rem 0;
}
.wg__title {
  font-style: italic;
  letter-spacing: 0.08em;
  opacity: 0.75;
  font-size: 0.85rem;
}
.wg__line {
  font-size: 1rem;
}
.wg__sub {
  font-size: 0.85rem;
  opacity: 0.8;
}
.wg__score {
  font-size: 1.6rem;
  letter-spacing: 0.08em;
}
.wg__best {
  color: #7a4a12;
}
.wg__tonight {
  font-size: 0.85rem;
  opacity: 0.75;
}
.wg__note {
  font-size: 0.8rem;
  font-style: italic;
  opacity: 0.7;
  margin-top: 0.3rem !important;
}
.wg__hint {
  font-size: 0.78rem;
  opacity: 0.6;
  margin-top: 0.25rem !important;
}
.wg__bar {
  height: 0.55rem;
  margin: 0.35rem 0;
  border: 1px solid #3a2414;
  background: rgba(58, 36, 20, 0.12);
}
.wg__fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #a3866a, #5a3d1f);
}
.wg__fill--low {
  background: linear-gradient(90deg, #c46a3a, #7a3412);
}
</style>
