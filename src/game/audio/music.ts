/**
 * Generative score for Rel-Fi.
 *
 * No audio files: a small scheduler builds a slow, cinematic bed out of pads,
 * a sub pulse, a sparse arpeggio and air, then shifts chord colour and
 * intensity as the game moves from lobby → accusation → reveal → final.
 * The point is atmosphere: tension that rises while players lock in, then a
 * warm resolution on the podium.
 */

import { ensureEngine, midiToFreq, ramp } from './engine'

export type Mood = 'intro' | 'lobby' | 'tension' | 'reveal' | 'final'

type MoodSpec = {
  /** One chord per bar, as MIDI note numbers. */
  chords: number[][]
  /** Pulses per minute of the sub/kick layer. */
  bpm: number
  padGain: number
  arpGain: number
  pulseGain: number
  /** Lowpass cutoff for the pad, in Hz. */
  cutoff: number
  arpPattern: number[]
}

const MOODS: Record<Mood, MoodSpec> = {
  intro: {
    chords: [
      [45, 57, 64, 72],
      [41, 53, 60, 69],
      [48, 55, 64, 67],
      [43, 55, 62, 71],
    ],
    bpm: 62,
    padGain: 0.16,
    arpGain: 0.05,
    pulseGain: 0.05,
    cutoff: 1150,
    arpPattern: [0, 2, 1, 3, 2, 1],
  },
  lobby: {
    chords: [
      [45, 57, 64, 69],
      [50, 57, 65, 69],
      [48, 55, 64, 67],
      [43, 55, 62, 67],
    ],
    bpm: 74,
    padGain: 0.15,
    arpGain: 0.055,
    pulseGain: 0.07,
    cutoff: 1500,
    arpPattern: [0, 1, 2, 3, 2, 1],
  },
  tension: {
    chords: [
      [45, 56, 63, 68],
      [44, 55, 63, 68],
      [43, 55, 62, 67],
      [42, 54, 61, 66],
    ],
    bpm: 92,
    padGain: 0.13,
    arpGain: 0.07,
    pulseGain: 0.1,
    cutoff: 2100,
    arpPattern: [0, 2, 3, 2, 1, 3],
  },
  reveal: {
    chords: [
      [48, 60, 64, 67, 72],
      [53, 60, 65, 69, 72],
    ],
    bpm: 80,
    padGain: 0.2,
    arpGain: 0.08,
    pulseGain: 0.06,
    cutoff: 2600,
    arpPattern: [0, 1, 2, 3, 4],
  },
  final: {
    chords: [
      [48, 60, 64, 67, 71],
      [55, 59, 62, 67, 71],
      [53, 57, 60, 65, 69],
      [48, 55, 60, 64, 67],
    ],
    bpm: 76,
    padGain: 0.2,
    arpGain: 0.09,
    pulseGain: 0.07,
    cutoff: 2800,
    arpPattern: [0, 2, 4, 3, 1],
  },
}

let timer: ReturnType<typeof setInterval> | null = null
let nextStepTime = 0
let step = 0
let bar = 0
let mood: Mood = 'intro'
let pendingMood: Mood | null = null
let intensity = 0.35
let running = false
let padGain: GainNode | null = null

function setPadTarget(target: number, spec: MoodSpec, seconds = 1.6) {
  const e = ensureEngine()
  if (!e || !padGain) return
  ramp(padGain.gain, target * spec.padGain, seconds)
}

export function startMusic(nextMood: Mood = mood) {
  const e = ensureEngine()
  if (!e || running) return
  mood = nextMood
  running = true
  step = 0
  bar = 0
  nextStepTime = e.ctx.currentTime + 0.15

  padGain = e.ctx.createGain()
  padGain.gain.value = 0
  const padFilter = e.ctx.createBiquadFilter()
  padFilter.type = 'lowpass'
  padFilter.frequency.value = MOODS[mood].cutoff
  padFilter.Q.value = 0.6
  padGain.connect(padFilter).connect(e.musicBus)
  const e2 = e
  const send = e2.ctx.createGain()
  send.gain.value = 0.45
  padFilter.connect(send).connect(e2.reverbIn)

  setPadTarget(1, MOODS[mood], 2.5)

  timer = setInterval(() => {
    const ee = ensureEngine()
    if (!ee) return
    const spec = MOODS[mood]
    const stepDur = 30 / spec.bpm / 2 // eighth notes
    while (nextStepTime < ee.ctx.currentTime + 0.25) {
      playStep(step, nextStepTime, spec)
      nextStepTime += stepDur
      step++
      if (step % 8 === 0) {
        bar++
        const next = pendingMood ?? mood
        pendingMood = null
        mood = next
        setPadTarget(1, MOODS[mood], 1.6)
      }
    }
  }, 60)
}

export function stopMusic() {
  running = false
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (padGain) {
    ramp(padGain.gain, 0, 0.6)
    padGain = null
  }
}

export function setMood(next: Mood) {
  if (!running) {
    mood = next
    return
  }
  if (next === mood) return
  pendingMood = next
}

export function setIntensity(value: number) {
  intensity = Math.max(0, Math.min(1, value))
}

export function getMood(): Mood {
  return mood
}

function playStep(index: number, time: number, spec: MoodSpec) {
  const e = ensureEngine()
  if (!e) return
  const chord = spec.chords[bar % spec.chords.length]
  const inBar = index % 8

  if (inBar === 0) {
    writePad(chord, time, spec)
    writeBass(chord[0] - 12, time, spec)
  }

  // Sub pulse on the backbeat: the heartbeat of the round.
  if (inBar === 2 || inBar === 6) {
    const gain = spec.pulseGain * (0.55 + intensity * 0.75)
    thump(e, time, gain + 0.02)
  }

  // Four to the floor once the round is hot.
  if (intensity > 0.55 && (inBar === 0 || inBar === 4)) {
    thump(e, time, spec.pulseGain * 0.75)
  }

  // Offbeat hats push the energy up with the clock.
  if (intensity > 0.4 && inBar % 2 === 1) {
    hat(e, time, 0.01 + intensity * 0.02)
  }

  // Sparse arpeggio over the top, brighter as tension rises.
  const arpChance = 0.35 + intensity * 0.5
  if (Math.random() < arpChance) {
    const noteIdx = spec.arpPattern[index % spec.arpPattern.length]
    const note = chord[noteIdx % chord.length] + 12
    sparkle(e, midiToFreq(note), time + Math.random() * 0.01, spec.arpGain * (0.5 + intensity * 0.7))
  }

  // Airy noise sweep once per bar for movement.
  if (inBar === 4) air(e, time, 0.012 + intensity * 0.02)
}

function writePad(chord: number[], time: number, spec: MoodSpec) {
  const e = ensureEngine()
  if (!e || !padGain) return
  const ctx = e.ctx
  const dur = (30 / spec.bpm) * 4 + 0.6
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(spec.cutoff * 0.6, time)
  filter.frequency.linearRampToValueAtTime(spec.cutoff, time + dur * 0.5)
  filter.Q.value = 0.7
  filter.connect(padGain)

  for (const note of chord) {
    for (const detune of [-6, 6]) {
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = midiToFreq(note)
      osc.detune.value = detune
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, time)
      g.gain.linearRampToValueAtTime(0.32, time + dur * 0.45)
      g.gain.linearRampToValueAtTime(0.0001, time + dur)
      osc.connect(g).connect(filter)
      osc.start(time)
      osc.stop(time + dur + 0.1)
    }
  }
}

function writeBass(note: number, time: number, spec: MoodSpec) {
  const e = ensureEngine()
  if (!e) return
  const ctx = e.ctx
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = midiToFreq(note)
  const g = ctx.createGain()
  const dur = (30 / spec.bpm) * 3
  g.gain.setValueAtTime(0.0001, time)
  g.gain.linearRampToValueAtTime(0.16, time + 0.4)
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur)
  osc.connect(g).connect(e.musicBus)
  osc.start(time)
  osc.stop(time + dur + 0.05)
}

function thump(e: NonNullable<ReturnType<typeof ensureEngine>>, time: number, gain: number) {
  const ctx = e.ctx
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(120, time)
  osc.frequency.exponentialRampToValueAtTime(46, time + 0.22)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, time)
  g.gain.linearRampToValueAtTime(gain, time + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.4)
  osc.connect(g).connect(e.musicBus)
  osc.start(time)
  osc.stop(time + 0.45)
}

function hat(e: NonNullable<ReturnType<typeof ensureEngine>>, time: number, gain: number) {
  const ctx = e.ctx
  const dur = 0.045
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = 1.4
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 7200
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, time)
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur)
  src.connect(filter).connect(g).connect(e.musicBus)
  src.start(time)
  src.stop(time + dur)
}

function sparkle(e: NonNullable<ReturnType<typeof ensureEngine>>, freq: number, time: number, gain: number) {
  const ctx = e.ctx
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = freq
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, time)
  g.gain.linearRampToValueAtTime(gain, time + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.9)
  osc.connect(g).connect(e.musicBus)
  const send = ctx.createGain()
  send.gain.value = 0.5
  g.connect(send).connect(e.reverbIn)
  osc.start(time)
  osc.stop(time + 0.95)
}

function air(e: NonNullable<ReturnType<typeof ensureEngine>>, time: number, gain: number) {
  const ctx = e.ctx
  const dur = 2.6
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(700, time)
  filter.frequency.linearRampToValueAtTime(2600, time + dur)
  filter.Q.value = 0.9
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, time)
  g.gain.linearRampToValueAtTime(gain, time + dur * 0.5)
  g.gain.linearRampToValueAtTime(0.0001, time + dur)
  src.connect(filter).connect(g).connect(e.musicBus)
  const send = ctx.createGain()
  send.gain.value = 0.6
  g.connect(send).connect(e.reverbIn)
  src.start(time)
  src.stop(time + dur)
}
