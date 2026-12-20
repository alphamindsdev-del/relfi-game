import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Film, ImageIcon } from "lucide-react";
import { CategoryChip } from "./CategoryChip";
import type { Category, ClueVariant } from "../lib/types";

export function SecretRoomModal({
  open,
  onClose,
  clue,
  categories,
  audienceLabel = "Seer only",
}: {
  open: boolean;
  onClose: () => void;
  clue: ClueVariant;
  categories: Category[];
  audienceLabel?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ perspective: 1400 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-md"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            initial={{ rotateY: 92, opacity: 0, scale: 0.94 }}
            animate={{ rotateY: 0, opacity: 1, scale: 1 }}
            exit={{ rotateY: -92, opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.55, ease: [0.2, 0.9, 0.3, 1] }}
            style={{ transformStyle: "preserve-3d" }}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-primary/25 bg-card-elevated p-6 shadow-elevated sm:p-7"
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 0%, color-mix(in oklab, var(--primary) 22%, transparent), transparent 62%)",
              }}
            />

            <div className="relative">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.28em] text-primary">
                  <Eye className="h-3.5 w-3.5" /> Review now
                </div>
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-primary">
                  {audienceLabel}
                </span>
              </div>

              <h3 className="mt-3 font-display text-[1.65rem] font-bold">Your clue</h3>

              <div className="mt-4 space-y-3">
                {clue.kind === "none" && (
                  <p className="rounded-2xl border bg-muted/50 p-4 text-sm text-muted-foreground">
                    No clue this round.
                  </p>
                )}
                {clue.kind === "narrowed" && (
                  <div>
                    <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                      Narrowed to
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {categories
                        .filter((c) => clue.categoryIds.includes(c.id))
                        .map((c) => (
                          <CategoryChip key={c.id} category={c} selected size="sm" />
                        ))}
                    </div>
                  </div>
                )}
                {clue.kind === "partial" && (
                  <div>
                    <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                      Partial intel
                    </div>
                    {clue.text.trim() ? (
                      <p className="rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm italic">
                        &ldquo;{clue.text}&rdquo;
                      </p>
                    ) : (
                      <p className="rounded-2xl border bg-muted/50 p-4 text-sm text-muted-foreground">
                        No written clue.
                      </p>
                    )}
                  </div>
                )}
                {clue.kind === "exact" && (
                  <div>
                    <div className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                      The answer is
                    </div>
                    <div className="flex">
                      {categories.find((c) => c.id === clue.categoryId) ? (
                        <CategoryChip
                          category={categories.find((c) => c.id === clue.categoryId)!}
                          selected
                          size="lg"
                        />
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          This pattern is no longer in the deck.
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {clue.kind === "video" && (
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                      <Film className="h-3.5 w-3.5" />
                      Video clue
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-primary/20 bg-card">
                      <video
                        src={clue.url}
                        className="h-auto max-h-72 w-full object-contain"
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                      />
                    </div>
                  </div>
                )}
                {clue.kind === "image" && (
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                      <ImageIcon className="h-3.5 w-3.5" />
                      Visual clue
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-primary/20 bg-card">
                      <img
                        src={clue.url}
                        alt="Visual clue"
                        className="h-auto w-full object-contain"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = "";
                          (e.target as HTMLImageElement).classList.add("hidden");
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-4 text-center text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                The clock is still running
              </p>

              <button
                onClick={onClose}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary-gradient px-6 py-3 font-display text-xs font-bold uppercase tracking-[0.1em] text-primary-foreground shadow-lock"
              >
                <EyeOff className="h-4 w-4" />
                Back to the round
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
