import { useState } from "react";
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
  const mode = useGame((s) => s.mode);
  const hostAdvanceRound = useGame((s) => s.hostAdvanceRound);
  const hostEndGame = useGame((s) => s.hostEndGame);
  const resetGame = useGame((s) => s.resetGame);
  const hostUserId = useGame((s) => s.hostUserId);
  const revealData = useGame((s) => s.revealData);
  const user = useAuth((s) => s.user);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const isHost = !!user && hostUserId === user.id;
  const answered = revealData?.perPlayerAnswers ?? [];
  const youAnswer = answered.find((a: any) => a.userId === youId);
  const roundNumber = roundIndex + (revealData ? 1 : 0);
  const isLastRound = maxRounds > 0 && roundNumber >= maxRounds;
  const leader = [...players].sort((a, b) => b.tokens - a.tokens)[0];

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-24 md:px-8 md:pt-28">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setConfirmLeave(true)}
          className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:text-foreground"
          title="Leave game"
        >
          <LogOut className="h-4 w-4" />
        </button>
        {isHost && (
          <button
            onClick={() => setConfirmEnd(true)}
            className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
            title="End game"
          >
            <XCircle className="h-4 w-4" />
          </button>
        )}
      </div>

      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-center">
        <div className="eyebrow text-primary">
          After round {roundNumber}
          {maxRounds > 0 ? ` of ${maxRounds}` : ""}
        </div>
        <h1 className="mt-2 font-display text-4xl font-black tracking-tight sm:text-5xl">Standings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "solo"
            ? youAnswer?.isCorrect
              ? "You mapped it correctly."
              : "Not this one — the next pattern is coming."
            : leader && leader.tokens > 0
              ? `${leader.name} leads with ${leader.tokens} token${leader.tokens === 1 ? "" : "s"}.`
              : "Nobody scored that round. The room is still open."}
        </p>
      </motion.div>

      <div className="mt-8">
        <Leaderboard players={players} youId={youId} />
      </div>

      <div className="mt-10 flex flex-col items-center gap-3">
        {isHost ? (
          <button
            onClick={() => {
              sfx.whoosh();
              hostAdvanceRound();
            }}
            className="inline-flex items-center gap-2 rounded-full bg-primary-gradient px-7 py-3.5 font-display text-sm font-bold uppercase tracking-[0.18em] text-primary-foreground shadow-lock"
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
          <p className="animate-heartbeat text-xs uppercase tracking-[0.25em] text-muted-foreground">
            {isLastRound ? "Final standings next…" : "Next round starting…"}
          </p>
        )}
        {isHost && !isLastRound && (
          <p className="text-[11px] text-muted-foreground">The next round starts automatically in a few seconds.</p>
        )}
      </div>

      <ConfirmModal
        open={confirmLeave}
        title="Leave the game?"
        message="You'll be disconnected and return to the home screen."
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
