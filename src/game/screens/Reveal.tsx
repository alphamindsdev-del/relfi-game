import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Eye, LogOut, Shield, Sparkles, User, X, XCircle } from "lucide-react";
import { CategoryChip } from "../components/CategoryChip";
import { Avatar } from "../components/Avatar";
import { TokenCounter } from "../components/TokenCounter";
import { ConfirmModal } from "../components/ConfirmModal";
import { ConfettiBurst } from "../components/Confetti";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";
import { getFlipPrinciple } from "../lib/facts";
import type { Role } from "../lib/types";

const ROLE_META: Record<string, { label: string; Icon: typeof Eye }> = {
  seer: { label: "Seer", Icon: Eye },
  skeptic: { label: "Skeptic", Icon: Shield },
  solo: { label: "Solo", Icon: User },
};

const ROUND_CONTROL =
  "grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none";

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
  const [celebrate, setCelebrate] = useState(false);

  const correctCategoryId: string | undefined = revealData?.correctCategoryId;
  const correct = categories.find((c) => c.id === correctCategoryId);
  const isFlip = revealData?.challengeType === "flip";
  const correctPrinciple = getFlipPrinciple(revealData?.correctFlip);
  // FLIP answers are principle codes (A/R/O/P/E); MAP answers are category ids.
  const correctAnswerId: string | undefined = isFlip ? revealData?.correctFlip : correctCategoryId;
  const youEarned = round[youId]?.awarded ?? 0;
  const hasResult = !!youId && !!round[youId];
  // Win or lose follows the player's answer, not only the tokens. A Seer with
  // the right answer earns 0 tokens when nobody follows, but still got it right.
  const youCorrect = hasResult && !!correctAnswerId && round[youId]?.pick === correctAnswerId;
  const isHost = !!user && hostUserId === user.id;

  // The burst lands with the result cue, 460 ms after the reveal opens.
  useEffect(() => {
    if (!revealData) return;
    setCelebrate(false);
    const start = setTimeout(() => {
      if (youCorrect) setCelebrate(true);
    }, 460);
    const stop = setTimeout(() => setCelebrate(false), 3300);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealData]);

  // Sound follows the same beat: reveal swell, then the result cue when the
  // answer and the player's own result are on screen.
  useEffect(() => {
    if (!revealData || !soundOn) return;
    sfx.reveal();
    const resultTimer = setTimeout(() => {
      if (youCorrect) sfx.celebration();
      else if (hasResult) sfx.miss();
    }, 460);
    return () => clearTimeout(resultTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn, revealData]);

  if (!revealData) {
    return (
      <div className="grid min-h-screen place-items-center px-6 pt-20">
        <div className="panel flex items-center gap-2 px-5 py-4 text-sm font-bold text-ink">
          <Sparkles className="h-4 w-4 animate-pulse text-primary" /> Revealing the answer…
        </div>
      </div>
    );
  }

  const explanation = isFlip
    ? (revealData?.flipExplanation || frictionExplanation || correctPrinciple?.meaning)
    : (frictionExplanation || correct?.definition);

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col px-4 pb-4 pt-[4.25rem] md:h-[100dvh] md:px-6">
      {celebrate && <ConfettiBurst />}
      <div className="flex shrink-0 items-center justify-between">
        <button onClick={() => setConfirmLeave(true)} className={ROUND_CONTROL} title="Leave game" aria-label="Leave game">
          <LogOut className="h-4 w-4" />
        </button>
        {isHost && (
          <button
            onClick={() => setConfirmEnd(true)}
            className={`${ROUND_CONTROL} hover:border-destructive hover:bg-[#ffe3e5] hover:text-destructive`}
            title="End game"
            aria-label="End game"
          >
            <XCircle className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-2 grid min-h-0 min-w-0 flex-1 gap-3 md:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] md:gap-5">
        {/* Answer */}
        <div className="flex min-h-0 min-w-0 flex-col justify-center gap-3 overflow-y-auto">
          <div className="text-center md:text-left">
            <div className="eyebrow text-primary">The answer is</div>
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.2, 0.9, 0.3, 1] }}
              className="mt-2 flex flex-col items-center gap-3 md:flex-row md:items-center"
            >
              {isFlip && correctPrinciple ? (
                <>
                  <div className="font-code grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] text-lg text-ink shadow-[3px_3px_0_#101012]">
                    {correctPrinciple.code}
                  </div>
                  <div>
                    <h1 className="font-display text-[2rem] font-extrabold leading-[1.08] sm:text-4xl">
                      {revealData?.correctFlipName || correctPrinciple.name}
                    </h1>
                    <div className="eyebrow mt-1 text-primary">FLIP TO FACT</div>
                  </div>
                </>
              ) : correct ? (
                <>
                  <div
                    className="font-code grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-ink text-lg text-ink shadow-[3px_3px_0_#101012]"
                    style={{ background: correct.color }}
                  >
                    {correct.shortCode ?? correct.name.slice(0, 2)}
                  </div>
                  <h1 className="font-display text-[2rem] font-extrabold leading-[1.08] sm:text-4xl">{correct.name}</h1>
                </>
              ) : (
                <h1 className="font-display text-[2rem] font-extrabold leading-[1.08] sm:text-4xl">Answer unavailable</h1>
              )}
            </motion.div>

            {youEarned > 0 || youCorrect ? (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.42, duration: 0.3, type: "spring", stiffness: 320, damping: 20 }}
                className="mt-3 inline-flex items-center gap-2 rounded-full border-2 border-[#8fe3ec] bg-[#ddf7fa] px-3 py-1.5 text-xs font-bold text-[#08717d]"
              >
                <Check className="h-4 w-4" strokeWidth={3} />
                {youEarned > 0
                  ? `You earned ${youEarned} token${youEarned === 1 ? "" : "s"}`
                  : "Correct mapping · no tokens"}
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.42, duration: 0.3, type: "spring", stiffness: 320, damping: 20 }}
                className="mt-3 inline-flex items-center gap-2 rounded-full border-2 border-ink/15 bg-white px-3 py-1.5 text-xs font-bold text-muted-foreground"
              >
                No tokens this round.
              </motion.div>
            )}
          </div>

          {explanation && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="panel min-w-0 break-words p-4"
            >
              <div className="eyebrow">Why</div>
              <p className="mt-1.5 text-sm font-semibold leading-relaxed text-foreground/85">{explanation}</p>
            </motion.div>
          )}

          <div className="mt-1 flex shrink-0 justify-center md:justify-start">
            {isHost ? (
              <button
                onClick={() => {
                  sfx.whoosh();
                  hostAdvanceRound();
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-primary-gradient px-7 py-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-primary-foreground"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <p className="animate-heartbeat font-label text-[11px] uppercase tracking-[0.18em] text-ink/70">
                Waiting for the host…
              </p>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="flex min-h-0 min-w-0 w-full flex-col justify-center gap-2">
          <div className="flex shrink-0 items-center justify-between gap-x-2 px-1">
            <span className="eyebrow text-ink">{isFlip ? "How everyone flipped it" : "How everyone mapped it"}</span>
            <span className="shrink-0 whitespace-nowrap text-xs font-bold text-ink/60">
              {Object.keys(round).length} {Object.keys(round).length === 1 ? "answer" : "answers"}
            </span>
          </div>

          <div className="min-h-0 min-w-0 space-y-1.5 overflow-y-auto">
            {players.map((p, i) => {
              const r = round[p.id];
              const pick = categories.find((c) => c.id === r?.pick);
              const flipPick = isFlip ? getFlipPrinciple(r?.pick) : undefined;
              const right = !!correctAnswerId && r?.pick === correctAnswerId;
              const meta = ROLE_META[(r?.role ?? "solo") as Role];
              const isYou = p.id === youId;
              const followed = r?.decision === "follow";
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.07 }}
                  className={`flex items-center gap-2.5 rounded-2xl border-2 p-2.5 shadow-[0_2px_0_#101012] sm:gap-3 sm:p-3 ${
                    isYou ? "border-primary bg-[#fffbe8]" : "border-ink bg-white"
                  }`}
                >
                  <Avatar name={p.name} hue={p.avatarHue} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold">{p.name}</span>
                      {isYou && (
                        <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-label text-[9px] uppercase leading-none tracking-[0.06em] text-white">
                          you
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {!isFlip && (
                        <span className="inline-flex items-center gap-1 font-label text-[10px] uppercase tracking-[0.06em] text-ink/65">
                          {meta && <meta.Icon className="h-3 w-3 shrink-0" />}
                          <span>{meta?.label ?? "Player"}</span>
                          {mode !== "solo" && (followed || r?.decision === "solo") && (
                            <span className="hidden sm:inline">
                              · {followed ? "followed the Seer" : "went solo"}
                            </span>
                          )}
                        </span>
                      )}
                      {flipPick ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-2 py-0.5 text-[11px] font-bold text-ink">
                          <span className="grid h-4 w-4 place-items-center rounded bg-[#fff1a8] text-[10px] font-extrabold">{flipPick.code}</span>
                          {flipPick.name}
                        </span>
                      ) : pick ? (
                        <CategoryChip category={pick} size="sm" />
                      ) : (
                        <span className="rounded-full border-2 border-ink/15 px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                          no answer
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid w-5 shrink-0 place-items-center">
                    {r?.pick ? (
                      right ? (
                        <Check className="h-5 w-5" style={{ color: "var(--success)" }} strokeWidth={3} />
                      ) : (
                        <X className="h-5 w-5 text-destructive" strokeWidth={3} />
                      )
                    ) : null}
                  </div>

                  <div className="flex min-w-[2.75rem] shrink-0 justify-end">
                    {r?.awarded ? (
                      <TokenCounter value={r.awarded} size="sm" />
                    ) : (
                      <span className="inline-flex min-w-[2.75rem] items-center justify-center rounded-full border-2 border-ink/15 bg-white px-2 py-0.5 text-xs font-extrabold tabular-nums text-ink/50">
                        0
                      </span>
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
