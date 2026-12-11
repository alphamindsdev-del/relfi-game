import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogOut,
  Send,
  Shield,
  Sparkles,
  User,
  XCircle,
} from "lucide-react";
import { CategoryChip } from "../components/CategoryChip";
import { CountdownRing } from "../components/CountdownRing";
import { SecretRoomModal } from "../components/SecretRoomModal";
import { LockInButton } from "../components/LockInButton";
import { Avatar, AvatarStack } from "../components/Avatar";
import { ConfirmModal } from "../components/ConfirmModal";
import { RoleRevealCard } from "../components/RoleRevealCard";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx } from "../audio/sound";
import { parseClueVariant } from "../lib/types";
import type { Category, PlayerRound, Role } from "../lib/types";

export function Statement() {
  const categories = useGame((s) => s.categories);
  const players = useGame((s) => s.players);
  const youId = useGame((s) => s.youId);
  const round = useGame((s) => s.round);
  const roundIndex = useGame((s) => s.roundIndex);
  const clue = useGame((s) => s.clue);
  const timerSeconds = useGame((s) => s.timerSeconds);
  const timerEnd = useGame((s) => s.timerEnd);
  const soundOn = useGame((s) => s.soundOn);
  const youRole = useGame((s) => s.youRole);
  const mode = useGame((s) => s.mode);
  const maxRounds = useGame((s) => s.maxRounds);
  const hostUserId = useGame((s) => s.hostUserId);
  const seerPicks = useGame((s) => s.seerPicks);
  const statementText = useGame((s) => s.statementText);
  const statementImageUrl = useGame((s) => s.statementImageUrl);
  const user = useAuth((s) => s.user);

  const setPick = useGame((s) => s.setPick);
  const lockIn = useGame((s) => s.lockIn);
  const hostForceReveal = useGame((s) => s.hostForceReveal);
  const hostEndGame = useGame((s) => s.hostEndGame);
  const resetGame = useGame((s) => s.resetGame);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [showRole, setShowRole] = useState(true);

  const you: PlayerRound | undefined =
    round[youId] ??
    (youRole
      ? { playerId: youId, role: youRole as Role, locked: false, awarded: 0 }
      : undefined);
  const role: Role = you?.role ?? (mode === "solo" ? "solo" : "skeptic");
  const isSeer = role === "seer";
  const isSolo = mode === "solo" || role === "solo";
  const isHost = !!user && hostUserId === user.id;
  const locked = you?.locked ?? false;

  const clueVariant = useMemo(() => {
    if (!clue) return { kind: "none" as const };
    return parseClueVariant(clue.variant, clue.payload, clue.clueType, clue.clueContent);
  }, [clue]);

  // One beat of theatre per round: reveal the role, then the statement.
  useEffect(() => {
    setShowRole(true);
    setSecretOpen(false);
    if (soundOn) sfx.roleReveal();
    const t = setTimeout(() => setShowRole(false), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundIndex]);

  const waitingOn = Object.values(round).filter((r) => !r.locked && r.playerId !== youId);
  const revealedSeer = players.find((p) => seerPicks[p.id]);
  const seerPick = revealedSeer ? seerPicks[revealedSeer.id] : undefined;
  const currentCategory = (id?: string) => categories.find((c) => c.id === id);
  const pct = timerSeconds > 0 && timerEnd ? Math.max(0, Math.min(1, (timerEnd - Date.now()) / (timerSeconds * 1000))) : 1;

  const handlePick = (categoryId: string) => {
    if (locked) return;
    if (soundOn) sfx.select();
    setPick(youId, categoryId);
  };

  const handleLock = () => {
    if (!you?.pick) return;
    lockIn(youId, you.pick, isSolo ? "solo" : undefined);
  };

  const handleFollow = () => {
    if (!revealedSeer || !seerPick) return;
    if (soundOn) sfx.lock();
    lockIn(youId, seerPick, "follow", revealedSeer.id);
  };

  const handleOwn = () => {
    if (!you?.pick) return;
    lockIn(youId, you.pick, "solo");
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] md:h-[100dvh] w-full max-w-6xl flex-col px-4 pb-3 pt-[4rem] md:px-6">
      {/* round bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setConfirmLeave(true)}
            className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:text-foreground"
            title="Leave game"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
            Round {roundIndex + 1}
            {maxRounds > 0 ? ` / ${maxRounds}` : ""}
          </div>
          <RolePill role={role} />
        </div>

        <div className="flex items-center gap-2">
          {isHost && (
            <button
              onClick={() => setConfirmEnd(true)}
              className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
              title="End game"
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
          <CountdownRing seconds={timerSeconds} endsAt={timerEnd || undefined} size={56} />
        </div>
      </div>

      <div className="mt-2 h-1 w-full shrink-0 overflow-hidden rounded-full bg-white/8">
        <motion.div
          className="h-full rounded-full bg-primary-gradient"
          initial={{ width: "100%" }}
          animate={{ width: `${pct * 100}%` }}
          transition={{ duration: 1, ease: "linear" }}
        />
      </div>

      <div className="mt-3 grid min-h-0 flex-1 items-stretch gap-3 md:grid-cols-[1.1fr_0.9fr]">
        {/* ── Statement ─────────────────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="panel relative flex min-h-0 flex-col justify-between gap-3 overflow-y-auto overflow-x-hidden p-4 sm:p-5"
        >
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--primary)" }}
          />
          <div className="flex items-center justify-between">
            <div className="eyebrow flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
              The statement
            </div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
              {categories.length} patterns
            </div>
          </div>

          {statementImageUrl ? (
            <div className="mt-3 flex min-h-0 flex-1 justify-center">
              <img
                src={statementImageUrl}
                alt="Statement"
                className="max-h-[42vh] w-auto max-w-full rounded-2xl object-contain shadow-elevated"
              />
            </div>
          ) : (
            <blockquote className="mt-3 font-display text-xl leading-[1.25] tracking-[-0.01em] sm:text-2xl">
              <span className="text-primary/50">“</span>
              {statementText || "Analyze the statement and choose the pattern."}
              <span className="text-primary/50">”</span>
            </blockquote>
          )}

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/8 bg-white/[0.02] p-2.5">
            <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <p className="text-[11px] leading-snug text-muted-foreground">
              Map the <span className="text-foreground">dominant</span> reasoning pattern, not whether
              you agree with the statement. Power, hierarchy and rigidity are checked before evidence.
            </p>
          </div>

          {/* table of who has locked in */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3">
            {players.map((p) => {
              const r = round[p.id];
              const isYou = p.id === youId;
              return (
                <span
                  key={p.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] ${
                    r?.locked
                      ? "border-[oklch(0.75_0.18_155)]/35 bg-[oklch(0.75_0.18_155)]/10 text-[oklch(0.85_0.14_155)]"
                      : "border-white/8 text-muted-foreground"
                  }`}
                  title={r?.locked ? "Locked in" : "Thinking"}
                >
                  <Avatar name={p.name} hue={p.avatarHue} size={16} connected={p.connected} />
                  {p.name}
                  {isYou && " (you)"}
                  {r?.locked && <Check className="h-2.5 w-2.5" />}
                </span>
              );
            })}
          </div>
        </motion.section>

        {/* ── Decision panel ────────────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="panel flex min-h-0 flex-col gap-3 overflow-y-auto overflow-x-hidden p-4 sm:p-5"
        >
          <button
            onClick={() => {
              if (!isSeer) return;
              if (soundOn) sfx.secret();
              setSecretOpen(true);
            }}
            disabled={!isSeer}
            title={
              isSeer
                ? "Open your private clue"
                : isSolo
                  ? "There is no clue in a solo round"
                  : "Only the Seer sees the clue"
            }
            className={`flex shrink-0 items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              isSeer
                ? "border-primary/35 bg-primary/10 text-primary hover:bg-primary/15"
                : "cursor-not-allowed border-white/8 bg-white/[0.02] text-muted-foreground/60"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {isSeer ? <Eye className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              Review now
            </span>
            <span className="text-[9px] uppercase tracking-[0.18em]">
              {isSeer ? "Your clue" : isSolo ? "Solo round" : "Seer only"}
            </span>
          </button>

          {isSeer && (
            <div className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/[0.08] p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary">
                <Eye className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">You are the Seer</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  You hold the clue. Pick with confidence, then defend it. The others decide whether
                  to follow you.
                </p>
              </div>
            </div>
          )}

          {!isSeer && !isSolo && (
            <div className="flex items-start gap-3 rounded-2xl border border-[var(--warning)]/25 bg-[var(--warning)]/[0.07] p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--warning)]/15 text-[var(--warning)]">
                <Shield className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">You are the Skeptic</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  Hear the Seer out. Follow their mapping, or trust your own read and go solo.
                </p>
              </div>
            </div>
          )}

          {isSolo && (
            <div className="flex items-start gap-3 rounded-2xl border border-[#22D3EE]/25 bg-[#22D3EE]/[0.07] p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#22D3EE]/15 text-[#22D3EE]">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">Solo round</div>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                  No clue, no allies. Two tokens for a correct mapping.
                </p>
              </div>
            </div>
          )}

          {/* Seer: clue + own pick */}
          {isSeer && (
            <>
              <div>
                <div className="eyebrow mb-2">{locked ? "Your mapping" : "Your mapping"}</div>
                <CategoryGrid
                  categories={categories}
                  selectedId={you?.pick}
                  disabled={locked}
                  onPick={handlePick}
                />
              </div>

              <div className="mt-auto pt-1">
                {locked ? (
                  <LockedNote label="Mapping locked. Now sell it" />
                ) : (
                  <LockInButton disabled={!you?.pick} locked={false} onLock={handleLock} />
                )}
              </div>
            </>
          )}

          {/* Skeptic / multiplayer follower */}
          {!isSeer && !isSolo && (
            <>
              {!revealedSeer ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-8 text-center">
                  <span className="relative grid h-12 w-12 place-items-center rounded-full bg-primary/10">
                    <Eye className="h-5 w-5 text-primary" />
                    <span className="absolute inset-0 animate-ping rounded-full border border-primary/30" />
                  </span>
                  <div className="text-sm font-semibold">The Seer is mapping…</div>
                  <p className="max-w-[16rem] text-[11px] text-muted-foreground">
                    Their pick appears here the moment they lock it. Then decide: follow or go solo.
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-primary/25 bg-primary/[0.07] p-3.5">
                    <div className="eyebrow">The Seer mapped</div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <Avatar name={revealedSeer.name} hue={revealedSeer.avatarHue} size={28} />
                      <span className="text-sm font-semibold">{revealedSeer.name}</span>
                      {currentCategory(seerPick) && (
                        <CategoryChip category={currentCategory(seerPick)!} selected size="sm" />
                      )}
                    </div>
                  </div>

                  {!locked ? (
                    <>
                      <button
                        onClick={handleFollow}
                        className="group flex items-center gap-3 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-3 text-left transition-colors hover:bg-primary/15"
                      >
                        <Check className="h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">Follow the Seer</span>
                          <span className="block text-[11px] text-muted-foreground">
                            Lock their pick. If they&apos;re right, you both score.
                          </span>
                        </span>
                      </button>

                      <div className="hairline" />

                      <div>
                        <div className="eyebrow mb-2">Or trust yourself</div>
                        <CategoryGrid
                          categories={categories}
                          selectedId={you?.pick}
                          disabled={locked}
                          onPick={handlePick}
                        />
                      </div>

                      <LockInButton
                        disabled={!you?.pick}
                        locked={false}
                        onLock={handleOwn}
                      />
                    </>
                  ) : (
                    <LockedNote
                      label={
                        you?.decision === "follow"
                          ? "Locked. Following the Seer"
                          : "Locked. Your own call"
                      }
                    />
                  )}
                </>
              )}
            </>
          )}

          {/* Solo picker */}
          {isSolo && (
            <>
              <div>
                <div className="eyebrow mb-2">Your mapping</div>
                <CategoryGrid
                  categories={categories}
                  selectedId={you?.pick}
                  disabled={locked}
                  onPick={handlePick}
                />
              </div>
              <div className="mt-auto pt-1">
                {locked ? <LockedNote label="Locked in" /> : <LockInButton disabled={!you?.pick} locked={false} onLock={handleLock} />}
              </div>
            </>
          )}

          {locked && waitingOn.length > 0 && (
            <div className="flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
              <span className="animate-heartbeat">Waiting for {waitingOn.length}</span>
              <AvatarStack
                players={players.filter((p) => waitingOn.some((r) => r.playerId === p.id))}
                size={20}
              />
            </div>
          )}

          {isHost && !locked && (
            <button
              onClick={() => {
                sfx.whoosh();
                hostForceReveal();
              }}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 font-display text-xs font-bold uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary/20"
            >
              <Sparkles className="h-3.5 w-3.5" /> Reveal now
            </button>
          )}
        </motion.section>
      </div>

      {/* role reveal moment */}
      <AnimatePresence>
        {showRole && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onClick={() => setShowRole(false)}
            className="fixed inset-0 z-50 grid place-items-center bg-background/80 px-6 backdrop-blur-xl"
          >
            <div className="w-full max-w-md text-center">
              <RoleRevealCard role={role} />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  sfx.click();
                  setShowRole(false);
                }}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary-gradient px-6 py-2.5 font-display text-xs font-bold uppercase tracking-[0.2em] text-primary-foreground shadow-lock"
              >
                Continue <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SecretRoomModal
        open={secretOpen}
        onClose={() => setSecretOpen(false)}
        clue={clueVariant}
        categories={categories}
      />

      <ConfirmModal
        open={confirmLeave}
        title="Leave this round?"
        message="You'll be disconnected. The others can keep playing."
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
        message="The round stops immediately and final standings are shown."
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

function RolePill({ role }: { role: Role }) {
  const meta = {
    seer: { label: "Seer", Icon: Eye, color: "#A2C22E" },
    skeptic: { label: "Skeptic", Icon: Shield, color: "#F59E0B" },
    solo: { label: "Solo", Icon: User, color: "#22D3EE" },
  }[role];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest"
      style={{ borderColor: `${meta.color}55`, background: `${meta.color}18`, color: meta.color }}
    >
      <meta.Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

function CategoryGrid({
  categories,
  selectedId,
  disabled,
  onPick,
}: {
  categories: Category[];
  selectedId?: string;
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-1">
      {categories.map((c) => {
        const selected = selectedId === c.id;
        return (
          <motion.button
            key={c.id}
            whileTap={disabled ? undefined : { scale: 0.985 }}
            disabled={disabled}
            onClick={() => onPick(c.id)}
            title={c.definition}
            className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
              selected ? "text-white" : "border-white/8 bg-white/[0.02] hover:border-white/16"
            } ${disabled && !selected ? "opacity-50" : ""}`}
            style={
              selected
                ? {
                    borderColor: c.color,
                    background: `linear-gradient(135deg, ${c.color}, color-mix(in oklab, ${c.color} 62%, black))`,
                    boxShadow: `0 10px 30px -14px ${c.color}`,
                  }
                : undefined
            }
          >
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[10px] font-bold"
              style={{
                background: selected ? "rgba(255,255,255,0.18)" : `${c.color}1f`,
                color: selected ? "#fff" : c.color,
              }}
            >
              {c.shortCode || c.name.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight">{c.name}</span>
              <span
                className={`block truncate text-[10px] leading-tight ${
                  selected ? "text-white/70" : "text-muted-foreground"
                }`}
              >
                {c.definition || " "}
              </span>
            </span>
            {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
          </motion.button>
        );
      })}
    </div>
  );
}

function LockedNote({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-[oklch(0.75_0.18_155)]/35 bg-[oklch(0.75_0.18_155)]/10 px-3 py-3 text-xs font-semibold text-[oklch(0.85_0.14_155)]">
      <Check className="h-4 w-4" />
      {label}
    </div>
  );
}
