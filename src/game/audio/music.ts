/**
 * Soundtrack for REL·FI.
 *
 * Players choose the track that sets the table mood. The same loop runs for
 * the whole game; the screen only changes the mix level: quiet under the
 * lobby, fuller while answers are locked, softer on the reveal so the
 * correct/wrong cues cut through, and open on the final podium.
 *
 * Browsers block sound until the first tap or key press. `RelFiGame` calls
 * `startMusic` inside that first gesture and `ensureMusicPlaying` on later
 * taps if the browser blocked it. `stopMusic` runs when the soundtrack toggle
 * is off.
 */

export type Mood = 'intro' | 'lobby' | 'tension' | 'reveal' | 'final'

export type MusicTrack = {
  id: string
  title: string
  artist: string
  mood: string
  url: string
  sourceName: string
  sourceUrl: string
}

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'funky-gameplay',
    title: 'Funky Gameplay',
    artist: 'Eric Matyas',
    mood: 'Funky action',
    url: '/audio/funky-gameplay.mp3',
    sourceName: 'soundimage.org',
    sourceUrl: 'https://soundimage.org/action/',
  },
  {
    id: 'funkorama',
    title: 'Funkorama',
    artist: 'Kevin MacLeod',
    mood: 'Clean groove',
    url: '/audio/funkorama.mp3',
    sourceName: 'incompetech.com',
    sourceUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100474',
  },
  {
    id: 'enter-the-party',
    title: 'Enter the Party',
    artist: 'Kevin MacLeod',
    mood: 'Bouncy party',
    url: '/audio/enter-the-party.mp3',
    sourceName: 'incompetech.com',
    sourceUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100240',
  },
  {
    id: 'hot-swing',
    title: 'Hot Swing',
    artist: 'Kevin MacLeod',
    mood: 'Swing night',
    url: '/audio/hot-swing.mp3',
    sourceName: 'incompetech.com',
    sourceUrl: 'https://incompetech.com/music/royalty-free/',
  },
  {
    id: 'smooth-lovin',
    title: 'Smooth Lovin',
    artist: 'Kevin MacLeod',
    mood: 'Smooth jazz',
    url: '/audio/smooth-lovin.mp3',
    sourceName: 'incompetech.com',
    sourceUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700077',
  },
]

export const DEFAULT_TRACK_ID = MUSIC_TRACKS[0].id

export function getTrack(id: string | undefined): MusicTrack {
  return MUSIC_TRACKS.find((track) => track.id === id) || MUSIC_TRACKS[0]
}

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
let trackId = DEFAULT_TRACK_ID
let loadedTrackId = ''
let fadeFrame: number | null = null
let pauseTimer: ReturnType<typeof setTimeout> | null = null

function loadTrack(a: HTMLAudioElement) {
  const track = getTrack(trackId)
  if (loadedTrackId === track.id) return
  loadedTrackId = track.id
  a.src = track.url
  a.loop = true
  a.preload = 'auto'
  try {
    a.load()
  } catch {
    // Some browsers reject load() before the element is in the document.
  }
}

function ensureAudio(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null
  if (audio) {
    loadTrack(audio)
    return audio
  }
  audio = new Audio()
  audio.loop = true
  audio.preload = 'auto'
  audio.volume = 0
  loadTrack(audio)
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

/** Switch to another track. If music is playing, the new track takes over. */
export function setTrack(nextId: string) {
  const next = getTrack(nextId)
  if (next.id === trackId) return
  trackId = next.id
  if (!audio) return
  const a = audio
  loadTrack(a)
  a.volume = 0
  if (running) {
    startPlayback(a)
    fadeTo(targetVolume(), 420)
  }
}

export function getCurrentTrack(): MusicTrack {
  return getTrack(trackId)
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
  if (fadeFrame !== null) {
    cancelAnimationFrame(fadeFrame)
    fadeFrame = null
  }
  if (pauseTimer) {
    clearTimeout(pauseTimer)
    pauseTimer = null
  }
  try { a.pause() } catch {}
  try { a.volume = 0 } catch {}
}

/**
 * Pause right away when the tab is hidden or the page is closing, so the song
 * never keeps playing in the background. The player's on/off choice is kept.
 */
export function suspendMusic() {
  const a = audio
  if (!a) return
  if (fadeFrame !== null) {
    cancelAnimationFrame(fadeFrame)
    fadeFrame = null
  }
  try { a.pause() } catch {}
}

/** Resume after the tab is visible again, only if music is switched on. */
export function resumeMusic() {
  if (!running) return
  const a = ensureAudio()
  if (!a) return
  startPlayback(a)
  fadeTo(targetVolume(), 420)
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
