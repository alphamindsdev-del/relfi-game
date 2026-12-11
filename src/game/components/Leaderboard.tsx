import { AnimatePresence, motion } from "framer-motion";
import { Avatar } from "./Avatar";
import { TokenCounter } from "./TokenCounter";
import type { Player } from "../lib/types";

const RANK_STYLE = [
  { color: "#F59E0B", bg: "rgba(245,158,11,0.14)" },
  { color: "#CBD5E1", bg: "rgba(203,213,225,0.12)" },
  { color: "#D08A57", bg: "rgba(208,138,87,0.12)" },
];

export function Leaderboard({
  players,
  youId,
  compact = false,
}: {
  players: Player[];
  youId: string;
  compact?: boolean;
}) {
  const sorted = [...players].sort((a, b) => b.tokens - a.tokens);
  const leader = sorted[0]?.tokens ?? 0;

  return (
    <div className={compact ? "w-full space-y-1.5" : "w-full space-y-2"}>
      <AnimatePresence initial={false}>
        {sorted.map((p, i) => {
          const isYou = p.id === youId;
          const rank = RANK_STYLE[i];
          return (
            <motion.div
              layout
              key={p.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ layout: { duration: 0.45, ease: [0.2, 0.9, 0.3, 1] } }}
              className={`flex items-center gap-3 rounded-2xl border ${compact ? "p-2" : "p-3"} ${
                isYou ? "border-primary/40 bg-primary/[0.07]" : "border-white/8 bg-white/[0.02]"
              }`}
            >
              <div
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg font-display text-xs font-bold"
                style={
                  rank
                    ? { color: rank.color, background: rank.bg }
                    : { color: "var(--muted-foreground)", background: "rgba(255,255,255,0.04)" }
                }
              >
                {i + 1}
              </div>
              <Avatar name={p.name} hue={p.avatarHue} size={compact ? 28 : 36} connected={p.connected} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">{p.name}</span>
                  {isYou && <span className="text-[10px] uppercase tracking-widest text-primary">you</span>}
                </div>
                <div className={`${compact ? "mt-0.5" : "mt-1"} h-1 w-full max-w-[9rem] overflow-hidden rounded-full bg-white/8`}>
                  <div
                    className="h-full rounded-full bg-primary-gradient"
                    style={{ width: leader > 0 ? `${(p.tokens / leader) * 100}%` : "0%" }}
                  />
                </div>
              </div>
              <TokenCounter value={p.tokens} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
