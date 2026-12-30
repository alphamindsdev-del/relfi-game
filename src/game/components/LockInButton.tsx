import { motion } from "framer-motion";
import { Lock, Check } from "lucide-react";
import { sfx } from "../audio/sound";
import { useGame } from "../state/store";
import { cn } from "@/lib/utils";

export function LockInButton({
  disabled,
  locked,
  onLock,
  label = "Map it",
  lockedLabel = "Mapped",
}: {
  disabled?: boolean;
  locked?: boolean;
  onLock: () => void;
  label?: string;
  lockedLabel?: string;
}) {
  const soundOn = useGame((s) => s.soundOn);
  return (
    <motion.button
      whileTap={disabled || locked ? undefined : { scale: 0.96 }}
      onClick={() => {
        if (disabled || locked) return;
        if (soundOn) sfx.lock();
        onLock();
      }}
      disabled={disabled || locked}
      className={cn(
        "inline-flex w-full items-center justify-center gap-2.5 rounded-2xl px-8 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] transition-all sm:py-4 sm:text-base",
        locked
          ? "cursor-default border-2 border-[#8fe3ec] bg-[#ddf7fa] text-[#08717d]"
          : disabled
            ? "cursor-not-allowed border-2 border-ink/20 bg-[#efe7d2] text-[#6b6559]"
            : "bg-primary-gradient text-primary-foreground"
      )}
    >
      {locked ? <Check className="h-5 w-5" strokeWidth={3} /> : <Lock className="h-5 w-5" strokeWidth={2.5} />}
      {locked ? lockedLabel : label}
    </motion.button>
  );
}
