import { AnimatePresence, motion } from "framer-motion";
import { Avatar } from "./Avatar";
import { TokenCounter } from "./TokenCounter";
import type { Player } from "../lib/types";

const RANK_STYLE = [
  { color: "#101012", bg: "#FFD400" },
  { color: "#101012", bg: "#D9DEE7" },
  { color: "#101012", bg: "#F0B486" },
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
    <div className={compact ? "w-full space-y-2" : "w-full space-y-2.5"}>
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
              className={`flex items-center gap-3 rounded-2xl border-2 border-ink shadow-[0_2px_0_#101012] ${
                compact ? "p-2.5" : "p-3"
              } ${isYou ? "bg-[#fffbe8]" : "bg-white"}`}
            >
              <div
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border-2 border-ink font-display text-sm leading-none"
                style={rank ? { color: rank.color, background: rank.bg } : { color: "#101012", background: "#F5EFE0" }}
              >
                {i + 1}
              </div>
              <Avatar name={p.name} hue={p.avatarHue} size={compact ? 30 : 36} connected={p.connected} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold">{p.name}</span>
                  {isYou && (
                    <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-label text-[9px] uppercase leading-none tracking-[0.06em] text-white">
                      you
                    </span>
                  )}
                </div>
                <div className={`${compact ? "mt-1" : "mt-1.5"} h-1.5 w-full max-w-[10rem] overflow-hidden rounded-full border border-ink/15 bg-[#efe7d2]`}>
                  <div
                    className="h-full rounded-full bg-primary"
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
