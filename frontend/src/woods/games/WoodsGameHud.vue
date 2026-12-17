<template>
  <div class="wg" role="status">
    <p class="wg__title">{{ title }}</p>
    <template v-if="end">
      <p class="wg__line">{{ end.message }}</p>
      <template v-if="!end.quiet">
        <p class="wg__score">{{ end.score }}</p>
        <p v-if="end.newBest" class="wg__best">Your best ever. It's in your journal.</p>
        <p v-else-if="end.newToday" class="wg__best">Your best today.</p>
        <p v-if="end.tonight != null" class="wg__tonight">Tonight's best here: {{ end.tonight }}</p>
      </template>
      <p v-else-if="end.kept" class="wg__best">{{ end.kept }}</p>
      <p class="wg__note">{{ note }}</p>
      <p class="wg__hint">{{ end.again ?? again }}</p>
    </template>
    <template v-else>
      <p v-for="(line, i) in lines" :key="i" :class="i === 0 ? 'wg__line' : 'wg__sub'">{{ line }}</p>
      <div v-if="lean != null" class="wg__lean" aria-hidden="true"><span class="wg__lean-mark" :class="{ 'wg__lean-mark--far': Math.abs(lean) > 0.6 }" :style="{ left: `${50 + Math.max(-1, Math.min(1, lean)) * 50}%` }" /></div>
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
  /** −1 (tipping left) … 1 (tipping right), or null for none: your balance (on a stepping stone). */
  lean: { type: Number, default: null },
  /** {message, score, newBest?, newToday?, tonight?} once a round is over (quiet: no score or bests; kept: a line instead). */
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
.wg__lean {
  position: relative;
  height: 0.45rem;
  margin: 0.3rem auto 0.1rem;
  width: 70%;
  border-radius: 3px;
  background: linear-gradient(90deg, rgba(122, 52, 20, 0.35), rgba(90, 61, 31, 0.12) 30%, rgba(90, 61, 31, 0.12) 70%, rgba(122, 52, 20, 0.35));
  box-shadow: 0 0 0 1px #5a3d1f inset;
}
.wg__lean::before {
  content: '';
  position: absolute;
  left: 50%;
  top: -2px;
  bottom: -2px;
  width: 1px;
  background: #5a3d1f;
}
.wg__lean-mark {
  position: absolute;
  top: -3px;
  width: 0.5rem;
  height: calc(100% + 6px);
  margin-left: -0.25rem;
  border-radius: 2px;
  background: #2b1a10;
}
.wg__lean-mark--far {
  background: #9a2a12;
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
