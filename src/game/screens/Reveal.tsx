import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Eye, LogOut, Shield, Sparkles, User, X, XCircle } from "lucide-react";
import { CategoryChip } from "../components/CategoryChip";
import { Avatar } from "../components/Avatar";
import { TokenCounter } from "../components/TokenCounter";
import { ConfirmModal } from "../components/ConfirmModal";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";
import type { Role } from "../lib/types";

const ROLE_META: Record<string, { label: string; Icon: typeof Eye }> = {
  seer: { label: "Seer", Icon: Eye },
  skeptic: { label: "Skeptic", Icon: Shield },
  solo: { label: "Solo", Icon: User },
};

export function Reveal() {
  const categories = useGame((s) => s.categories);
  const players = useGame((s) => s.players);
  const round = useGame((s) => s.round);
  const youId = useGame((s) => s.youId);
  const hostAdvanceRound = useGame((s) => s.hostAdvanceRound);
  const hostEndGame = useGame((s) => s.hostEndGame);
  const resetGame = useGame((s) => s.resetGame);
  const hostUserId = useGame((s) => s.hostUserId);
  const soundOn = useGame((s) => s.soundOn);
  const revealData = useGame((s) => s.revealData);
  const frictionExplanation = useGame((s) => s.frictionExplanation);
  const mode = useGame((s) => s.mode);
  const user = useAuth((s) => s.user);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const correctCategoryId: string | undefined = revealData?.correctCategoryId;
  const correct = categories.find((c) => c.id === correctCategoryId);
  const youEarned = round[youId]?.awarded ?? 0;

  useEffect(() => {
    if (!soundOn) return;
    const anyBig = Object.values(round).some((r) => r.awarded >= 3);
    sfx.roundClose();
    const t = setTimeout(() => {
      if (anyBig) sfx.tokenBig();
      else sfx.reveal();
      window.setTimeout(() => (youEarned > 0 ? sfx.right() : sfx.miss()), 220);
    }, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn, revealData]);

  if (!revealData) {
    return (
      <div className="grid min-h-screen place-items-center px-6 pt-20">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Sparkles className="h-4 w-4 animate-pulse text-primary" /> Revealing the answer…
        </div>
      </div>
    );
  }

  const explanation = frictionExplanation || correct?.definition;

  return (
    <div className="mx-auto flex min-h-[100dvh] md:h-[100dvh] w-full max-w-5xl flex-col px-4 pb-3 pt-[4rem] md:px-6">
      <div className="flex shrink-0 items-center justify-between">
        <button
          onClick={() => setConfirmLeave(true)}
          className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-white/[0.04] text-foreground/70 transition-colors hover:border-white/35 hover:text-foreground"
          title="Leave game"
        >
          <LogOut className="h-4 w-4" />
        </button>
        {user && hostUserId && user.id === hostUserId && (
          <button
            onClick={() => setConfirmEnd(true)}
            className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-white/[0.04] text-foreground/70 transition-colors hover:border-destructive/40 hover:text-destructive"
            title="End game"
          >
            <XCircle className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-2 grid min-h-0 flex-1 gap-2 md:grid-cols-[0.92fr_1.08fr] md:gap-3">
        <div className="flex min-h-0 flex-col justify-center gap-2 overflow-y-auto pr-1 sm:gap-3">
          <div className="text-center md:text-left">
            <div className="eyebrow text-primary">The answer is</div>
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.2, 0.9, 0.3, 1] }}
              className="mt-2 flex flex-col items-center gap-2.5 md:flex-row md:items-center sm:mt-3"
            >
              {correct ? (
                <>
                  <div
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl font-display text-lg font-black text-white"
                    style={{
                      background: `linear-gradient(135deg, ${correct.color}, color-mix(in oklab, ${correct.color} 55%, black))`,
                      boxShadow: `0 20px 50px -20px ${correct.color}`,
                    }}
                  >
                    {correct.shortCode ?? correct.name.slice(0, 2)}
                  </div>
                  <h1 className="font-display text-2xl font-black tracking-tight sm:text-3xl">
                    {correct.name}
                  </h1>
                </>
              ) : (
                <h1 className="font-display text-2xl font-bold">Answer unavailable</h1>
              )}
            </motion.div>
            {youEarned > 0 ? (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-[oklch(0.75_0.18_155)]/35 bg-[oklch(0.75_0.18_155)]/10 px-3 py-1 text-xs font-semibold text-[oklch(0.85_0.14_155)]">
                <Check className="h-3.5 w-3.5" /> You earned {youEarned} token{youEarned === 1 ? "" : "s"}
              </div>
            ) : (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground">
                No tokens this round.
              </div>
            )}
          </div>

          {explanation && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="panel min-w-0 break-words p-3 sm:p-4"
            >
              <div className="eyebrow">Why</div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/85">{explanation}</p>
            </motion.div>
          )}

          <div className="mt-1 flex shrink-0 justify-center md:justify-start">
            {user && hostUserId && user.id === hostUserId ? (
              <button
                onClick={() => {
                  sfx.whoosh();
                  hostAdvanceRound();
                }}
                className="inline-flex items-center gap-2 rounded-full bg-primary-gradient px-6 py-2.5 font-display text-xs font-bold uppercase tracking-[0.16em] text-primary-foreground shadow-lock"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <p className="animate-heartbeat text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                Waiting for the host…
              </p>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col justify-center gap-2">
          <div className="flex shrink-0 items-center justify-between px-1">
            <span className="eyebrow">How everyone mapped it</span>
            <span className="text-[11px] text-muted-foreground">
              {Object.keys(round).length} {Object.keys(round).length === 1 ? "answer" : "answers"}
            </span>
          </div>

          <div className="min-h-0 shrink space-y-1 overflow-y-auto pr-1 sm:space-y-1.5">
        {players.map((p, i) => {
          const r = round[p.id];
          const pick = categories.find((c) => c.id === r?.pick);
          const right = !!correctCategoryId && r?.pick === correctCategoryId;
          const meta = ROLE_META[(r?.role ?? "solo") as Role];
          const isYou = p.id === youId;
          const followed = r?.decision === "follow";
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.07 }}
              className={`flex items-center gap-2 rounded-2xl border p-2 sm:gap-2.5 sm:p-2.5 ${
                isYou ? "border-primary/40 bg-primary/[0.07]" : "border-white/8 bg-white/[0.02]"
              }`}
            >
              <Avatar name={p.name} hue={p.avatarHue} size={26} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold sm:text-sm">{p.name}</span>
                  {isYou && <span className="text-[9px] uppercase tracking-widest text-primary sm:text-[10px]">you</span>}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[9px] uppercase tracking-widest text-muted-foreground sm:text-[10px]">
                  {meta && <meta.Icon className="h-2.5 w-2.5 shrink-0" />}
                  <span>{meta?.label ?? "Player"}</span>
                  {mode !== "solo" && (followed || r?.decision === "solo") && (
                    <span className="hidden items-center gap-1 sm:inline-flex">
                      <span className="text-white/20">·</span>
                      <span className="whitespace-nowrap">{followed ? "followed the Seer" : "went solo"}</span>
                    </span>
                  )}
                </div>
              </div>

              {pick ? (
                <CategoryChip category={pick} size="sm" />
              ) : (
                <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-muted-foreground">
                  no answer
                </span>
              )}

              <div className="grid w-5 shrink-0 place-items-center sm:w-7">
                {r?.pick ? (
                  right ? (
                    <Check className="h-4 w-4" style={{ color: "var(--success)" }} />
                  ) : (
                    <X className="h-4 w-4 text-destructive" />
                  )
                ) : (
                  <span className="text-[10px] text-muted-foreground/40"> </span>
                )}
              </div>

              <div className="shrink-0 text-right">
                {r?.awarded ? (
                  <TokenCounter value={r.awarded} size="sm" />
                ) : (
                  <span className="text-xs text-muted-foreground">0</span>
                )}
              </div>
            </motion.div>
          );
        })}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmLeave}
        title="Leave the game?"
        message="The others can keep playing."
        confirmLabel="Leave"
        onConfirm={() => {
          setConfirmLeave(false);
          resetGame();
        }}
        onCancel={() => setConfirmLeave(false)}
      />
      <ConfirmModal
        open={confirmEnd}
        title="End the game now?"
        message="Final standings will be shown immediately."
        confirmLabel="End game"
        onConfirm={() => {
          setConfirmEnd(false);
          hostEndGame();
        }}
        onCancel={() => setConfirmEnd(false)}
      />
    </div>
  );
}
