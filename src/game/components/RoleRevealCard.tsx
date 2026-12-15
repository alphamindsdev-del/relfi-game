import { motion } from "framer-motion";
import { Eye, Shield, User } from "lucide-react";
import type { Role } from "../lib/types";

const roleMeta: Record<
  Role,
  { title: string; blurb: string; face: string; ink: string; text: string; Icon: any }
> = {
  seer: {
    title: "Seer",
    blurb: "You hold the clue.",
    face: "#E5232E",
    ink: "#FFFFFF",
    text: "#E5232E",
    Icon: Eye,
  },
  skeptic: {
    title: "Skeptic",
    blurb: "Follow the Seer, or trust yourself.",
    face: "#1FC8DC",
    ink: "#101012",
    text: "#08717D",
    Icon: Shield,
  },
  solo: {
    title: "Solo",
    blurb: "Read the statement. Trust your gut.",
    face: "#101012",
    ink: "#FFFFFF",
    text: "#101012",
    Icon: User,
  },
};

export function RoleRevealCard({ role, roundNumber }: { role: Role; roundNumber?: number }) {
  const m = roleMeta[role];
  return (
    <motion.div
      initial={{ rotateY: 180, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.2, 0.9, 0.3, 1] }}
      style={{ transformStyle: "preserve-3d" }}
      className="relative w-full max-w-md overflow-hidden rounded-[2rem] border-2 border-ink bg-white p-9 text-center shadow-[6px_6px_0_#101012]"
    >
      <div className="relative">
        <div
          className="mx-auto grid h-20 w-20 place-items-center rounded-2xl border-2 border-ink shadow-[3px_3px_0_#101012]"
          style={{ background: m.face, color: m.ink }}
        >
          <m.Icon className="h-10 w-10" strokeWidth={2.5} />
        </div>
        <div className="mt-6 font-label text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          {roundNumber ? `Round ${roundNumber} · ` : ""}This round you are
        </div>
        <h2 className="mt-2 font-display text-[2.75rem] font-extrabold leading-none" style={{ color: m.text }}>
          {m.title}
        </h2>
        <p className="mt-3 text-sm font-medium text-muted-foreground">{m.blurb}</p>
      </div>
    </motion.div>
  );
}
