import { Music2, Music4, Volume2, VolumeX } from "lucide-react";
import { useGame } from "../state/store";
import { sfx, unlockAudio } from "../audio/sound";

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
    <div className="glass-panel flex items-center gap-1 rounded-full p-1">
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          if (!musicOn) setTimeout(() => sfx.select(), 120);
          toggleMusic();
        }}
        aria-label={musicOn ? "Mute soundtrack" : "Play soundtrack"}
        title={musicOn ? "Soundtrack on" : "Soundtrack off"}
        className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
          musicOn ? "text-primary hover:bg-primary/15" : "text-muted-foreground hover:bg-white/5"
        }`}
      >
        {musicOn ? <Music4 className="h-4 w-4" /> : <Music2 className="h-4 w-4" />}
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
        className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
          soundOn ? "text-primary hover:bg-primary/15" : "text-muted-foreground hover:bg-white/5"
        }`}
      >
        {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>
    </div>
  );
}
