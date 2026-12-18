import { Music2, Music4, Volume2, VolumeX } from "lucide-react";
import { useGame } from "../state/store";
import { sfx, unlockAudio } from "../audio/sound";
import { startMusic, stopMusic } from "../audio/music";

/**
 * Two small controls instead of one mute button: the score and the effects are
 * separate things, and players usually want to keep one and kill the other.
 */
export function SoundToggle() {
  const soundOn = useGame((s) => s.soundOn);
  const musicOn = useGame((s) => s.musicOn);
  const toggleSound = useGame((s) => s.toggleSound);
  const toggleMusic = useGame((s) => s.toggleMusic);

  return (
    <div data-tour="sound" className="glass-panel flex h-9 items-center gap-0.5 rounded-full p-1">
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          if (musicOn) {
            stopMusic();
            toggleMusic();
          } else {
            toggleMusic();
            // Start inside the tap so phone browsers allow playback.
            startMusic();
            setTimeout(() => sfx.select(), 120);
          }
        }}
        aria-label={musicOn ? "Mute soundtrack" : "Play soundtrack"}
        title={musicOn ? "Soundtrack on" : "Soundtrack off"}
        className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
          musicOn ? "bg-[#fff1a8] text-ink" : "text-muted-foreground hover:bg-[#fff6d6]"
        }`}
      >
        {musicOn ? <Music4 className="h-3.5 w-3.5" /> : <Music2 className="h-3.5 w-3.5" />}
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
