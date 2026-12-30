import { UserPlus } from "lucide-react";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { Avatar } from "./Avatar";
import { sfx } from "../audio/sound";

/**
 * Host-only prompt for players who asked to join a game that has started.
 * The host chooses Admit or Reject, like letting someone into a meeting.
 */
export function JoinRequests() {
  const requests = useGame((s) => s.joinRequests);
  const hostUserId = useGame((s) => s.hostUserId);
  const phase = useGame((s) => s.phase);
  const hostRespondJoin = useGame((s) => s.hostRespondJoin);
  const user = useAuth((s) => s.user);

  const isHost = !!user && hostUserId === user.id;
  if (!isHost || requests.length === 0) return null;
  if (phase === "landing" || phase === "final") return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[4.1rem] z-30 flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-sm rounded-2xl border-2 border-ink bg-white p-3 text-ink shadow-[0_4px_0_#101012]">
        <div className="eyebrow mb-2 flex items-center gap-1.5">
          <UserPlus className="h-3.5 w-3.5" />
          Waiting to join
        </div>
        <div className="flex flex-col gap-2">
          {requests.map((r) => {
            const hue = r.userId.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
            return (
              <div key={r.userId} className="flex items-center gap-2">
                <Avatar name={r.displayName} hue={hue} size={30} avatarUrl={r.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold leading-tight">{r.displayName}</div>
                  <div className="mt-0.5 font-label text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
                    Wants to join the game
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick();
                    hostRespondJoin(r.userId, false);
                  }}
                  className="rounded-lg border-2 border-ink bg-white px-2.5 py-1.5 font-label text-[10px] uppercase tracking-[0.06em] text-ink transition-colors hover:border-destructive hover:bg-[#ffe3e5] hover:text-destructive active:translate-y-[1px]"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx.correct();
                    hostRespondJoin(r.userId, true);
                  }}
                  className="rounded-lg border-2 border-ink bg-primary-gradient px-2.5 py-1.5 font-label text-[10px] uppercase tracking-[0.06em] text-primary-foreground transition-colors active:translate-y-[1px]"
                >
                  Admit
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
