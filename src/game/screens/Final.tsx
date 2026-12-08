import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Home, Loader2, RotateCcw, Trophy } from "lucide-react";
import { Podium } from "../components/Podium";
import { Leaderboard } from "../components/Leaderboard";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 64 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2.4,
        color: ["#4ECDC4", "#F59E0B", "#22D3EE", "#EC4899", "#84CC16"][i % 5],
        size: 4 + Math.random() * 6,
        dur: 3.4 + Math.random() * 3,
      })),
    []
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

  useEffect(() => {
    if (soundOn) sfx.gameOver();
  }, [soundOn]);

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
    <div className="relative mx-auto w-full max-w-4xl px-5 pb-16 pt-24 md:px-8 md:pt-28">
      <Confetti />

      <div className="relative z-10 text-center">
        <div className="eyebrow text-primary">Game over</div>
        <h1 className="mt-2 font-display text-5xl font-black tracking-tight text-foreground sm:text-6xl">
          The final call
        </h1>
        {winner && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="mx-auto mt-5 inline-flex items-center gap-2.5 rounded-full border border-[var(--warning)]/35 bg-[var(--warning)]/[0.1] px-4 py-2"
          >
            <Crown className="h-4 w-4 text-[var(--warning)]" />
            <span className="text-sm font-semibold">
              {winner.id === youId ? "You win with" : `${winner.name} wins with`} {winner.tokens} token
              {winner.tokens === 1 ? "" : "s"}
            </span>
          </motion.div>
        )}
      </div>

      <div className="relative z-10 mt-10">
        <Podium players={players} />
      </div>

      <div className="relative z-10 mt-10 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Rounds played", value: Math.min(roundIndex + 1, maxRounds || Infinity) },
          { label: "Your tokens", value: you?.tokens ?? 0 },
          { label: "Your finish", value: yourRank > 0 ? `#${yourRank}` : "—" },
        ].map((s) => (
          <div key={s.label} className="panel-flat px-4 py-3 text-center">
            <div className="font-display text-2xl font-bold">{s.value}</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="relative z-10 mt-8">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-primary" />
          <span className="eyebrow">Full standings</span>
        </div>
        <Leaderboard players={players} youId={youId} />
      </div>

      <div className="relative z-10 mt-9 flex flex-wrap justify-center gap-3">
        {isHost ? (
          <button
            onClick={handlePlayAgain}
            disabled={restarting}
            className="inline-flex items-center gap-2 rounded-full bg-primary-gradient px-6 py-3 font-display text-sm font-bold uppercase tracking-[0.16em] text-primary-foreground shadow-lock disabled:opacity-60"
          >
            {restarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            Play again
          </button>
        ) : (
          <p className="self-center text-xs text-muted-foreground">
            The host can start a fresh room — or take the win and go home.
          </p>
        )}
        <button
          onClick={resetGame}
          className="inline-flex items-center gap-2 rounded-full border border-white/12 px-6 py-3 font-display text-sm font-semibold uppercase tracking-[0.16em] transition-colors hover:bg-white/[0.05]"
        >
          <Home className="h-4 w-4" /> Back home
        </button>
      </div>
    </div>
  );
}
