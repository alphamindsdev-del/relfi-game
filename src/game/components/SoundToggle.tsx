import { Music2, Music4, Volume2, VolumeX } from "lucide-react";
import { useGame } from "../state/store";
import { sfx, unlockAudio } from "../audio/sound";
import { startMusic, stopMusic } from "../audio/music";

/**
 * Two small controls instead of one mute button: the score and the effects are
 * separate things, and players usually want to keep one and kill the other.
 * The music button is always one tap from silence and shows its state in words.
 */
export function SoundToggle() {
  const soundOn = useGame((s) => s.soundOn);
  const musicOn = useGame((s) => s.musicOn);
  const toggleSound = useGame((s) => s.toggleSound);
  const toggleMusic = useGame((s) => s.toggleMusic);

  function handleMusic() {
    unlockAudio();
    const next = !useGame.getState().musicOn;
    toggleMusic();
    if (next) {
      // Start inside the tap so phone browsers allow playback.
      startMusic();
      setTimeout(() => sfx.select(), 120);
    } else {
      stopMusic();
    }
  }

  return (
    <div data-tour="sound" className="glass-panel flex h-9 items-center gap-0.5 rounded-full p-1">
      <button
        type="button"
        onClick={handleMusic}
        aria-label={musicOn ? "Stop music" : "Play music"}
        title={musicOn ? "Music on. Tap to stop" : "Music off. Tap to play"}
        className={`flex h-7 items-center gap-1 rounded-full px-1.5 transition-colors sm:px-2 ${
          musicOn ? "bg-[#fff1a8] text-ink" : "text-muted-foreground hover:bg-[#fff6d6]"
        }`}
      >
        {musicOn ? <Music4 className="h-3.5 w-3.5" /> : <Music2 className="h-3.5 w-3.5" />}
        <span className="hidden font-label text-[9px] uppercase leading-none tracking-[0.06em] lg:inline">
          {musicOn ? "Music on" : "Music off"}
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          toggleSound();
          if (!soundOn) setTimeout(() => sfx.select(), 120);
        }}
        aria-label={soundOn ? "Mute effects" : "Unmute effects"}
        title={soundOn ? "Effects on" : "Effects off"}
        className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
          soundOn ? "bg-[#fff1a8] text-ink" : "text-muted-foreground hover:bg-[#fff6d6]"
        }`}
      >
        {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
