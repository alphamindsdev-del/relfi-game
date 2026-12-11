import { motion } from "framer-motion";
import { Crown, Medal } from "lucide-react";
import { Avatar } from "./Avatar";
import { TokenCounter } from "./TokenCounter";
import type { Player } from "../lib/types";

export function Podium({ players }: { players: Player[] }) {
  const sorted = [...players].sort((a, b) => b.tokens - a.tokens);
  const top = sorted.slice(0, 3);
  // Visual order: runner-up, winner, third place. Rank comes from the real
  // standings so a lone player stands on the winner's step, not second.
  const order = [top[1], top[0], top[2]]
    .filter(Boolean)
    .map((p) => ({ player: p, rank: sorted.findIndex((s) => s.id === p.id) + 1 }));
  const heightFor = (rank: number) => (rank === 1 ? 132 : rank === 2 ? 96 : 72);
  return (
    <div className="flex w-full items-end justify-center gap-3 sm:gap-5">
      {order.map(({ player: p, rank }, i) => {
        return (
          <motion.div
            key={p.id}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.15, duration: 0.7, ease: [0.2, 0.9, 0.3, 1] }}
            className="flex w-24 flex-col items-center gap-2 md:w-32"
          >
            <div className="relative">
              <Avatar name={p.name} hue={p.avatarHue} size={rank === 1 ? 60 : 46} />
              {rank === 1 && (
                <Crown className="absolute -top-5 left-1/2 h-6 w-6 -translate-x-1/2" style={{ color: "#F59E0B" }} />
              )}
              {rank === 2 && <Medal className="absolute -top-3 -right-2 h-5 w-5 text-slate-300" />}
              {rank === 3 && <Medal className="absolute -top-3 -right-2 h-5 w-5" style={{ color: "#CD7F32" }} />}
            </div>
            <div className="max-w-full text-center">
              <div className="truncate font-display text-sm font-bold sm:text-base">{p.name}</div>
              <TokenCounter value={p.tokens} size="sm" />
            </div>
            <div
              className="w-full rounded-t-2xl border border-b-0"
              style={{
                height: heightFor(rank),
                background:
                  rank === 1
                    ? "linear-gradient(180deg, var(--primary), color-mix(in oklab, var(--primary) 60%, black))"
                    : "linear-gradient(180deg, var(--card), color-mix(in oklab, var(--card) 60%, black))",
                boxShadow: rank === 1 ? "var(--shadow-elevated)" : "var(--shadow-card)",
              }}
            >
              <div className="grid h-full place-items-center font-display text-3xl font-black text-white/60">
                {rank}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
