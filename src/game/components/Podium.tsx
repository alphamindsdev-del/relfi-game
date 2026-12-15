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
            className="flex w-[5.5rem] flex-col items-center gap-2 sm:w-24 md:w-32"
          >
            <div className="relative">
              <Avatar name={p.name} hue={p.avatarHue} size={rank === 1 ? 60 : 46} />
              {rank === 1 && (
                <Crown className="absolute -top-5 left-1/2 h-6 w-6 -translate-x-1/2 text-ink" fill="#FFD400" strokeWidth={2.5} />
              )}
              {rank === 2 && (
                <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-[#D9DEE7] text-ink">
                  <Medal className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
              )}
              {rank === 3 && (
                <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-[#F0B486] text-ink">
                  <Medal className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
              )}
            </div>
            <div className="max-w-full text-center">
              <div className="line-clamp-2 break-words font-display text-[13px] font-bold leading-tight sm:text-sm md:text-base">
                {p.name}
              </div>
              <div className="mt-1 flex justify-center">
                <TokenCounter value={p.tokens} size="sm" />
              </div>
            </div>
            <div
              className="w-full rounded-t-2xl border-2 border-b-0 border-ink"
              style={{
                height: heightFor(rank),
                background: rank === 1 ? "#E5232E" : "#F7F2E6",
                boxShadow: "inset 0 -8px 0 rgba(16,16,18,0.10)",
              }}
            >
              <div
                className="grid h-full place-items-center font-display text-4xl"
                style={{ color: rank === 1 ? "#ffffff" : "#101012" }}
              >
                {rank}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
