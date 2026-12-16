/**
 * Rel-Fi sound effects.
 *
 * All synthesised — no audio files. Each effect is layered (transient + body +
 * tail), sent through the shared reverb, and slightly randomised each time so
 * repeated taps never sound like a machine gun sample.
 *
 * Names are kept stable because screens call `sfx.x()` directly; a few new
 * ones were added for joins, reveals and the end of a game.
 */

import { ensureEngine, midiToFreq } from './engine'

export { unlockAudio, isAudioUnlocked } from './engine'
import type { AudioEngine } from './engine'

type Wave = OscillatorType

function engine(): AudioEngine | null {
  return ensureEngine()
}

/** Recorded crowd cheer and clapping for the correct-reveal moment. */
const CHEER_URL = '/audio/crowd-cheer.mp3'
let cheerClip: HTMLAudioElement | null = null
let cheerSeq = 0

/**
 * Plays the recorded cheer. If the browser cannot play the file, falls back to
 * the synthesised crowd so a correct reveal is never silent.
 */
function playRecordedCheer(volume = 0.82) {
  if (typeof Audio === 'undefined') return
  if (!cheerClip) {
    cheerClip = new Audio(CHEER_URL)
    cheerClip.preload = 'auto'
  }
  const clip = cheerClip
  const seq = ++cheerSeq
  clip.volume = volume
  try {
    clip.currentTime = 0
  } catch {
    // The clip may not be ready yet.
  }
  const played = clip.play()
  if (played && typeof played.catch === 'function') {
    played.catch(() => {
      if (seq !== cheerSeq) return
      const e = engine()
      if (e) crowd(e, 0, 2.4, 0.09)
    })
  }
}

function sendReverb(e: AudioEngine, node: AudioNode, amount: number) {
  const send = e.ctx.createGain()
  send.gain.value = amount
  node.connect(send).connect(e.reverbIn)
}

/** A single shaped oscillator hit. */
function tone(
  e: AudioEngine,
  opts: {
    freq: number
    at?: number
    dur?: number
    type?: Wave
    gain?: number
    attack?: number
    glideTo?: number
    glideDur?: number
    detune?: number
    reverb?: number
    filter?: number
  }
) {
  const ctx = e.ctx
  const t = ctx.currentTime + (opts.at ?? 0)
  const dur = opts.dur ?? 0.2
  const osc = ctx.createOscillator()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(opts.freq, t)
  if (opts.glideTo) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.glideTo),
      t + (opts.glideDur ?? dur)
    )
  }
  if (opts.detune) osc.detune.value = opts.detune

  const g = ctx.createGain()
  const peak = opts.gain ?? 0.12
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + (opts.attack ?? 0.006))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  let tail: AudioNode = g
  if (opts.filter) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = opts.filter
    g.connect(f)
    tail = f
  }
  tail.connect(e.sfxBus)
  if (opts.reverb) sendReverb(e, tail, opts.reverb)
  osc.connect(g)
  osc.start(t)
  osc.stop(t + dur + 0.05)
}

/** Filtered noise burst — used for impacts, whooshes and lock clicks. */
function noise(
  e: AudioEngine,
  opts: {
    at?: number
    dur?: number
    gain?: number
    type?: BiquadFilterType
    from?: number
    to?: number
    q?: number
    reverb?: number
  } = {}
) {
  const ctx = e.ctx
  const t = ctx.currentTime + (opts.at ?? 0)
  const dur = opts.dur ?? 0.15
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < len; i++) {
    const decay = 1 - i / len
    data[i] = (Math.random() * 2 - 1) * decay * decay
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = 0.9 + Math.random() * 0.2

  const filter = ctx.createBiquadFilter()
  filter.type = opts.type ?? 'bandpass'
  filter.Q.value = opts.q ?? 1.1
  filter.frequency.setValueAtTime(opts.from ?? 1200, t)
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t + dur)

  const g = ctx.createGain()
  g.gain.setValueAtTime(opts.gain ?? 0.07, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  src.connect(filter).connect(g).connect(e.sfxBus)
  if (opts.reverb) sendReverb(e, g, opts.reverb)
  src.start(t)
  src.stop(t + dur)
}

/** Crowd roar with scattered claps, for the winner's moment. */
function crowd(e: AudioEngine, at = 0, dur = 2.8, gain = 0.1) {
  const ctx = e.ctx
  const t = ctx.currentTime + at
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buffer = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer

  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 900
  band.Q.value = 0.55

  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.45)
  g.gain.linearRampToValueAtTime(gain * 0.75, t + dur * 0.65)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  src.connect(band).connect(g).connect(e.sfxBus)
  sendReverb(e, g, 0.35)
  src.start(t)
  src.stop(t + dur)

  // Individual claps so the roar reads as a crowd, not just noise.
  for (let i = 0; i < 20; i++) {
    noise(e, {
      at: at + 0.08 + Math.random() * (dur - 0.4),
      dur: 0.04 + Math.random() * 0.04,
      gain: 0.012 + Math.random() * 0.02,
      type: 'bandpass',
      from: 1800 + Math.random() * 2200,
      q: 2.2,
    })
  }
}

/** Bell-like partial stack for rewards and reveals. */
function bell(e: AudioEngine, midi: number, at: number, gain = 0.09, dur = 1.1) {
  const base = midiToFreq(midi)
  tone(e, { freq: base, at, dur, type: 'triangle', gain, reverb: 0.35, filter: 5200 })
  tone(e, { freq: base * 2.01, at: at + 0.004, dur: dur * 0.7, type: 'sine', gain: gain * 0.5 })
  tone(e, { freq: base * 3.02, at: at + 0.008, dur: dur * 0.4, type: 'sine', gain: gain * 0.22 })
}

const jitter = (amount: number) => (Math.random() * 2 - 1) * amount

export const sfx = {
  /** Generic UI click — used on buttons that don't need more weight. */
  click() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 880 + jitter(30), dur: 0.05, type: 'triangle', gain: 0.05 })
    noise(e, { dur: 0.03, gain: 0.02, from: 3200, q: 0.8 })
  },

  hover() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 1180 + jitter(60), dur: 0.035, type: 'sine', gain: 0.022 })
  },

  select() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 520, dur: 0.07, type: 'triangle', gain: 0.07, filter: 3200 })
    tone(e, { freq: 780, at: 0.03, dur: 0.09, type: 'sine', gain: 0.05 })
  },

  /** Heavy mechanical lock: click transient, body thud, metallic tail. */
  lock() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.06, gain: 0.1, type: 'highpass', from: 2400 })
    tone(e, { freq: 180, glideTo: 70, glideDur: 0.14, dur: 0.18, type: 'square', gain: 0.1, filter: 900 })
    tone(e, { freq: 96, glideTo: 58, dur: 0.26, type: 'sine', gain: 0.17 })
    tone(e, { freq: 1240, at: 0.02, dur: 0.2, type: 'triangle', gain: 0.025, reverb: 0.2 })
  },

  tick() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 1600 + jitter(80), dur: 0.025, type: 'square', gain: 0.035, filter: 6000 })
  },

  heartbeat() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 78, glideTo: 52, dur: 0.16, type: 'sine', gain: 0.2 })
    tone(e, { freq: 62, glideTo: 44, at: 0.15, dur: 0.2, type: 'sine', gain: 0.14 })
  },

  /** Rising swell + chime when the correct mapping is revealed. */
  reveal() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.7, gain: 0.05, type: 'bandpass', from: 300, to: 4200, q: 0.8, reverb: 0.4 })
    ;[60, 64, 67, 72].forEach((m, i) => bell(e, m, 0.22 + i * 0.09, 0.075))
    tone(e, { freq: 55, dur: 0.9, type: 'sine', gain: 0.16 })
  },

  tokenSmall() {
    const e = engine()
    if (!e) return
    bell(e, 84, 0, 0.055, 0.5)
    bell(e, 88, 0.06, 0.045, 0.45)
  },

  tokenBig() {
    const e = engine()
    if (!e) return
    ;[72, 76, 79, 84, 88].forEach((m, i) => bell(e, m, i * 0.07, 0.07, 0.9))
    tone(e, { freq: 48, dur: 0.6, type: 'sine', gain: 0.12 })
  },

  correct() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 660, dur: 0.1, type: 'triangle', gain: 0.07 })
    tone(e, { freq: 990, at: 0.08, dur: 0.18, type: 'triangle', gain: 0.06, reverb: 0.2 })
  },

  wrong() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 260, glideTo: 150, dur: 0.22, type: 'sawtooth', gain: 0.06, filter: 900 })
    noise(e, { dur: 0.18, gain: 0.03, type: 'lowpass', from: 900 })
  },

  roleReveal() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.55, gain: 0.05, type: 'bandpass', from: 400, to: 2600, q: 1.4, reverb: 0.35 })
    tone(e, { freq: 110, glideTo: 330, dur: 0.6, type: 'sawtooth', gain: 0.06, filter: 1400 })
    bell(e, 72, 0.28, 0.06, 1.2)
    bell(e, 79, 0.36, 0.045, 1.1)
  },

  join() {
    const e = engine()
    if (!e) return
    bell(e, 76, 0, 0.05, 0.5)
    bell(e, 83, 0.08, 0.04, 0.55)
  },

  leave() {
    const e = engine()
    if (!e) return
    bell(e, 69, 0, 0.04, 0.4)
    bell(e, 62, 0.09, 0.035, 0.45)
  },

  whoosh() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.42, gain: 0.055, type: 'bandpass', from: 2400, to: 420, q: 0.7, reverb: 0.25 })
  },

  /** The Seer has mapped: a bright zip that tells the table to watch. */
  seerMapped() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.3, gain: 0.04, type: 'bandpass', from: 900, to: 5200, q: 1.2, reverb: 0.25 })
    ;[79, 84, 88].forEach((m, i) => bell(e, m, 0.02 + i * 0.05, 0.05, 0.5))
  },

  /** Answers are closed: a deep impact with a rising tail. */
  roundClose() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.5, gain: 0.09, type: 'lowpass', from: 1800, to: 180 })
    tone(e, { freq: 70, glideTo: 34, glideDur: 0.5, dur: 0.6, type: 'sine', gain: 0.26 })
    tone(e, { freq: 210, glideTo: 520, glideDur: 0.6, dur: 0.7, type: 'sawtooth', gain: 0.05, filter: 2200, reverb: 0.3 })
  },

  /** You got it right: a bright snap and a rising major arpeggio. */
  right() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.06, gain: 0.065, type: 'highpass', from: 3600, reverb: 0.15 })
    ;[72, 76, 79, 84, 88].forEach((m, i) => {
      const at = 0.02 + i * 0.075
      bell(e, m, at, 0.105, 1.15)
      tone(e, {
        freq: midiToFreq(m),
        at,
        dur: 0.5,
        type: 'triangle',
        gain: 0.075,
        reverb: 0.3,
        filter: 5200,
      })
    })
    tone(e, { freq: 55, dur: 0.5, type: 'sine', gain: 0.2 })
    tone(e, { freq: 110, dur: 0.32, type: 'triangle', gain: 0.08 })
  },

  /** You got it right: recorded crowd cheer and clapping under a short fanfare. */
  celebration() {
    const e = engine()
    if (!e) return
    // Real crowd cheering and clapping (public domain, see /audio/CREDITS.md).
    playRecordedCheer(0.82)
    // Party popper pop.
    noise(e, { dur: 0.07, gain: 0.1, type: 'highpass', from: 2200 })
    tone(e, { freq: 170, glideTo: 64, glideDur: 0.13, dur: 0.16, type: 'sine', gain: 0.18 })
    // Fast rising fanfare, kept light so the crowd stays the main sound.
    ;[72, 76, 79, 84, 88, 91, 96].forEach((m, i) => {
      const at = 0.04 + i * 0.06
      bell(e, m, at, 0.085, 1.25)
      tone(e, {
        freq: midiToFreq(m),
        at,
        dur: 0.4,
        type: 'triangle',
        gain: 0.055,
        reverb: 0.3,
        filter: 6200,
      })
    })
    noise(e, { at: 0.06, dur: 0.75, gain: 0.03, type: 'highpass', from: 3600, reverb: 0.5 })
  },

  /** Stops the recorded cheer, for example when sound effects are turned off. */
  stopCelebration() {
    cheerSeq++
    if (cheerClip) cheerClip.pause()
  },

  /** You missed: a losing three-note "wah-wah-waaah" fall with a low thud. */
  miss() {
    const e = engine()
    if (!e) return
    const fall = [
      { midi: 58, at: 0, dur: 0.26 },
      { midi: 55, at: 0.21, dur: 0.26 },
      { midi: 51, at: 0.42, dur: 0.7 },
    ]
    fall.forEach((n, i) => {
      const last = i === fall.length - 1
      tone(e, {
        freq: midiToFreq(n.midi),
        at: n.at,
        dur: n.dur,
        type: 'sawtooth',
        gain: 0.105,
        filter: 980,
        glideTo: last ? midiToFreq(38) : undefined,
        glideDur: n.dur,
        reverb: 0.22,
      })
      tone(e, {
        freq: midiToFreq(n.midi - 12),
        at: n.at,
        dur: n.dur,
        type: 'triangle',
        gain: 0.085,
        filter: 700,
      })
    })
    tone(e, { freq: 70, glideTo: 36, glideDur: 0.55, dur: 0.65, type: 'sine', gain: 0.22 })
    noise(e, { at: 0.42, dur: 0.75, gain: 0.045, type: 'lowpass', from: 760, to: 180 })
  },

  /** Standings arrive: an upward sweep that lands on a soft chord. */
  standings() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.5, gain: 0.05, type: 'bandpass', from: 420, to: 5200, q: 0.8, reverb: 0.35 })
    ;[60, 67, 72, 76].forEach((m, i) => {
      tone(e, { freq: midiToFreq(m), at: 0.16 + i * 0.05, dur: 0.9, type: 'triangle', gain: 0.06, filter: 3800, reverb: 0.3 })
    })
  },

  secret() {
    const e = engine()
    if (!e) return
    tone(e, { freq: 220, dur: 0.5, type: 'sine', gain: 0.05, reverb: 0.4 })
    ;[67, 74, 79].forEach((m, i) => bell(e, m, i * 0.12, 0.04, 1.4))
  },

  start() {
    const e = engine()
    if (!e) return
    noise(e, { dur: 0.6, gain: 0.05, type: 'bandpass', from: 260, to: 3200, q: 0.9, reverb: 0.35 })
    ;[57, 64, 69, 76].forEach((m, i) => {
      tone(e, { freq: midiToFreq(m), at: i * 0.08, dur: 0.5, type: 'sawtooth', gain: 0.05, filter: 2200, reverb: 0.2 })
    })
    tone(e, { freq: 55, dur: 0.7, type: 'sine', gain: 0.14 })
  },

  /**
   * Tension cue for the closing seconds. `level` runs 0 to 1, so the cue gets
   * louder and higher as the clock runs out.
   */
  pressure(level = 0.5) {
    const e = engine()
    if (!e) return
    const l = Math.max(0, Math.min(1, level))
    const base = 190 + l * 150
    tone(e, {
      freq: base,
      glideTo: base * 1.9,
      glideDur: 0.34,
      dur: 0.36,
      type: 'sawtooth',
      gain: 0.035 + l * 0.05,
      filter: 1500 + l * 1800,
      reverb: 0.18,
    })
    tone(e, {
      freq: 58,
      glideTo: 44,
      dur: 0.5,
      type: 'sine',
      gain: 0.12 + l * 0.08,
    })
    noise(e, {
      dur: 0.42,
      gain: 0.025 + l * 0.03,
      type: 'bandpass',
      from: 500 + l * 900,
      to: 2600 + l * 2600,
      q: 1.6,
      reverb: 0.25,
    })
  },

  /** Hard alarm stab for the last few seconds. */
  urgent() {
    const e = engine()
    if (!e) return
    ;[0, 0.15].forEach((at) => {
      tone(e, { freq: 1320, at, dur: 0.11, type: 'square', gain: 0.07, filter: 5200 })
      tone(e, { freq: 1760, at: at + 0.02, dur: 0.1, type: 'square', gain: 0.05, filter: 6200 })
    })
    tone(e, { freq: 74, glideTo: 46, dur: 0.34, type: 'sine', gain: 0.22 })
    noise(e, { dur: 0.2, gain: 0.05, type: 'highpass', from: 2800 })
  },

  /** Winner: fanfare plus a cheering crowd. */
  win() {
    const e = engine()
    if (!e) return
    crowd(e, 0, 3.2, 0.11)
    ;[60, 64, 67, 72, 76, 79].forEach((m, i) => {
      bell(e, m, 0.12 + i * 0.11, 0.085, 1.5)
      tone(e, {
        freq: midiToFreq(m),
        at: 0.1 + i * 0.11,
        dur: 0.7,
        type: 'sawtooth',
        gain: 0.045,
        filter: 2600,
        reverb: 0.25,
      })
    })
    tone(e, { freq: 48, dur: 1.2, type: 'sine', gain: 0.2 })
    noise(e, { dur: 1.4, gain: 0.035, type: 'highpass', from: 3200, reverb: 0.5 })
  },

  /** Not the winner: a soft falling phrase and a low sigh. */
  lose() {
    const e = engine()
    if (!e) return
    ;[55, 52, 48, 43].forEach((m, i) => {
      tone(e, {
        freq: midiToFreq(m),
        at: i * 0.19,
        dur: 0.9,
        type: 'triangle',
        gain: 0.07,
        filter: 1600,
        reverb: 0.4,
      })
    })
    tone(e, { freq: 92, glideTo: 38, glideDur: 1.1, dur: 1.2, type: 'sine', gain: 0.16 })
    noise(e, { at: 0.1, dur: 1.1, gain: 0.03, type: 'lowpass', from: 900, to: 260, reverb: 0.35 })
  },

  /** Final-score fanfare for a neutral finish (spectator view). */
  gameOver() {
    const e = engine()
    if (!e) return
    const chord = [48, 60, 64, 67, 72, 76]
    chord.forEach((m, i) => {
      tone(e, { freq: midiToFreq(m), at: i * 0.06, dur: 1.8, type: 'triangle', gain: 0.06, filter: 4200, reverb: 0.3 })
    })
    noise(e, { dur: 1.2, gain: 0.03, type: 'highpass', from: 3000, reverb: 0.5 })
  },
}
