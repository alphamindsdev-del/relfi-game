import { motion } from "framer-motion";

/**
 * The set the game is played on.
 *
 * A slow aurora, a soft stage spotlight, a faint perspective grid and film
 * grain. It is deliberately cheap to animate (transform/opacity only) and sits
 * behind everything at -z-10, so screens never fight it for attention.
 */

const TINTS: Record<string, { a: string; b: string; c: string }> = {
  // AlphaMinds Commons: mint green over deep teal
  verdant: { a: "#4ecdc4", b: "#3a7a8a", c: "#10b981" },
  cyan: { a: "#22d3ee", b: "#4ecdc4", c: "#7fe3da" },
  amber: { a: "#f59e0b", b: "#4ecdc4", c: "#84cc16" },
  rose: { a: "#fb7185", b: "#4ecdc4", c: "#f59e0b" },
};

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

export function Background({ tint = "verdant" }: { tint?: keyof typeof TINTS | string }) {
  const colors = TINTS[tint] ?? TINTS.verdant;
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 90% at 50% -10%, #16303a 0%, #0d1a23 55%, #0a141b 100%)",
        }}
      />

      <motion.div
        className="absolute -left-[18%] top-[-12%] h-[62vmax] w-[62vmax] rounded-full opacity-[0.22] blur-[90px]"
        style={{ background: colors.a }}
        animate={{ x: ["0%", "12%", "-4%", "0%"], y: ["0%", "8%", "2%", "0%"], scale: [1, 1.12, 0.96, 1] }}
        transition={{ duration: 34, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -right-[22%] top-[18%] h-[54vmax] w-[54vmax] rounded-full opacity-[0.18] blur-[100px]"
        style={{ background: colors.b }}
        animate={{ x: ["0%", "-10%", "6%", "0%"], y: ["0%", "-8%", "4%", "0%"], scale: [1, 0.92, 1.08, 1] }}
        transition={{ duration: 42, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-[-28%] left-[22%] h-[46vmax] w-[46vmax] rounded-full opacity-[0.13] blur-[110px]"
        style={{ background: colors.c }}
        animate={{ x: ["0%", "8%", "-6%", "0%"], scale: [1, 1.06, 0.94, 1] }}
        transition={{ duration: 38, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* stage spotlight */}
      <div
        className="absolute inset-x-0 top-0 h-[70vh] opacity-60"
        style={{
          background:
            "conic-gradient(from 180deg at 50% -20%, transparent 0deg, color-mix(in oklab, var(--primary) 12%, transparent) 20deg, transparent 40deg)",
          maskImage: "linear-gradient(180deg, black, transparent 85%)",
          WebkitMaskImage: "linear-gradient(180deg, black, transparent 85%)",
        }}
      />

      {/* perspective grid */}
      <div
        className="absolute inset-x-0 bottom-0 h-[45vh] opacity-[0.16]"
        style={{
          backgroundImage:
            "linear-gradient(to right, color-mix(in oklab, white 30%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, white 30%, transparent) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "linear-gradient(180deg, transparent, black 70%)",
          WebkitMaskImage: "linear-gradient(180deg, transparent, black 70%)",
          transform: "perspective(520px) rotateX(62deg)",
          transformOrigin: "bottom",
        }}
      />

      {/* vignette + grain */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 100% at 50% 45%, transparent 45%, oklch(0 0 0 / 55%) 100%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.045] mix-blend-overlay"
        style={{ backgroundImage: GRAIN }}
      />
    </div>
  );
}
