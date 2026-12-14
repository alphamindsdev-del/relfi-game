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
import { relfiSocket } from "../lib/ws";

const MODE_META: Record<string, { label: string; min: number; blurb: string }> = {
  solo: { label: "Solo", min: 1, blurb: "You alone against the pattern" },
  seer_skeptic: { label: "Seer & Skeptic", min: 2, blurb: "Two players, one clue, one doubter" },
  multiplayer_seer: { label: "Party of Seers", min: 3, blurb: "3 to 6 players, one Seer per round" },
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
  const botFill = useGame((s) => s.botFill);
  const setBotFill = useGame((s) => s.setBotFill);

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

  // Seat the house bots once the room socket is live. They are added by the
  // host, so the room opens with a full table ready to start.
  useEffect(() => {
    if (!connected || !botFill || !isHost) return;
    for (let i = 0; i < botFill; i++) relfiSocket.send({ type: "host:add_bot" });
    setBotFill(0);
  }, [connected, botFill, isHost, setBotFill]);

  const startHint = !connected
    ? "Reconnecting…"
    : need > 0
      ? `Need ${need} more player${need === 1 ? "" : "s"}`
      : !nonHostReady && mode !== "solo"
        ? "Waiting for everyone to ready up"
        : "Start the game";

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-4 pb-24 pt-[4rem] md:h-[100dvh] md:px-6 md:pb-2">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-black tracking-tight md:text-4xl">
            Get everyone in
          </h1>
          <div className="mt-1 flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
            <span className={`inline-flex h-1.5 w-1.5 rounded-full ${connected ? "bg-[#58cc02]" : "bg-[var(--warning)]"}`} />
            {connected ? "Room is open. Share the code." : "Connecting to the room…"}
          </div>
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

      <div className="mt-3 grid shrink-0 gap-3 lg:grid-cols-[1.3fr_1fr]">
        <RoomCodeDisplay code={roomCode} />

        <div className="panel flex flex-col justify-between gap-3 p-3.5 sm:p-4">
          <div>
            <div className="eyebrow">This game</div>
            <div className="mt-1 font-display text-xl font-bold">{meta.label}</div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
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
            <div className="space-y-2 border-t border-white/8 pt-3">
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
          ) : null}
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

      <div className="mt-3 flex min-h-0 flex-1 flex-col">
        <div className="mb-2 flex shrink-0 items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <span className="eyebrow">Seats</span>
          <span className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {players.length}
          </span>
        </div>

        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 content-start gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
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
                className={`panel relative overflow-hidden p-2.5 ${
                  isYou ? "ring-1 ring-primary/40" : ""
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.name} hue={p.avatarHue} size={32} connected={p.connected} />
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
              className="grid place-items-center rounded-2xl border border-dashed border-white/10 p-2.5 text-[11px] text-muted-foreground/60"
            >
              Waiting for a player
            </div>
          ))}
        </div>
      </div>

      <BroadcastLink roomCode={roomCode} />

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#e5e5e5] bg-white px-4 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-3 md:static md:z-auto md:mt-3 md:shrink-0 md:border-t-0 md:px-0 md:pb-0 md:pt-0">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2.5">
          <button
            onClick={() => {
              sfx.select();
              playerReady();
            }}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 font-display text-sm font-extrabold uppercase tracking-[0.04em] transition-colors ${
              youReady
                ? "border-[#b8e986] bg-[#eefbd9] text-[#3f8a00]"
                : "border-[#e5e5e5] text-[#1cb0f6] hover:bg-[#f7f7f7]"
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
            className="inline-flex flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-4 py-3 font-display text-base font-extrabold uppercase tracking-[0.04em] text-primary-foreground disabled:cursor-not-allowed disabled:bg-[#e5e5e5] disabled:text-[#afafaf] disabled:shadow-none"
          >
            <Play className="h-4 w-4" fill="currentColor" />
            {isHost ? startHint : "Waiting for the host"}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmLeave}
        title="Leave this room?"
        message="You can rejoin with the code if the room is still open."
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
    <div className="mt-2 flex flex-wrap items-center gap-2.5 rounded-2xl border border-primary/20 bg-primary/[0.06] px-3 py-2">
      <Eye className="h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 text-xs font-semibold">Broadcast view</div>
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
