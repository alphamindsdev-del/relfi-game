/**
 * Shared Web Audio graph for the whole game.
 *
 * One AudioContext, one master chain (bus → compressor → limiter-ish), with
 * separate SFX and music buses plus a generated convolution reverb. Everything
 * is synthesised at runtime, so the game ships no audio assets and still gets a
 * room-y, produced sound instead of bare oscillators.
 */

export type AudioEngine = {
  ctx: AudioContext
  master: GainNode
  sfxBus: GainNode
  musicBus: GainNode
  reverbIn: GainNode
  ready: boolean
}

let engine: AudioEngine | null = null
let musicMuted = false
let sfxMuted = false

function buildReverbIR(ctx: AudioContext, seconds = 2.4, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate
  const length = Math.max(1, Math.floor(rate * seconds))
  const buffer = ctx.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) {
      const t = i / length
      // early reflections + diffuse tail
      const early = i < rate * 0.05 ? Math.exp(-i / (rate * 0.012)) * 0.5 : 0
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) + early
    }
  }
  return buffer
}

export function ensureEngine(): AudioEngine | null {
  if (typeof window === 'undefined') return null
  if (engine) return engine

  const AC = (window.AudioContext || (window as any).webkitAudioContext) as
    | typeof AudioContext
    | undefined
  if (!AC) return null

  const ctx = new AC()

  const master = ctx.createGain()
  master.gain.value = 0.9

  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -18
  compressor.knee.value = 24
  compressor.ratio.value = 3.2
  compressor.attack.value = 0.006
  compressor.release.value = 0.28

  master.connect(compressor).connect(ctx.destination)

  const sfxBus = ctx.createGain()
  sfxBus.gain.value = sfxMuted ? 0 : 0.9
  sfxBus.connect(master)

  const musicBus = ctx.createGain()
  musicBus.gain.value = musicMuted ? 0 : 0.75
  musicBus.connect(master)

  // A single shared reverb so everything sits in the same virtual room.
  const reverbIn = ctx.createGain()
  reverbIn.gain.value = 1
  const convolver = ctx.createConvolver()
  convolver.buffer = buildReverbIR(ctx)
  const reverbOut = ctx.createGain()
  reverbOut.gain.value = 0.42
  reverbIn.connect(convolver).connect(reverbOut).connect(master)

  engine = { ctx, master, sfxBus, musicBus, reverbIn, ready: true }
  return engine
}

/** Must be called from a user gesture before any sound can play. */
export function unlockAudio(): AudioEngine | null {
  const e = ensureEngine()
  if (!e) return null
  if (e.ctx.state === 'suspended') void e.ctx.resume()
  return e
}

export function isAudioUnlocked(): boolean {
  return !!engine && engine.ctx.state === 'running'
}

export function setMusicMuted(muted: boolean) {
  musicMuted = muted
  if (!engine) return
  ramp(engine.musicBus.gain, muted ? 0 : 0.75, 0.25)
}

export function setSfxMuted(muted: boolean) {
  sfxMuted = muted
  if (!engine) return
  engine.sfxBus.gain.value = muted ? 0 : 0.9
}

export function setMasterVolume(value: number) {
  if (!engine) return
  engine.master.gain.value = Math.max(0, Math.min(1, value))
}

export function ramp(param: AudioParam, to: number, seconds: number) {
  const ctx = engine?.ctx
  if (!ctx) {
    param.value = to
    return
  }
  const now = ctx.currentTime
  param.cancelScheduledValues(now)
  param.setValueAtTime(param.value, now)
  param.linearRampToValueAtTime(to, now + seconds)
}

/** Route a node into the shared reverb, with its own send amount. */
export function toReverb(node: AudioNode, amount = 0.25) {
  if (!engine) return
  const send = engine.ctx.createGain()
  send.gain.value = amount
  node.connect(send).connect(engine.reverbIn)
}

export const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
