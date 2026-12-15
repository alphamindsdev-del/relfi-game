import { useEffect } from "react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { RoleRevealCard } from "../components/RoleRevealCard";
import { useGame } from "../state/store";
import { sfx } from "../audio/sound";

export function RoleReveal() {
  const youRole = useGame((s) => s.youRole);
  const soundOn = useGame((s) => s.soundOn);

  useEffect(() => {
    if (soundOn) sfx.roleReveal();
  }, [soundOn]);

  return (
    <div className="grid min-h-[100dvh] md:h-[100dvh] place-items-center overflow-hidden px-4 pt-[4rem]">
      <div className="w-full max-w-md text-center">
        {youRole ? (
          <RoleRevealCard role={youRole} />
        ) : (
          <div className="panel flex flex-col items-center gap-3 p-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <div className="text-sm text-muted-foreground">Dealing roles…</div>
          </div>
        )}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="mt-6 animate-heartbeat font-label text-[11px] uppercase tracking-[0.18em] text-ink/70"
        >
          Preparing the statement…
        </motion.div>
      </div>
    </div>
  );
}
