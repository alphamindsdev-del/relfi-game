/**
 * Soundtrack for REL·FI.
 *
 * One looping track: "Funky Gameplay" by Eric Matyas (soundimage.org).
 * It has a driving, fast action pulse that keeps the table moving while the
 * clock runs. The mood of the screen only changes the mix level: quiet under
 * the lobby, fuller while answers are locked, softer on the reveal so the
 * correct/wrong cues cut through, and open on the final podium.
 *
 * Browsers block sound until the first tap or key press. `RelFiGame` calls
 * `startMusic` inside that first gesture and `ensureMusicPlaying` on later
 * taps if the browser blocked it. `stopMusic` runs when the soundtrack toggle
 * is off.
 */

export type Mood = 'intro' | 'lobby' | 'tension' | 'reveal' | 'final'

const TRACK_URL = '/audio/funky-gameplay.mp3'

const MOOD_VOLUME: Record<Mood, number> = {
  intro: 0.42,
  lobby: 0.5,
  tension: 0.6,
  reveal: 0.48,
  final: 0.6,
}

let audio: HTMLAudioElement | null = null
let running = false
let mood: Mood = 'intro'
let intensity = 0.35
let voiceDuck = false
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
  const base = Math.min(0.72, MOOD_VOLUME[mood] * (0.9 + intensity * 0.2))
  // While the voice table is live, keep the score underneath the voices so
  // players do not have to mute the game by hand.
  return base * (voiceDuck ? 0.32 : 1)
}

/** Lower the game soundtrack while voice chat is on, without changing sound settings. */
export function setVoiceDuck(active: boolean) {
  if (voiceDuck === active) return
  voiceDuck = active
  if (running) fadeTo(targetVolume(), 280)
}

function startPlayback(a: HTMLAudioElement) {
  if (!a.paused) return
  try {
    const played = a.play()
    if (played && typeof played.then === 'function') {
      // Some mobile browsers block play() when it is not inside the gesture.
      // `ensureMusicPlaying` retries on the next tap, so ignore this rejection.
      played.catch(() => {})
    }
  } catch {
    // Older browsers can throw synchronously when autoplay is blocked.
  }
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
  // Call play() right here. When this runs inside a tap handler, mobile
  // browsers allow playback.
  startPlayback(a)
  fadeTo(targetVolume(), 600)
}

/** Retry after a blocked autoplay. Safe to call on any tap or key press. */
export function ensureMusicPlaying() {
  if (!running) return
  const a = ensureAudio()
  if (!a) return
  startPlayback(a)
  if (!a.paused) fadeTo(targetVolume(), 450)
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
