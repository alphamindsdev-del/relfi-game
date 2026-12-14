import { motion } from "framer-motion";
import { Eye, Shield, User } from "lucide-react";
import type { Role } from "../lib/types";

const roleMeta: Record<Role, { title: string; blurb: string; color: string; Icon: any }> = {
  seer: {
    title: "Seer",
    blurb: "You hold the clue.",
    color: "#58CC02",
    Icon: Eye,
  },
  skeptic: {
    title: "Skeptic",
    blurb: "Follow the Seer, or trust yourself.",
    color: "#FF9600",
    Icon: Shield,
  },
  solo: {
    title: "Solo",
    blurb: "Read the statement. Trust your gut.",
    color: "#1CB0F6",
    Icon: User,
  },
};

export function RoleRevealCard({ role }: { role: Role }) {
  const m = roleMeta[role];
  return (
    <motion.div
      initial={{ rotateY: 180, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.2, 0.9, 0.3, 1] }}
      style={{ transformStyle: "preserve-3d" }}
      className="relative w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#e5e5e5] bg-white p-9 text-center"
    >
      <div className="relative">
        <div
          className="mx-auto grid h-20 w-20 place-items-center rounded-3xl"
          style={{ background: m.color }}
        >
          <m.Icon className="h-10 w-10 text-white" strokeWidth={2.5} />
        </div>
        <div className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#afafaf]">
          This round you are
        </div>
        <h2 className="mt-1 font-display text-5xl font-extrabold" style={{ color: m.color }}>
          {m.title}
        </h2>
        <p className="mt-3 text-sm font-semibold text-muted-foreground">{m.blurb}</p>
      </div>
    </motion.div>
  );
}
