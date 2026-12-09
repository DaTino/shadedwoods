/**
 * Shared shading for the 2.5D woods, Doom style: everything is lit by a moonlit ambient plus a
 * few point lights (you, the campfires), then the light diminishes with distance in hard bands
 * until it's gone into the dark. Self-lit pixels (fire, lanterns, spirits) shine through.
 *
 * All colours are handled as-is (display space): textures and shader outputs skip colour
 * management, so the palette lands on screen exactly.
 */
import * as THREE from 'three'
import { PALETTE, rgb01 } from './palette.js'

export const MAX_LIGHTS = 16

export function createUniforms() {
  return {
    uCam: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Color(...rgb01(PALETTE.far)) },
    uAmbient: { value: new THREE.Color(0.86, 0.9, 1.05) },
    uFar: { value: 68 },
    uBands: { value: 7 },
    uTime: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(0.55, 0.6, -0.58).normalize() }, // key light: the Sun, else the Moon
    uKeyStrength: { value: 0.4 },
    uLights: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -999, 0, 0.001)) },
    uLightColors: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Color(0, 0, 0)) },
    // water reflections: the Moon (direction + strength) and up to four lanterns (xyz + strength)
    uReflectDir: { value: new THREE.Vector4(0, -1, 0, 0) },
    uReflectLights: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0)) },
  }
}

export const COMMON = /* glsl */ `
#define MAX_LIGHTS ${MAX_LIGHTS}
uniform vec3 uCam;
uniform vec3 uFog;
uniform vec3 uAmbient;
uniform float uFar;
uniform float uBands;
uniform float uTime;
uniform vec3 uMoonDir;
uniform float uKeyStrength;
uniform vec4 uLights[MAX_LIGHTS];
uniform vec3 uLightColors[MAX_LIGHTS];

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

vec3 lightAt(vec3 p) {
  vec3 light = uAmbient;
  for (int i = 0; i < MAX_LIGHTS; i++) {
    vec4 L = uLights[i];
    float f = clamp(1.0 - distance(L.xyz, p) / L.w, 0.0, 1.0);
    light += uLightColors[i] * f * f;
  }
  return light;
}

// Doom's diminishing light: fade to the dark with distance, in visible steps.
float dimAt(vec3 p) {
  float d = clamp(1.0 - distance(p.xz, uCam.xz) / uFar, 0.0, 1.0);
  return floor(d * uBands + 0.5) / uBands;
}

vec3 shade(vec3 albedo, vec3 p) { return mix(uFog, albedo * lightAt(p), dimAt(p)); }

// Self-lit: carries much further through the dark.
vec3 glowShade(vec3 color, vec3 p) {
  float d = clamp(1.35 - distance(p.xz, uCam.xz) / (uFar * 2.2), 0.0, 1.0);
  return mix(uFog, color, d);
}
`

export const WORLD_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

// The lake: a plane to the horizon, its level rising and falling a hand's breadth, so the water
// laps up and down the beaches.
export const LAKE_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += 0.07 * sin(uTime * 0.7) + 0.035 * sin(uTime * 1.9 + w.x * 0.05 + w.z * 0.04);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

// The floor: slopes turned to the Sun or Moon catch more light, so the hill and hollows read.
export const GROUND_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOrigin;
uniform float uSpan;
varying vec3 vWorld;
void main() {
  vec3 c = texture2D(uMap, (vWorld.xz - uOrigin) / uSpan).rgb;
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  float key = dot(n, normalize(uMoonDir)) - dot(vec3(0.0, 1.0, 0.0), normalize(uMoonDir));
  gl_FragColor = vec4(shade(c * clamp(1.0 + key * 1.6 * uKeyStrength, 0.55, 1.5), vWorld), 1.0);
}
`

// Water: dark, with glints, a broken path of moonlight towards the Moon and warm streaks of
// lantern light, as in the paintings.
export const WATER_FRAG = /* glsl */ `
uniform vec3 uWater;
uniform vec3 uWaterHi;
uniform vec4 uReflectDir;
uniform vec4 uReflectLights[4];
varying vec3 vWorld;
float ripple(vec3 p) {
  return sin(p.x * 3.1 + uTime * 2.2) * sin(p.z * 2.7 - uTime * 1.7) + 0.5 * sin((p.x - p.z) * 5.3 + uTime * 3.1);
}
void main() {
  float s = sin(vWorld.x * 0.9 + uTime * 1.2) * sin(vWorld.z * 1.1 - uTime * 0.8)
          + 0.45 * sin((vWorld.x + vWorld.z) * 2.1 + uTime * 1.9);
  vec3 c = shade(uWater, vWorld);
  if (s > 1.05) c = glowShade(uWaterHi * 0.8, vWorld);
  vec2 toFrag = vWorld.xz - uCam.xz;
  float dist = length(toFrag);
  vec2 f = toFrag / max(dist, 1e-3);
  // the moon glade: along the Moon's bearing, breaking up on the ripples
  if (uReflectDir.w > 0.0) {
    vec2 m = normalize(uReflectDir.xz + 1e-5);
    float off = abs(f.x * m.y - f.y * m.x);
    if (dot(f, m) > 0.0 && off < 0.025 + 0.012 * (1.0 - uReflectDir.y) && ripple(vWorld) > -0.2) {
      c = mix(c, glowShade(uWaterHi * 1.25, vWorld), uReflectDir.w);
    }
  }
  // lantern streaks, between you and the lantern
  for (int i = 0; i < 4; i++) {
    vec4 L = uReflectLights[i];
    if (L.w <= 0.0) continue;
    vec2 toL = L.xz - uCam.xz;
    float lenL = length(toL);
    vec2 dirL = toL / max(lenL, 1e-3);
    float along = dot(toFrag, dirL);
    float off = abs(toFrag.x * dirL.y - toFrag.y * dirL.x);
    if (along > 0.0 && along < lenL + 1.5 && off < 0.25 + along * 0.02 && ripple(vWorld * 1.3) > 0.0) {
      c = mix(c, glowShade(vec3(1.0, 0.78, 0.45), vWorld), L.w);
    }
  }
  gl_FragColor = vec4(c, 1.0);
}
`

// Small moving lights and drifting things around the clearings: fireflies, sparks, motes,
// will-o'-wisps (self-lit) and falling leaves (lit by the world). All motion is in the shader.
export const PARTICLE_VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform vec3 uCenter;
uniform float uRadius;
uniform vec2 uHeight;
uniform float uMotion; // 0 drift, 1 rise, 2 fall
uniform float uSize;
varying float vBlink;
varying float vSeed;
varying vec3 vWorld;
void main() {
  float t = uTime;
  vec3 p;
  if (uMotion < 0.5) {
    float ang = aSeed.x * 6.2832 + sin(t * 0.2 + aSeed.y * 10.0) * 0.7;
    float r = sqrt(aSeed.y) * uRadius;
    p = uCenter + vec3(cos(ang) * r, mix(uHeight.x, uHeight.y, aSeed.z) + sin(t * 0.9 + aSeed.x * 20.0) * 0.4, sin(ang) * r);
  } else if (uMotion < 1.5) {
    float cyc = fract(aSeed.z + t * (0.07 + aSeed.x * 0.09));
    float ang = aSeed.x * 6.2832 + t * 0.4;
    float r = sqrt(aSeed.y) * uRadius * (0.35 + cyc);
    p = uCenter + vec3(cos(ang) * r, mix(uHeight.x, uHeight.y, cyc), sin(ang) * r);
  } else {
    float cyc = fract(aSeed.z + t * (0.04 + aSeed.x * 0.05));
    float ang = aSeed.x * 6.2832;
    float r = sqrt(aSeed.y) * uRadius;
    p = uCenter + vec3(cos(ang) * r + sin(t * 1.3 + aSeed.y * 30.0) * 0.7, mix(uHeight.y, uHeight.x, cyc), sin(ang) * r + cos(t * 1.1 + aSeed.z * 30.0) * 0.7);
  }
  vWorld = p;
  vSeed = aSeed.y;
  vBlink = sin(t * 1.7 + aSeed.x * 40.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uSize * 14.0 / -mv.z, 1.0, uSize);
  gl_Position = projectionMatrix * mv;
}
`

export const PARTICLE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGlow;
uniform float uBlink;
varying float vBlink;
varying float vSeed;
varying vec3 vWorld;
void main() {
  if (uBlink > 0.5 && vBlink < 0.3) discard;
  vec3 c = uColor * (0.75 + 0.5 * vSeed);
  gl_FragColor = vec4(uGlow > 0.5 ? glowShade(c, vWorld) : shade(c, vWorld), 1.0);
}
`

// Flat-shaded props (bridges, stepping stones): faces turned to the moon are a little brighter.
export const SOLID_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec3 vWorld;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(n, uCam - vWorld) < 0.0) n = -n;
  float lambert = 0.55 + 0.45 * max(dot(n, uMoonDir), 0.0);
  gl_FragColor = vec4(shade(uColor * lambert, vWorld), 1.0);
}
`

// Billboards that turn to face you around the vertical axis only (the camera never pitches).
export const BILLBOARD_VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec2 iSize;
attribute vec4 iUv;   // u0, vTop, u1, vBottom
attribute vec4 iTint; // rgb multiplier, a = opacity (dithered)
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vTint;
void main() {
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  vec3 world = iPos + right * position.x * iSize.x + vec3(0.0, position.y * iSize.y, 0.0);
  vUv = vec2(mix(iUv.x, iUv.z, uv.x), mix(iUv.w, iUv.y, uv.y));
  vWorld = world;
  vTint = iTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`

export const BILLBOARD_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vTint;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < 0.5) discard;
  if (vTint.a < 0.999 && vTint.a <= bayer4(gl_FragCoord.xy)) discard; // screen-door fade
  // anything within arm's reach dissolves rather than filling the screen
  float reach = clamp((distance(vWorld.xz, uCam.xz) - 0.8) / 1.5, 0.0, 1.0);
  if (reach < 0.999 && reach <= bayer4(gl_FragCoord.xy + 1.0)) discard;
  vec3 c = t.rgb * vTint.rgb;
  gl_FragColor = vec4(t.a < 0.9 ? glowShade(c, vWorld) : shade(c, vWorld), 1.0);
}
`

// Mist: the same billboards, but softly blended rather than dithered (a coarse screen-door
// pattern reads as a checkerboard at this resolution), thinning out as you walk into it.
export const MIST_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vTint;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < 0.5) discard;
  float reach = clamp((distance(vWorld.xz, uCam.xz) - 1.5) / 5.0, 0.0, 1.0);
  float a = vTint.a * reach;
  if (a < 0.02) discard;
  gl_FragColor = vec4(shade(t.rgb * vTint.rgb, vWorld), a);
}
`

export const FIREFLY_VERT = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uPointScale;
varying float vBlink;
varying vec3 vWorld;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.35 + aPhase * 7.0) * 0.8;
  p.z += cos(uTime * 0.3 + aPhase * 5.0) * 0.8;
  p.y += sin(uTime * 0.9 + aPhase * 11.0) * 0.35;
  vWorld = p;
  vBlink = sin(uTime * 1.6 + aPhase * 30.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uPointScale / -mv.z, 1.0, 3.0);
  gl_Position = projectionMatrix * mv;
}
`

export const FIREFLY_FRAG = /* glsl */ `
uniform vec3 uFirefly;
varying float vBlink;
varying vec3 vWorld;
void main() {
  if (vBlink < 0.35) discard;
  gl_FragColor = vec4(glowShade(uFirefly, vWorld), 1.0);
}
`

// Upscale the low-resolution frame with hard pixels; optional ordered dither to a smaller palette.
export const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export const POST_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uLowRes;
uniform float uDither;
uniform float uLevels;
varying vec2 vUv;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec2 px = floor(vUv * uLowRes);
  vec3 c = texture2D(tScene, (px + 0.5) / uLowRes).rgb;
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.9; // vignette
  if (uDither > 0.5) {
    c += (bayer4(px) - 0.5) / uLevels;
    c = floor(c * uLevels + 0.5) / uLevels;
  }
  gl_FragColor = vec4(c, 1.0);
}
`
