/**
 * Sound for the woods' games: natural recordings from public/sounds (sources and licences in
 * public/sounds/SOURCES.md), plus two very simple sounds made in code (a soft chime, and an ember's
 * hiss). Silent if a file is missing, or until the browser allows sound (after the first key or tap).
 */

/**
 * Logical name -> a recording in public/sounds, and how to play it by default: rate, volume, and
 * slice ([offset, length] in seconds, to play only part of it). One recording can serve more than
 * once: the campfire, sped up and quiet, is also the lantern's small flame.
 */
export const SOUND_FILES = {
  night: { file: 'night-crickets.mp3', volume: 2 }, // a still night: crickets (a quiet recording)
  fire: { file: 'fire-crackle.ogg' }, // a fire, crackling
  flame: { file: 'fire-crackle.ogg', rate: 1.35, volume: 0.6 }, // the lantern's small flame
  burn: { file: 'fire-crackle.ogg', rate: 0.75, volume: 1.4 }, // a flame flaring up
  flutter: { file: 'wings-flap.ogg', slice: [0, 0.55], rate: 2.2, volume: 0.5 }, // one beat of big wings, sped up
  leaf: { file: 'leaf-rustle.flac' }, // a dry leaf brushing past
  throw: { file: 'throw-swish.wav', volume: 0.5 }, // a stone leaving the hand
  skip: { file: 'water-skip.flac' }, // a stone kissing the water
  splash: { file: 'water-plop.flac', rate: 0.55, volume: 1.2 }, // a stone going under (slowed, deeper)
  lapping: { file: 'lake-lapping.mp3', volume: 0.6 }, // small waves on a shore
  strike: { file: 'stone-strike.ogg', volume: 0.8 }, // stone on stone
  knock: { file: 'wood-knock.ogg', volume: 0.7 }, // a soft knock on wood (a lantern catching the spark)
  bell: { file: 'bell-strike.wav', volume: 0.9 }, // one tubular bell struck (middle C), pitched for each bell of the carillon
}
// Made in code (very simple): 'hiss', an ember going out.
const LOOPED = new Set(['night', 'fire', 'flame', 'lapping'])
const loopEnds = new WeakMap() // buffer -> where its loop wraps (seconds), after the crossfade

const SETTINGS_KEY = 'shadedwoods.sound'

function loadSettings() {
  try {
    return { volume: 0.7, muted: false, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { volume: 0.7, muted: false }
  }
}

export function createSound() {
  const settings = loadSettings()
  let ctx = null
  let master = null
  const buffers = new Map() // name -> AudioBuffer | null (missing) | Promise
  const loops = new Map() // name -> {source, gain}

  /** Make (or wake) the audio context. Call from a key or tap handler the first time. */
  function wake() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = settings.muted ? 0 : settings.volume
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }

  function load(name) {
    if (buffers.has(name)) return buffers.get(name)
    const spec = SOUND_FILES[name]
    if (!spec || !wake()) {
      buffers.set(name, null)
      return null
    }
    const pending = fetch(`/sounds/${spec.file}`)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('missing'))))
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        if (LOOPED.has(name) && !loopEnds.has(buffer)) loopEnds.set(buffer, crossfadeEnds(buffer))
        buffers.set(name, buffer)
        return buffer
      })
      .catch(() => {
        buffers.set(name, null) // no file (yet): stay quiet
        return null
      })
    buffers.set(name, pending)
    return pending
  }

  function voice(buffer, { volume = 1, rate = 1, pan = 0, loop = false }) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    if (loop && loopEnds.has(buffer)) {
      source.loopStart = 0
      source.loopEnd = loopEnds.get(buffer)
    }
    source.playbackRate.value = rate
    const gain = ctx.createGain()
    gain.gain.value = volume
    let tail = gain
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, pan))
      gain.connect(panner)
      tail = panner
    }
    source.connect(gain)
    tail.connect(master)
    return { source, gain }
  }

  return {
    wake,

    /** Start loading these now, so they're ready when wanted. */
    preload(names) {
      names.forEach((n) => load(n))
    },

    /** Play a recording once. options: {volume, rate, pan}. Quietly skipped if it isn't loaded yet. */
    play(name, options = {}) {
      if (name === 'hiss') return this.hiss(options)
      const buffer = buffers.get(name)
      if (!ctx || !(buffer instanceof AudioBuffer)) {
        load(name)
        return
      }
      const opts = withDefaults(name, options)
      const v = voice(buffer, opts)
      const at = ctx.currentTime + (opts.delay || 0) // (delay: seconds from now)
      if (opts.slice) v.source.start(at, opts.slice[0], opts.slice[1])
      else v.source.start(at)
    },

    /** An ember going out: a short breath of filtered noise, made in code. */
    hiss({ volume = 0.5 } = {}) {
      if (!wake()) return
      const length = Math.floor(ctx.sampleRate * 0.6)
      const noise = ctx.createBuffer(1, length, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
      const source = ctx.createBufferSource()
      source.buffer = noise
      const filter = ctx.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 2400
      const gain = ctx.createGain()
      gain.gain.value = volume * 0.35
      source.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      source.start()
    },

    /** Keep a recording playing (ambience). Calling again just changes its volume. */
    async loop(name, { volume = 1 } = {}) {
      const running = loops.get(name)
      if (running) {
        running.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.3)
        return
      }
      loops.set(name, { pending: true })
      const buffer = await load(name)
      if (!loops.get(name)?.pending) return // stopped while loading
      if (!(buffer instanceof AudioBuffer)) {
        loops.delete(name)
        return
      }
      const opts = withDefaults(name, { volume })
      const v = voice(buffer, { ...opts, volume: 0, loop: true })
      v.gain.gain.setTargetAtTime(opts.volume, ctx.currentTime, 0.4)
      // start somewhere inside the loop (not in the crossfaded tail past where it wraps)
      v.source.start(0, Math.random() * (loopEnds.get(buffer) ?? buffer.duration))
      loops.set(name, v)
    },

    stopLoop(name, fade = 0.5) {
      const v = loops.get(name)
      loops.delete(name)
      if (!v || v.pending || !ctx) return
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3)
      v.source.stop(ctx.currentTime + fade)
    },

    stopAll() {
      ;[...loops.keys()].forEach((n) => this.stopLoop(n, 0.3))
    },

    /** A soft chime, made in code: freq in Hz. */
    chime(freq, { volume = 0.12, duration = 0.6, delay = 0 } = {}) {
      if (!wake()) return
      const t = ctx.currentTime + delay
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(volume, t + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      osc.connect(gain)
      gain.connect(master)
      osc.start(t)
      osc.stop(t + duration + 0.05)
    },

    /**
     * A soft tone sliding through freqs (Hz) over duration seconds, made in code: a far-off howl or
     * a bell's hum, kept very simple.
     */
    glide(freqs, { volume = 0.1, duration = 1, delay = 0 } = {}) {
      if (!wake() || !freqs.length) return
      const t = ctx.currentTime + delay
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freqs[0], t)
      freqs.forEach((f, i) => i && osc.frequency.linearRampToValueAtTime(f, t + (duration * i) / (freqs.length - 1)))
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.25, duration / 4))
      gain.gain.setValueAtTime(volume, t + duration * 0.75)
      gain.gain.linearRampToValueAtTime(0, t + duration)
      osc.connect(gain)
      gain.connect(master)
      osc.start(t)
      osc.stop(t + duration + 0.05)
    },

    get volume() {
      return settings.volume
    },
    get muted() {
      return settings.muted
    },
    set(next) {
      Object.assign(settings, next)
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
      } catch {
        // fine: it just won't be remembered
      }
      if (master) master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, ctx.currentTime, 0.05)
    },
  }
}

function withDefaults(name, { volume = 1, rate = 1, pan = 0 } = {}) {
  const spec = SOUND_FILES[name] || {}
  return { volume: volume * (spec.volume ?? 1), rate: rate * (spec.rate ?? 1), pan, slice: spec.slice }
}

/**
 * Blend a loop's last moments into its first, and end the loop where that tail begins: playback
 * then runs on from just before the tail straight into a start that begins as that tail. Returns
 * where the loop should wrap (seconds).
 */
function crossfadeEnds(buffer, seconds = 0.4) {
  const n = Math.min(Math.floor(buffer.sampleRate * seconds), Math.floor(buffer.length / 4))
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const d = buffer.getChannelData(ch)
    for (let i = 0; i < n; i += 1) {
      const k = i / n
      d[i] = d[i] * k + d[d.length - n + i] * (1 - k)
    }
  }
  return (buffer.length - n) / buffer.sampleRate
}

/** One for the whole page. */
let shared = null
export function sound() {
  if (!shared) shared = createSound()
  return shared
}
