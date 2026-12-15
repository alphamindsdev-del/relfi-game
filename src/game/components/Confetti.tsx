import { useMemo } from "react";
import { motion } from "framer-motion";

const COLORS = ["#E5232E", "#1FC8DC", "#FFD400", "#101012", "#FFFFFF"];

/** Slow falling shower for the final podium. */
export function Confetti({ count = 56 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2.4,
        color: COLORS[i % COLORS.length],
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

/** One-shot party pop for a correct answer: pieces fly out, then fall. */
export function ConfettiBurst({ count = 68 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const spread = 190 + Math.random() * 300;
        return {
          id: i,
          x: Math.cos(angle) * spread,
          up: Math.sin(angle) * spread - 140,
          down: 210 + Math.random() * 250,
          rotate: (Math.random() * 2 - 1) * 1080,
          delay: Math.random() * 0.05,
          dur: 1.7 + Math.random() * 0.9,
          color: COLORS[i % COLORS.length],
          size: 7 + Math.random() * 5,
          round: i % 4 === 0,
        };
      }),
    [count]
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true">
      <div className="absolute left-1/2 top-[42%] h-0 w-0">
        {pieces.map((p) => (
          <motion.span
            key={p.id}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.5, rotate: 0 }}
            animate={{
              x: [0, p.x * 0.7, p.x],
              y: [0, p.up, p.down],
              opacity: [1, 1, 1, 0],
              scale: [0.5, 1, 1, 0.85],
              rotate: p.rotate,
            }}
            transition={{
              duration: p.dur,
              delay: p.delay,
              ease: [0.16, 0.76, 0.32, 1],
              times: [0, 0.4, 0.8, 1],
            }}
            className="absolute block"
            style={{
              left: -p.size / 2,
              top: -p.size / 2,
              width: p.size,
              height: p.round ? p.size : p.size * 1.7,
              background: p.color,
              borderRadius: p.round ? "999px" : "2px",
              boxShadow: p.color === "#FFFFFF" ? "inset 0 0 0 1px #101012" : "0 0 0 0.5px rgba(16,16,18,0.35)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
