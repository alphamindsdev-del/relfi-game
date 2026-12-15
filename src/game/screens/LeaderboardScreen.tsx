import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, LogOut, Trophy, XCircle } from "lucide-react";
import { Leaderboard } from "../components/Leaderboard";
import { ConfirmModal } from "../components/ConfirmModal";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";

export function LeaderboardScreen() {
  const players = useGame((s) => s.players);
  const youId = useGame((s) => s.youId);
  const roundIndex = useGame((s) => s.roundIndex);
  const maxRounds = useGame((s) => s.maxRounds);
  const hostAdvanceRound = useGame((s) => s.hostAdvanceRound);
  const hostEndGame = useGame((s) => s.hostEndGame);
  const resetGame = useGame((s) => s.resetGame);
  const hostUserId = useGame((s) => s.hostUserId);
  const revealData = useGame((s) => s.revealData);
  const user = useAuth((s) => s.user);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    sfx.standings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isHost = !!user && hostUserId === user.id;
  const roundNumber = roundIndex + (revealData ? 1 : 0);
  const isLastRound = maxRounds > 0 && roundNumber >= maxRounds;
  const leader = [...players].sort((a, b) => b.tokens - a.tokens)[0];

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-4 pb-4 pt-[4.25rem] md:h-[100dvh] md:px-6">
      <div className="flex shrink-0 items-center justify-between">
        <button
          onClick={() => setConfirmLeave(true)}
          className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
          title="Leave game"
          aria-label="Leave game"
        >
          <LogOut className="h-4 w-4" />
        </button>
        {isHost && (
          <button
            onClick={() => setConfirmEnd(true)}
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:border-destructive hover:bg-[#ffe3e5] hover:text-destructive active:translate-y-[2px] active:shadow-none"
            title="End game"
            aria-label="End game"
          >
            <XCircle className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-start gap-2 pt-2 md:justify-center md:pt-0">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="w-full shrink-0 text-center">
        <div className="eyebrow text-ink">
          After round {roundNumber}
          {maxRounds > 0 ? ` of ${maxRounds}` : ""}
        </div>
        <h1 className="mt-1 font-display text-[1.9rem] font-extrabold leading-[1.12] sm:text-4xl">Standings</h1>
        <p className="mt-1 text-sm font-medium text-ink/70">
          {leader && leader.tokens > 0
            ? `${leader.name} leads with ${leader.tokens} token${leader.tokens === 1 ? "" : "s"}.`
            : "No tokens scored yet."}
        </p>
      </motion.div>

      <div className="min-h-0 w-full max-w-xl overflow-y-auto pr-1">
        <Leaderboard players={players} youId={youId} compact />
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1.5 pt-1">
        {isHost ? (
          <button
            onClick={() => {
              sfx.whoosh();
              hostAdvanceRound();
            }}
            className="inline-flex items-center gap-2 rounded-2xl bg-primary-gradient px-7 py-3 font-display text-sm font-bold uppercase tracking-[0.06em] text-primary-foreground"
          >
            {isLastRound ? (
              <>
                <Trophy className="h-4 w-4" /> Final standings
              </>
            ) : (
              <>
                Next round <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        ) : (
          <p className="animate-heartbeat font-label text-[11px] uppercase tracking-[0.18em] text-ink/70">
            Waiting for the host…
          </p>
        )}
      </div>
      </div>

      <ConfirmModal
        open={confirmLeave}
        title="Leave the game?"
        message="You will return to the home screen."
        confirmLabel="Leave"
        onConfirm={() => {
          setConfirmLeave(false);
          resetGame();
        }}
        onCancel={() => setConfirmLeave(false)}
      />
      <ConfirmModal
        open={confirmEnd}
        title="End the game now?"
        message="Final standings will be shown immediately."
        confirmLabel="End game"
        onConfirm={() => {
          setConfirmEnd(false);
          hostEndGame();
        }}
        onCancel={() => setConfirmEnd(false)}
      />
    </div>
  );
}
