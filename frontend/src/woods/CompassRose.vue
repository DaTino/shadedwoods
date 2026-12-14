<template>
  <svg class="cr" viewBox="-32 -32 64 64" role="img" :aria-label="`Facing ${facing}`">
    <circle r="27" class="cr__face" />
    <path d="M 0 -31 L 3.4 -25 L -3.4 -25 Z" class="cr__ahead" />
    <g ref="needle">
      <path d="M 0 -14 L 4 0 L -4 0 Z" class="cr__north" />
      <path d="M 0 14 L 4 0 L -4 0 Z" class="cr__south" />
    </g>
    <text v-for="(letter, i) in LETTERS" :key="letter" :ref="(el) => (letters[i] = el)" class="cr__letter" :class="{ 'cr__letter--n': i === 0 }">{{ letter }}</text>
  </svg>
</template>

<script setup>
// A small compass: the mark at the top is the way you're facing, and the needle swings to north.
// The woods turn it every frame through point(), straight on the SVG, so Vue has nothing to redraw.
import { ref } from 'vue'
import { pointName } from './compass.js'

const LETTERS = ['N', 'E', 'S', 'W']
const RADIUS = 20
const needle = ref(null)
const letters = []
const facing = ref('north')
let shown = null

/** bearing: the way you're facing, in degrees clockwise from north. */
function point(bearing) {
  if (!needle.value || (shown !== null && Math.abs(bearing - shown) < 0.2)) return
  shown = bearing
  needle.value.setAttribute('transform', `rotate(${(-bearing).toFixed(1)})`)
  // the letters go round with the needle, but stay upright to read
  letters.forEach((el, i) => {
    const a = ((i * 90 - bearing) * Math.PI) / 180
    el?.setAttribute('x', (Math.sin(a) * RADIUS).toFixed(1))
    el?.setAttribute('y', (-Math.cos(a) * RADIUS).toFixed(1))
  })
  facing.value = pointName(bearing)
}
defineExpose({ point })
</script>

<style scoped>
.cr {
  width: 4.6rem;
  height: 4.6rem;
  pointer-events: none;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6));
}
.cr__face {
  fill: rgba(6, 8, 24, 0.68);
  stroke: rgba(150, 160, 230, 0.4);
  stroke-width: 1;
}
.cr__ahead {
  fill: #ffe7a8;
}
.cr__north {
  fill: #d8654a;
}
.cr__south {
  fill: #8f95c4;
}
.cr__letter {
  fill: #b9bde6;
  font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  font-size: 9px;
  text-anchor: middle;
  dominant-baseline: central;
}
.cr__letter--n {
  fill: #ffb49c;
  font-weight: bold;
}
</style>
