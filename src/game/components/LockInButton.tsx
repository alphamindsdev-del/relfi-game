import { motion } from "framer-motion";
import { Lock, Check } from "lucide-react";
import { sfx } from "../audio/sound";
import { useGame } from "../state/store";
import { cn } from "@/lib/utils";

export function LockInButton({
  disabled,
  locked,
  onLock,
}: {
  disabled?: boolean;
  locked?: boolean;
  onLock: () => void;
}) {
  const soundOn = useGame((s) => s.soundOn);
  return (
    <motion.button
      whileTap={disabled || locked ? undefined : { scale: 0.92 }}
      onClick={() => {
        if (disabled || locked) return;
        if (soundOn) sfx.lock();
        onLock();
      }}
      disabled={disabled || locked}
      className={cn(
        "inline-flex w-full items-center justify-center gap-2.5 rounded-2xl px-8 py-3.5 font-display text-base font-extrabold uppercase tracking-[0.06em] transition-all sm:py-4",
        locked
          ? "bg-[#eafbd9] text-[#3f8a00] cursor-default"
          : disabled
          ? "bg-[#e5e5e5] text-[#afafaf] cursor-not-allowed"
          : "bg-primary-gradient text-primary-foreground"
      )}
    >
      {locked ? <Check className="h-5 w-5" strokeWidth={3} /> : <Lock className="h-5 w-5" strokeWidth={2.5} />}
      {locked ? "Mapped" : "Map it"}
    </motion.button>
  );
}
