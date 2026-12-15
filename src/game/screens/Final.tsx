import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { Crown, Home, Loader2, RotateCcw, Trophy } from "lucide-react";
import { Podium } from "../components/Podium";
import { Leaderboard } from "../components/Leaderboard";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";

function Confetti({ count = 56 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2.4,
        color: ["#E5232E", "#1FC8DC", "#FFD400", "#101012", "#FFFFFF"][i % 5],
        size: 4 + Math.random() * 6,
        dur: 3.4 + Math.random() * 3,
      })),
    [count]
  );
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: -24, opacity: 0, rotate: 0 }}
          animate={{ y: "108vh", opacity: [0, 1, 1, 0], rotate: 720 }}
          transition={{ duration: p.dur, delay: p.delay, repeat: Infinity, ease: "linear" }}
          className="absolute rounded-sm"
          style={{ left: `${p.x}%`, width: p.size, height: p.size * 1.6, background: p.color }}
        />
      ))}
    </div>
  );
}

export function Final() {
  const players = useGame((s) => s.players);
  const youId = useGame((s) => s.youId);
  const roundIndex = useGame((s) => s.roundIndex);
  const maxRounds = useGame((s) => s.maxRounds);
  const resetGame = useGame((s) => s.resetGame);
  const playAgain = useGame((s) => s.playAgain);
  const hostUserId = useGame((s) => s.hostUserId);
  const soundOn = useGame((s) => s.soundOn);
  const user = useAuth((s) => s.user);
  const [restarting, setRestarting] = useState(false);

  const sorted = [...players].sort((a, b) => b.tokens - a.tokens);
  const winner = sorted[0];
  const you = players.find((p) => p.id === youId);
  const yourRank = sorted.findIndex((p) => p.id === youId) + 1;
  const isHost = !!user && hostUserId === user.id;
  const youWon = !!you && (players.length <= 1 ? you.tokens > 0 : yourRank === 1);

  useEffect(() => {
    if (!soundOn) return;
    if (!you) sfx.gameOver();
    else if (youWon) sfx.win();
    else sfx.lose();
  }, [soundOn, youWon]);

  async function handlePlayAgain() {
    setRestarting(true);
    try {
      sfx.start();
      await playAgain();
    } catch {
      resetGame();
    } finally {
      setRestarting(false);
    }
  }

  return (
    <div className="relative mx-auto flex min-h-[100dvh] md:h-[100dvh] w-full max-w-6xl flex-col px-4 pb-3 pt-[4rem] md:px-6">
      {youWon && <Confetti />}

      <div className="relative z-10 shrink-0 text-center">
        <div className="eyebrow text-ink">Game over</div>
        <h1 className="mt-1 font-display text-[1.9rem] font-extrabold leading-[1.12] sm:text-4xl">
          {you ? (youWon ? "You take the final call" : "The final call") : "The final call"}
        </h1>
        {winner && winner.tokens === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-xs font-bold text-ink shadow-[0_2px_0_#101012] sm:text-sm"
          >
            No tokens scored this game.
          </motion.div>
        )}
        {winner && winner.tokens > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-[#fff1a8] px-4 py-2 shadow-[0_2px_0_#101012]"
          >
            <Crown className="h-4 w-4 text-ink" fill="#FFD400" strokeWidth={2.5} />
            <span className="text-xs font-bold text-ink sm:text-sm">
              {winner.id === youId
                ? youWon
                  ? `You win with ${winner.tokens} token${winner.tokens === 1 ? "" : "s"}`
                  : `You finished with ${winner.tokens} token${winner.tokens === 1 ? "" : "s"}`
                : `${winner.name} wins with ${winner.tokens} token${winner.tokens === 1 ? "" : "s"}`}
            </span>
          </motion.div>
        )}
      </div>

      <div className="relative z-10 mt-3 grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="flex min-h-0 flex-col gap-3">
          <div className="panel relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 pb-8 pt-12">
            <span className="pointer-events-none absolute left-5 top-5 font-label text-[10px] uppercase tracking-[0.16em] text-ink/60">
              The podium
            </span>
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70"
              style={{ background: "radial-gradient(circle, rgba(255,212,0,0.34) 0%, rgba(255,212,0,0.16) 48%, rgba(255,255,255,0) 70%)" }}
              aria-hidden="true"
            />
            <span className="pointer-events-none absolute -right-3 bottom-4 select-none font-display text-[6.5rem] leading-none text-ink/[0.05]" aria-hidden="true">
              1
            </span>
            <div className="relative z-10 w-full">
              <Podium players={players} />
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2">
            {[
              { label: "Rounds", value: Math.min(roundIndex + 1, maxRounds || Infinity) },
              { label: "Your tokens", value: you?.tokens ?? 0 },
              { label: "Your finish", value: yourRank > 0 ? `#${yourRank}` : "n/a" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border-2 border-ink bg-white px-2 py-2.5 text-center shadow-[0_2px_0_#101012]">
                <div className="font-display text-2xl font-bold leading-none">{s.value}</div>
                <div className="mt-1.5 font-label text-[9px] uppercase tracking-[0.12em] text-ink/65">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <Trophy className="h-4 w-4 text-primary" />
            <span className="eyebrow text-ink">Full standings</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <Leaderboard players={players} youId={youId} compact />
          </div>

          <div className="flex shrink-0 flex-wrap justify-center gap-2">
            {isHost ? (
              <button
                onClick={handlePlayAgain}
                disabled={restarting}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-5 py-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-primary-foreground disabled:opacity-60"
              >
                {restarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                Play again
              </button>
            ) : null}
            <Link
              to="/leaderboard"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-[#fff1a8] px-5 py-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink shadow-[0_3px_0_#101012] transition-colors hover:bg-[#ffe97a] active:translate-y-[2px] active:shadow-[0_1px_0_#101012]"
            >
              <Trophy className="h-4 w-4" /> The board
            </Link>
            <button
              onClick={resetGame}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-white px-5 py-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink shadow-[0_3px_0_#101012] transition-colors hover:bg-[#fff6d6] active:translate-y-[2px] active:shadow-[0_1px_0_#101012]"
            >
              <Home className="h-4 w-4" /> Back home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
