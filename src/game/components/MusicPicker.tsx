import { Check, Music2 } from "lucide-react";
import { MUSIC_TRACKS } from "../audio/music";
import { useGame } from "../state/store";
import { sfx } from "../audio/sound";

/** The track picker used in the landing settings and the host's lobby settings. */
export function MusicPicker({ columns = 2 }: { columns?: 1 | 2 }) {
  const musicTrack = useGame((s) => s.musicTrack);
  const selectMusicTrack = useGame((s) => s.selectMusicTrack);

  return (
    <div className={`grid gap-2 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
      {MUSIC_TRACKS.map((track) => {
        const active = musicTrack === track.id;
        return (
          <button
            key={track.id}
            type="button"
            onClick={() => {
              sfx.tick();
              selectMusicTrack(track.id);
            }}
            aria-pressed={active}
            className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left transition-colors active:translate-y-[1px] ${
              active
                ? "border-primary bg-[#fff1a8]"
                : "border-ink/20 bg-white hover:bg-[#fff6d6]"
            }`}
          >
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-ink ${
                active ? "bg-primary text-white" : "bg-[#fff1a8] text-ink"
              }`}
            >
              {active ? (
                <span className="flex h-3.5 w-4 items-end justify-between gap-[2px]" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="w-[3px] rounded-full bg-white"
                      style={{
                        height: i === 1 ? "100%" : i === 0 ? "55%" : "75%",
                        animation: `relfi-pulse 0.8s ease-in-out ${i * 0.15}s infinite`,
                      }}
                    />
                  ))}
                </span>
              ) : (
                <Music2 className="h-4 w-4" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold leading-tight">
                {track.title}
              </span>
              <span className="mt-0.5 block truncate text-[10px] font-semibold text-muted-foreground">
                {track.artist} · {track.mood}
              </span>
            </span>
            {active && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={3} />}
          </button>
        );
      })}
    </div>
  );
}
