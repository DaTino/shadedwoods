<template>
  <div class="sk" role="status">
    <template v-if="hud.phase === 'power'">
      <p class="sk__step">Power</p>
      <div class="sk__bar"><span class="sk__fill" :style="{ width: `${hud.power * 100}%` }" /></div>
    </template>
    <template v-else-if="hud.phase === 'tilt'">
      <p class="sk__step">Tilt <span class="sk__hint">(flat-ish is best)</span></p>
      <svg class="sk__tilt" viewBox="-60 -30 120 44" aria-hidden="true">
        <line x1="-55" y1="8" x2="55" y2="8" class="sk__water" />
        <g :transform="`rotate(${-20})`"><line x1="-40" y1="0" x2="40" y2="0" class="sk__guide" /></g>
        <g :transform="`rotate(${-hud.tilt})`"><ellipse cx="0" cy="0" rx="26" ry="6" class="sk__stone" /></g>
      </svg>
    </template>
    <template v-else-if="hud.phase === 'spin'">
      <p class="sk__step">Spin: tap, tap, tap!</p>
      <p class="sk__dots"><span v-for="i in 7" :key="i" :class="{ on: i <= hud.taps }" /></p>
    </template>
    <template v-else-if="hud.phase === 'flight'">
      <p class="sk__count">{{ hud.skips }}</p>
      <p v-if="hud.bonus" class="sk__bonus">{{ hud.bonus }}</p>
    </template>
    <template v-else-if="hud.phase === 'result'">
      <p class="sk__count">{{ hud.skips }} skip{{ hud.skips === 1 ? '' : 's' }}</p>
      <p v-if="hud.message" class="sk__msg">{{ hud.message }}</p>
      <p v-if="hud.bonus" class="sk__bonus">{{ hud.bonus }} · score {{ hud.score }}</p>
      <p class="sk__bests">
        <span v-if="hud.newBest">Your best ever. </span><span v-else-if="hud.newToday">Your best today. </span>
        <span v-if="hud.tonight != null">Tonight's best on this beach: {{ hud.tonight }}</span>
      </p>
      <p class="sk__note">{{ note }}</p>
    </template>
    <p class="sk__help">Space or tap to {{ hud.phase === 'result' ? 'throw again' : 'set' }} · Esc or walk away to stop</p>
  </div>
</template>

<script setup>
defineProps({
  hud: { type: Object, required: true },
  note: { type: String, default: '' },
})
</script>

<style scoped>
.sk {
  position: absolute;
  left: 50%;
  bottom: 1.2rem;
  transform: translateX(-50%);
  width: min(22rem, calc(100% - 2rem));
  padding: 0.6rem 0.9rem 0.5rem;
  border-radius: 4px;
  background: radial-gradient(ellipse at 40% 30%, #eedfbb 0%, #dcc595 100%);
  box-shadow: 0 0 0 2px #5a3d1f inset, 0 6px 24px rgba(0, 0, 0, 0.5);
  color: #2b1a10;
  text-align: center;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  pointer-events: none;
}
.sk p {
  margin: 0.1rem 0;
}
.sk__step {
  font-style: italic;
  letter-spacing: 0.06em;
}
.sk__hint {
  font-size: 0.8rem;
  opacity: 0.7;
}
.sk__bar {
  height: 0.7rem;
  margin: 0.35rem 0;
  border: 1px solid #3a2414;
  background: rgba(58, 36, 20, 0.12);
}
.sk__fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #a3866a, #5a3d1f);
}
.sk__tilt {
  width: 12rem;
  height: 4.4rem;
}
.sk__water {
  stroke: #4a6884;
  stroke-width: 1.5;
  stroke-dasharray: 6 3;
}
.sk__guide {
  stroke: rgba(43, 26, 16, 0.35);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}
.sk__stone {
  fill: #6a7397;
  stroke: #2b1a10;
  stroke-width: 1.5;
}
.sk__dots {
  display: flex;
  gap: 0.3rem;
  justify-content: center;
}
.sk__dots span {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  border: 1px solid #3a2414;
}
.sk__dots span.on {
  background: #3a2414;
}
.sk__count {
  font-size: 1.8rem;
  letter-spacing: 0.08em;
}
.sk__msg,
.sk__bonus {
  font-style: italic;
  font-size: 0.9rem;
}
.sk__bests {
  font-size: 0.82rem;
}
.sk__note {
  font-size: 0.78rem;
  font-style: italic;
  opacity: 0.7;
}
.sk__help {
  margin-top: 0.3rem !important;
  font-size: 0.74rem;
  font-style: italic;
  opacity: 0.6;
}
</style>
