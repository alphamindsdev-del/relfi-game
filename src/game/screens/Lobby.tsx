import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  LogOut,
  Play,
  Timer,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { RoomCodeDisplay } from "../components/RoomCodeDisplay";
import { Avatar } from "../components/Avatar";
import { ConfirmModal } from "../components/ConfirmModal";
import { sfx } from "../audio/sound";

const MODE_META: Record<string, { label: string; min: number; blurb: string }> = {
  solo: { label: "Solo", min: 1, blurb: "You alone against the pattern" },
  seer_skeptic: { label: "Seer & Skeptic", min: 2, blurb: "Two players, one clue, one doubter" },
  multiplayer_seer: { label: "Party of Seers", min: 3, blurb: "3–6 players, one Seer per round" },
};

const TIMERS = [20, 30, 45, 60, 90];
const ROUNDS = [3, 5, 8, 10, 15];

export function Lobby() {
  const roomCode = useGame((s) => s.roomCode);
  const players = useGame((s) => s.players);
  const connected = useGame((s) => s.connected);
  const error = useGame((s) => s.error);
  const hostStartGame = useGame((s) => s.hostStartGame);
  const playerReady = useGame((s) => s.playerReady);
  const resetGame = useGame((s) => s.resetGame);
  const hostSetTimer = useGame((s) => s.hostSetTimer);
  const hostSetMaxRounds = useGame((s) => s.hostSetMaxRounds);
  const user = useAuth((s) => s.user);
  const hostUserId = useGame((s) => s.hostUserId);
  const mode = useGame((s) => s.mode);
  const timerSeconds = useGame((s) => s.timerSeconds);
  const maxRounds = useGame((s) => s.maxRounds);

  const youReady = players.find((p) => user && p.id === user.id)?.ready ?? false;
  const isHost = !!user && hostUserId === user.id;
  const meta = MODE_META[mode] ?? MODE_META.seer_skeptic;
  const nonHostReady = players.filter((p) => p.id !== hostUserId).every((p) => p.ready);
  const canStart = isHost && players.length >= meta.min && connected && (mode === "solo" || nonHostReady);
  const need = Math.max(0, meta.min - players.length);

  const [dismissedError, setDismissedError] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    if (error) setDismissedError(false);
  }, [error]);

  const startHint = !connected
    ? "Reconnecting…"
    : need > 0
      ? `Need ${need} more player${need === 1 ? "" : "s"}`
      : !nonHostReady && mode !== "solo"
        ? "Waiting for everyone to ready up"
        : "Start the game";

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-32 pt-24 md:px-8 md:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow flex items-center gap-2">
            <span className={`inline-flex h-1.5 w-1.5 rounded-full ${connected ? "bg-[oklch(0.75_0.18_155)]" : "bg-[var(--warning)]"}`} />
            Waiting room
          </div>
          <h1 className="mt-2 font-display text-4xl font-black tracking-tight md:text-5xl">
            Get everyone in
          </h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            {meta.blurb}. Players join with the code or by scanning the QR.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-muted-foreground">
            {connected ? <Wifi className="h-3.5 w-3.5 text-[oklch(0.75_0.18_155)]" /> : <WifiOff className="h-3.5 w-3.5 text-[var(--warning)]" />}
            {connected ? "Live" : "Connecting"}
          </span>
          <button
            onClick={() => setConfirmLeave(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
          >
            <LogOut className="h-3.5 w-3.5" /> Leave
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <RoomCodeDisplay code={roomCode} />

        <div className="panel flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="eyebrow">This game</div>
            <div className="mt-2 font-display text-2xl font-bold">{meta.label}</div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Timer className="h-4 w-4 text-primary" />
                <span>{timerSeconds}s / round</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4 text-primary" />
                <span>{maxRounds > 0 ? `${maxRounds} rounds` : "Deck length"}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Users className="h-4 w-4 text-primary" />
                <span>{players.length} in room</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Crown className="h-4 w-4 text-primary" />
                <span>{players.find((p) => p.id === hostUserId)?.name ?? "Host"}</span>
              </div>
            </div>
          </div>

          {isHost ? (
            <div className="space-y-3 border-t border-white/8 pt-4">
              <div>
                <div className="eyebrow mb-1.5">Round timer</div>
                <div className="flex flex-wrap gap-1.5">
                  {TIMERS.map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        if (sfx) sfx.tick();
                        hostSetTimer(t);
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                        timerSeconds === t
                          ? "border-primary/60 bg-primary/15 text-primary"
                          : "border-white/8 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t}s
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="eyebrow mb-1.5">Rounds</div>
                <div className="flex flex-wrap gap-1.5">
                  {ROUNDS.map((r) => (
                    <button
                      key={r}
                      onClick={() => {
                        if (sfx) sfx.tick();
                        hostSetMaxRounds(r);
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                        maxRounds === r
                          ? "border-primary/60 bg-primary/15 text-primary"
                          : "border-white/8 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="border-t border-white/8 pt-4 text-[11px] text-muted-foreground">
              The host sets the timer and round count. Ready up when you&apos;re set.
            </p>
          )}
        </div>
      </div>

      {error && !dismissedError && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            onClick={() => setDismissedError(true)}
            className="text-[10px] font-semibold uppercase tracking-widest hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-8">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <span className="eyebrow">Seats</span>
          <span className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {players.length}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {players.map((p, i) => {
            const isYou = !!user && p.id === user.id;
            const isHostPlayer = p.id === hostUserId;
            return (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className={`panel relative overflow-hidden p-3.5 ${
                  isYou ? "ring-1 ring-primary/40" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <Avatar name={p.name} hue={p.avatarHue} size={40} connected={p.connected} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                      {isHostPlayer && <Crown className="h-3 w-3 shrink-0 text-[var(--warning)]" />}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] uppercase tracking-widest">
                      {p.ready ? (
                        <span className="text-[oklch(0.78_0.16_155)]">Ready</span>
                      ) : p.connected ? (
                        <span className="text-muted-foreground">Getting ready</span>
                      ) : (
                        <span className="text-[var(--warning)]">Offline</span>
                      )}
                      {isYou && <span className="text-primary">· you</span>}
                    </div>
                  </div>
                </div>
                {p.ready && (
                  <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-[oklch(0.75_0.18_155)]/20">
                    <Check className="h-2.5 w-2.5 text-[oklch(0.8_0.18_155)]" />
                  </span>
                )}
              </motion.div>
            );
          })}

          {Array.from({ length: Math.max(0, meta.min - players.length) }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="grid place-items-center rounded-2xl border border-dashed border-white/10 p-3.5 text-[11px] text-muted-foreground/60"
            >
              Waiting for a player
            </div>
          ))}
        </div>
      </div>

      <BroadcastLink roomCode={roomCode} />

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/8 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-3.5 md:px-8">
          <button
            onClick={() => {
              sfx.select();
              playerReady();
            }}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-5 py-3.5 font-display text-sm font-bold transition-colors ${
              youReady
                ? "border-primary/60 bg-primary/15 text-primary"
                : "border-white/12 hover:bg-white/[0.04]"
            }`}
          >
            {youReady ? <Check className="h-4 w-4" /> : null}
            {youReady ? "You're ready" : "Ready up"}
          </button>
          <button
            onClick={() => {
              if (!canStart) return;
              sfx.start();
              hostStartGame();
            }}
            disabled={!canStart}
            title={isHost ? startHint : "Only the host can start"}
            className="inline-flex flex-[1.4] items-center justify-center gap-2 rounded-xl bg-primary-gradient px-5 py-3.5 font-display text-base font-bold text-primary-foreground shadow-lock transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:scale-100"
          >
            <Play className="h-4 w-4" fill="currentColor" />
            {isHost ? startHint : "Waiting for the host"}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmLeave}
        title="Leave this room?"
        message="You'll be disconnected and can rejoin with the code if the room is still open."
        onConfirm={() => {
          setConfirmLeave(false);
          resetGame();
        }}
        onCancel={() => setConfirmLeave(false)}
      />
    </div>
  );
}

function BroadcastLink({ roomCode }: { roomCode: string }) {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const broadcastUrl = `${origin}/broadcast/${roomCode}`;

  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-primary/[0.06] px-4 py-3">
      <Eye className="h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold">Broadcast view</div>
        <div className="text-[11px] text-muted-foreground">
          A read-only screen for a projector, Zoom or livestream.
        </div>
      </div>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(broadcastUrl).then(() => {
            sfx.correct();
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          });
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/[0.04]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
