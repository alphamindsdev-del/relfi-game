/**
 * Soundtrack for REL·FI.
 *
 * One looping track: "Funky Gameplay" by Eric Matyas (soundimage.org).
 * It has a driving, fast action pulse that keeps the table moving while the
 * clock runs. The mood of the screen only changes the mix level: quiet under
 * the lobby, fuller while answers are locked, softer on the reveal so the
 * correct/wrong cues cut through, and open on the final podium.
 *
 * The browser blocks sound until the first tap or key press. `RelFiGame`
 * calls `startMusic` after that first gesture and `stopMusic` when the
 * soundtrack toggle is off.
 */

export type Mood = 'intro' | 'lobby' | 'tension' | 'reveal' | 'final'

const TRACK_URL = '/audio/funky-gameplay.mp3'

const MOOD_VOLUME: Record<Mood, number> = {
  intro: 0.26,
  lobby: 0.32,
  tension: 0.42,
  reveal: 0.3,
  final: 0.44,
}

let audio: HTMLAudioElement | null = null
let running = false
let mood: Mood = 'intro'
let intensity = 0.35
let fadeFrame: number | null = null
let pauseTimer: ReturnType<typeof setTimeout> | null = null

function ensureAudio(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null
  if (audio) return audio
  audio = new Audio(TRACK_URL)
  audio.loop = true
  audio.preload = 'auto'
  audio.volume = 0
  return audio
}

function targetVolume(): number {
  if (!running) return 0
  // A small lift while the countdown is hot, never enough to drown the SFX.
  return Math.min(0.56, MOOD_VOLUME[mood] * (0.9 + intensity * 0.2))
}

function fadeTo(target: number, ms = 350, onDone?: () => void) {
  const a = ensureAudio()
  if (!a) return
  if (fadeFrame !== null) {
    cancelAnimationFrame(fadeFrame)
    fadeFrame = null
  }
  if (pauseTimer) {
    clearTimeout(pauseTimer)
    pauseTimer = null
  }

  const start = a.volume
  const change = target - start
  if (Math.abs(change) < 0.01 || ms <= 0) {
    a.volume = Math.max(0, Math.min(1, target))
    onDone?.()
    return
  }

  const started = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - started) / ms)
    a.volume = Math.max(0, Math.min(1, start + change * t))
    if (t < 1) {
      fadeFrame = requestAnimationFrame(tick)
    } else {
      fadeFrame = null
      onDone?.()
    }
  }
  fadeFrame = requestAnimationFrame(tick)
}

export function startMusic(nextMood: Mood = mood) {
  const a = ensureAudio()
  if (!a) return
  mood = nextMood
  running = true
  if (a.paused) {
    const played = a.play()
    if (played && typeof played.catch === 'function') played.catch(() => {})
  }
  fadeTo(targetVolume(), 600)
}

export function stopMusic() {
  running = false
  const a = audio
  if (!a) return
  fadeTo(0, 220, () => {
    if (!running) a.pause()
  })
}

export function setMood(next: Mood) {
  mood = next
  if (running) fadeTo(targetVolume(), 450)
}

export function setIntensity(value: number) {
  intensity = Math.max(0, Math.min(1, value))
  if (running) fadeTo(targetVolume(), 260)
}

export function getMood(): Mood {
  return mood
}
