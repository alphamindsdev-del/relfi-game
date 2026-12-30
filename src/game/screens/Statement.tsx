import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LogOut,
  Send,
  Shield,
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
  const challengeType = useGame((s) => s.challengeType);
  const flipOptions = useGame((s) => s.flipOptions);
  const hostUserId = useGame((s) => s.hostUserId);
  const seerPicks = useGame((s) => s.seerPicks);
  const statementText = useGame((s) => s.statementText);
  const statementImageUrl = useGame((s) => s.statementImageUrl);
  const statementVideoUrl = useGame((s) => s.statementVideoUrl);
  const user = useAuth((s) => s.user);

  const setPick = useGame((s) => s.setPick);
  const lockIn = useGame((s) => s.lockIn);
  const hostEndGame = useGame((s) => s.hostEndGame);
  const resetGame = useGame((s) => s.resetGame);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [showRole, setShowRole] = useState(false);

  const you: PlayerRound | undefined =
    round[youId] ??
    (youRole
      ? { playerId: youId, role: youRole as Role, locked: false, awarded: 0 }
      : undefined);
  const assignedRole: Role | null = you?.role ?? youRole ?? null;
  const role: Role = assignedRole ?? (mode === "solo" ? "solo" : "skeptic");
  const isFlip = challengeType === "flip";
  const isSeer = role === "seer" && !isFlip;
  const isSolo = mode === "solo" || role === "solo";
  const isHost = !!user && hostUserId === user.id;
  const locked = you?.locked ?? false;

  const clueVariant = useMemo(() => {
    if (!clue) return { kind: "none" as const };
    return parseClueVariant(clue.variant, clue.payload, clue.clueType, clue.clueContent);
  }, [clue]);

  // One role card per round. This is the only role reveal in the app, so a
  // player never sees two cards with different roles in the same round.
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const roleRevealRound = useRef<number | null>(null);

  useEffect(() => {
    // FLIP rounds ask every player directly, so there is no role card to show.
    if (!assignedRole || challengeType === "flip") return;
    if (roleRevealRound.current === roundIndex) return;
    roleRevealRound.current = roundIndex;
    setSecretOpen(false);
    setShowRole(true);
    if (soundOnRef.current) sfx.roleReveal();
  }, [roundIndex, assignedRole]);

  useEffect(() => {
    if (!showRole) return;
    const t = setTimeout(() => setShowRole(false), 2600);
    return () => clearTimeout(t);
  }, [showRole, roundIndex]);

  const waitingOn = Object.values(round).filter((r) => !r.locked && r.playerId !== youId);
  // The Seer's mapping is public the moment they lock in. Read it from the pick
  // event and from the round record, so a reconnect or a late join still shows it.
  const revealedSeer = players.find((p) => {
    const id = p.id;
    return !!seerPicks[id] || (round[id]?.role === 'seer' && !!round[id]?.pick);
  });
  const seerPick = revealedSeer
    ? seerPicks[revealedSeer.id] || round[revealedSeer.id]?.pick
    : undefined;
  const hasClue = clueVariant.kind !== "none";
  const currentCategory = (id?: string) => categories.find((c) => c.id === id);
  const pct = timerSeconds > 0 && timerEnd ? Math.max(0, Math.min(1, (timerEnd - Date.now()) / (timerSeconds * 1000))) : 1;

  // A zip when the Seer's mapping goes public, so the table looks up.
  useEffect(() => {
    if (!soundOn || isSolo || !seerPick) return;
    sfx.seerMapped();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seerPick, soundOn]);

  const handlePick = (categoryId: string) => {
    if (locked) return;
    if (soundOn) sfx.select();
    setPick(youId, categoryId);
  };

  const handleLock = () => {
    if (!you?.pick) return;
    if (isFlip) {
      if (soundOn) sfx.lock();
      lockIn(youId, you.pick, "solo");
      return;
    }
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
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
            title="Leave game"
            aria-label="Leave game"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <div className="rounded-full border-2 border-ink bg-white px-3 py-1.5 font-label text-[11px] leading-none text-ink">
            Round {roundIndex + 1}
            {maxRounds > 0 ? ` / ${maxRounds}` : ""}
          </div>
          {assignedRole && !isFlip && <RolePill role={assignedRole} />}
        </div>

        <div className="flex items-center gap-2">
          {isHost && (
            <button
              onClick={() => setConfirmEnd(true)}
              className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:border-destructive hover:bg-[#ffe3e5] hover:text-destructive active:translate-y-[2px] active:shadow-none"
              title="End game"
              aria-label="End game"
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
          <CountdownRing seconds={timerSeconds} endsAt={timerEnd || undefined} size={56} />
        </div>
      </div>

      <div className="mt-2 h-2 w-full shrink-0 overflow-hidden rounded-full border border-ink/15 bg-white">
        <motion.div
          className="h-full rounded-full bg-primary-gradient"
          initial={{ width: "100%" }}
          animate={{ width: `${pct * 100}%` }}
          transition={{ duration: 1, ease: "linear" }}
        />
      </div>

      <div className="mt-2 grid min-h-0 flex-1 items-stretch gap-2 md:mt-3 md:grid-cols-[1.1fr_0.9fr] md:gap-3">
        {/* ── Statement ─────────────────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="panel relative flex min-h-0 flex-col justify-between gap-2 overflow-y-auto overflow-x-hidden p-3 sm:gap-3 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="eyebrow flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
              The statement
            </div>
            <span className="rounded-full border-2 border-ink bg-[#fff1a8] px-2.5 py-1 font-label text-[10px] uppercase tracking-[0.08em] text-ink">
              {isFlip ? "FLIP TO FACT" : "MAP THE FICTION"}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
            {isFlip
              ? "Which Facts Today principle best flips this statement?"
              : "Which fiction pattern is present in this statement?"}
          </p>

          {statementVideoUrl ? (
            <div className="mt-3 flex min-h-0 flex-1 justify-center">
              <video
                key={statementVideoUrl}
                src={statementVideoUrl}
                className="max-h-[42vh] w-auto max-w-full rounded-2xl object-contain shadow-elevated"
                controls
                autoPlay
                muted
                loop
                playsInline
              />
            </div>
          ) : statementImageUrl ? (
            <div className="mt-3 flex min-h-0 flex-1 justify-center">
              <img
                src={statementImageUrl}
                alt="Statement"
                className="max-h-[42vh] w-auto max-w-full rounded-2xl object-contain shadow-elevated"
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 items-center py-2 sm:py-4">
              <blockquote className="font-statement text-[1.35rem] leading-[1.4] sm:text-[1.7rem] lg:text-[1.95rem]">
                <span className="mr-0.5 align-[-0.08em] font-display text-[1.3em] leading-none text-primary/40">“</span>
                {statementText || "Choose the pattern."}
                <span className="ml-0.5 align-[-0.08em] font-display text-[1.3em] leading-none text-primary/40">”</span>
              </blockquote>
            </div>
          )}

          {/* table of who has locked in */}
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/8 pt-2 sm:mt-3 sm:gap-1.5 sm:pt-3">
            {players.map((p) => {
              const r = round[p.id];
              const isYou = p.id === youId;
              return (
                <span
                  key={p.id}
                  className={`inline-flex items-center gap-1 rounded-full border-2 px-1.5 py-0.5 text-[10px] sm:gap-1.5 sm:px-2 sm:py-1 sm:text-[11px] font-bold ${
                    r?.locked
                      ? "border-[#8fe3ec] bg-[#ddf7fa] text-[#08717d]"
                      : "border-ink/15 bg-white text-muted-foreground"
                  }`}
                  title={r?.locked ? "Locked in" : "Thinking"}
                >
                  <Avatar name={p.name} hue={p.avatarHue} size={18} connected={p.connected} />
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
          className="panel flex min-h-0 flex-col gap-2 overflow-y-auto overflow-x-hidden p-3 sm:gap-3 sm:p-5"
        >
          {!isFlip && (isSeer || (isSolo && hasClue)) && (
          <button
            onClick={() => {
              if (soundOn) sfx.secret();
              setSecretOpen(true);
            }}
            title="Open your private clue"
            className="flex shrink-0 items-center justify-between rounded-xl border-2 border-ink bg-[#fff6d6] px-3.5 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-[#ffefa3]"
          >
            <span className="inline-flex items-center gap-2">
              <Eye className="h-4 w-4" />
              Review now
            </span>
            <span className="font-label text-[9px] uppercase tracking-[0.1em] text-[#b3141d]">{isSolo ? "Clue" : "Your clue"}</span>
          </button>
          )}

          {/* Seer: clue + own pick */}
          {!isFlip && isSeer && (
            <div className="flex flex-1 flex-col justify-center gap-5">
              <div>
                <div className="eyebrow mb-2">Your mapping</div>
                <CategoryGrid
                  categories={categories}
                  selectedId={you?.pick}
                  disabled={locked}
                  onPick={handlePick}
                />
              </div>
              <div className="shrink-0">
                {locked ? (
                  <LockedNote label="Mapping locked. Now sell it" />
                ) : (
                  <LockInButton disabled={!you?.pick} locked={false} onLock={handleLock} />
                )}
              </div>
            </div>
          )}

          {/* Skeptic / multiplayer follower */}
          {!isFlip && !isSeer && !isSolo && (
            <>
              {!revealedSeer ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-8 text-center">
                  <span className="relative grid h-12 w-12 place-items-center rounded-full bg-primary/10">
                    <Eye className="h-5 w-5 text-primary" />
                    <span className="absolute inset-0 animate-ping rounded-full border border-primary/30" />
                  </span>
                  <div className="text-sm font-semibold">The Seer is mapping…</div>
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
                        <span className="min-w-0 text-sm font-semibold">Follow the Seer</span>
                      </button>

                      <div className="hairline" />

                      <div>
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
          {!isFlip && isSolo && (
            <div className="flex flex-1 flex-col justify-center gap-5">
              <div>
                <div className="eyebrow mb-2">Your mapping</div>
                <CategoryGrid
                  categories={categories}
                  selectedId={you?.pick}
                  disabled={locked}
                  onPick={handlePick}
                />
              </div>
              <div className="shrink-0">
                {locked ? <LockedNote label="Locked in" /> : <LockInButton disabled={!you?.pick} locked={false} onLock={handleLock} />}
              </div>
            </div>
          )}

          {/* FLIP TO FACT: answer directly with one Facts Today principle */}
          {isFlip && (
            <div className="flex flex-1 flex-col justify-center gap-4">
              <div>
                <div className="eyebrow mb-2">Choose the principle that flips it</div>
                <div className="grid gap-2">
                  {flipOptions.map((opt) => {
                    const selected = you?.pick === opt.code;
                    return (
                      <motion.button
                        key={opt.code}
                        type="button"
                        whileTap={locked ? undefined : { scale: 0.98 }}
                        disabled={locked}
                        onClick={() => handlePick(opt.code)}
                        className={`flex items-center gap-2.5 rounded-2xl border-2 px-2.5 py-2.5 text-left transition-colors ${
                          selected
                            ? "border-primary bg-[#fff1a8]"
                            : "border-ink bg-white hover:bg-[#fff6d6]"
                        } ${locked && !selected ? "opacity-50" : ""}`}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#fff1a8] font-display text-sm font-extrabold text-ink">
                          {opt.code}
                        </span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="block text-[13px] font-bold leading-tight">{opt.name}</span>
                          <span className="mt-0.5 block text-[11px] font-medium leading-snug text-muted-foreground">{opt.meaning}</span>
                        </span>
                        {selected && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={3} />}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
              <div className="shrink-0">
                {locked ? (
                  <LockedNote label="Locked in" />
                ) : (
                  <LockInButton
                    disabled={!you?.pick}
                    locked={false}
                    onLock={handleLock}
                    label="Flip it"
                    lockedLabel="Flipped"
                  />
                )}
              </div>
            </div>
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

          {isHost && !isFlip && !isSeer && !isSolo && (
            <button
              onClick={() => {
                if (soundOn) sfx.secret();
                setSecretOpen(true);
              }}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-[#fff6d6] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-[0.06em] text-primary transition-colors hover:bg-[#ffefa3]"
            >
              <Eye className="h-3.5 w-3.5" /> Show the clue
            </button>
          )}
        </motion.section>
      </div>

      {/* role reveal moment */}
      <AnimatePresence>
        {showRole && assignedRole && !isFlip && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onClick={() => setShowRole(false)}
            className="fixed inset-0 z-50 grid place-items-center bg-black/75 px-6 backdrop-blur-md"
          >
            <div className="w-full max-w-md text-center">
              <RoleRevealCard role={assignedRole} roundNumber={roundIndex + 1} />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  sfx.click();
                  setShowRole(false);
                }}
                className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-primary-gradient px-7 py-3 font-display text-sm font-bold uppercase tracking-[0.06em] text-primary-foreground"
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
        audienceLabel={isSolo ? "Private clue" : "Seer only"}
      />

      <ConfirmModal
        open={confirmLeave}
        title="Leave this round?"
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
        message="Final standings will be shown."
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
    seer: { label: "Seer", Icon: Eye, color: "#C91922", bg: "#FFE3E5" },
    skeptic: { label: "Skeptic", Icon: Shield, color: "#08717D", bg: "#DDF7FA" },
    solo: { label: "Solo", Icon: User, color: "#101012", bg: "#FFF1A8" },
  }[role];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-1 font-label text-[10px] uppercase tracking-[0.08em]"
      style={{ background: meta.bg, color: meta.color }}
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
    <div className="grid grid-cols-2 gap-2">
      {categories.map((c) => {
        const selected = selectedId === c.id;
        return (
          <motion.button
            key={c.id}
            whileTap={disabled ? undefined : { scale: 0.98 }}
            disabled={disabled}
            onClick={() => onPick(c.id)}
            title={c.definition}
            className={`flex items-center gap-2 rounded-2xl border-2 px-2.5 py-2.5 text-left transition-colors ${
              selected
                ? "border-primary bg-[#fff1a8]"
                : "border-ink bg-white hover:bg-[#fff6d6]"
            } ${disabled && !selected ? "opacity-50" : ""}`}
          >
            <span
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-extrabold"
              style={{ background: `${c.color}1f`, color: c.color }}
            >
              {c.shortCode || c.name.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1 text-[12px] font-semibold leading-tight sm:text-[13px]">{c.name}</span>
            {selected && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={3} />}
          </motion.button>
        );
      })}
    </div>
  );
}

function LockedNote({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#8fe3ec] bg-[#ddf7fa] px-3 py-3 text-xs font-bold text-[#08717d]">
      <Check className="h-4 w-4" />
      {label}
    </div>
  );
}
