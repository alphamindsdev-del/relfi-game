import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Play,
  Radio,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { RoomCodeDisplay } from "../components/RoomCodeDisplay";
import { Avatar } from "../components/Avatar";
import { ConfirmModal } from "../components/ConfirmModal";
import { VoiceTableCard } from "../components/VoiceRoom";
import { MusicPicker } from "../components/MusicPicker";
import { getTrack } from "../audio/music";
import { sfx } from "../audio/sound";
import { relfiSocket } from "../lib/ws";

const MODE_META: Record<string, { label: string; min: number }> = {
  solo: { label: "Solo", min: 1 },
  seer_skeptic: { label: "Seer & Skeptic", min: 2 },
  multiplayer_seer: { label: "Party of Seers", min: 3 },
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
  const botCount = useGame((s) => s.botCount);
  const musicTrack = useGame((s) => s.musicTrack);
  const track = getTrack(musicTrack);

  const youReady = players.find((p) => user && p.id === user.id)?.ready ?? false;
  const isHost = !!user && hostUserId === user.id;
  const meta = MODE_META[mode] ?? MODE_META.seer_skeptic;
  const nonHostReady = players.filter((p) => p.id !== hostUserId).every((p) => p.ready);
  const canStart = isHost && players.length >= meta.min && connected && (mode === "solo" || nonHostReady);
  const need = Math.max(0, meta.min - players.length);
  const showVoice = mode !== "solo" && mode !== "" && botCount === 0 && roomCode !== "LOCAL";

  const [dismissedError, setDismissedError] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [broadcastCopied, setBroadcastCopied] = useState(false);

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
      ? `Waiting for ${need} more player${need === 1 ? "" : "s"}`
      : !nonHostReady && mode !== "solo"
        ? "Waiting for everyone to get ready"
        : "";

  const settingsLine = `${timerSeconds}s round · ${maxRounds > 0 ? `${maxRounds} rounds` : "deck length"} · ${track.title}`;

  function copyBroadcast() {
    const url = `${window.location.origin}/broadcast/${roomCode}`;
    navigator.clipboard?.writeText(url).then(() => {
      sfx.correct();
      setBroadcastCopied(true);
      setTimeout(() => setBroadcastCopied(false), 1800);
    });
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-4 pb-32 pt-[4.75rem] md:px-6 md:pb-6">
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.8rem] font-extrabold leading-[1.05] sm:text-4xl">Get everyone in</h1>
          <p className="mt-2 text-sm font-medium text-foreground/70">
            {connected ? "Room is open. Share the code." : "Connecting to the room…"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={copyBroadcast}
              title={broadcastCopied ? "Broadcast link copied" : "Copy broadcast link"}
              aria-label="Copy broadcast link"
              className="glass-panel grid h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:bg-[#fff1a8]"
            >
              {broadcastCopied ? (
                <Check className="h-4 w-4 text-[#08717d]" />
              ) : (
                <Radio className="h-4 w-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            title="Leave room"
            aria-label="Leave room"
            className="glass-panel grid h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:border-destructive hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && !dismissedError && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border-2 border-ink bg-white p-3 text-sm font-bold text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            onClick={() => setDismissedError(true)}
            className="font-label text-[10px] uppercase tracking-[0.08em] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3">
        <RoomCodeDisplay code={roomCode} />

        <div className="panel px-4 py-3">
          {isHost ? (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-display text-lg leading-none">{meta.label}</span>
                  <span className="font-label text-[10px] uppercase tracking-[0.09em] text-muted-foreground">
                    {settingsLine}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 font-label text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  Settings
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <div className="mt-4 grid gap-4 border-t-2 border-ink/10 pt-3 sm:grid-cols-2">
                <div>
                  <div className="eyebrow mb-2">Round timer</div>
                  <div className="flex flex-wrap gap-1.5">
                    {TIMERS.map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          sfx.tick();
                          hostSetTimer(t);
                        }}
                        className={`rounded-lg border-2 px-2.5 py-1 font-label text-[11px] transition-colors ${
                          timerSeconds === t
                            ? "border-primary bg-[#fff1a8] text-ink"
                            : "border-ink/20 text-muted-foreground hover:bg-[#fff6d6]"
                        }`}
                      >
                        {t}s
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="eyebrow mb-2">Rounds</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROUNDS.map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          sfx.tick();
                          hostSetMaxRounds(r);
                        }}
                        className={`rounded-lg border-2 px-2.5 py-1 font-label text-[11px] transition-colors ${
                          maxRounds === r
                            ? "border-primary bg-[#fff1a8] text-ink"
                            : "border-ink/20 text-muted-foreground hover:bg-[#fff6d6]"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="eyebrow mb-2">Soundtrack · pick your vibe</div>
                  <MusicPicker />
                </div>
              </div>
            </details>
          ) : (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-lg leading-none">{meta.label}</span>
              <span className="font-label text-[10px] uppercase tracking-[0.09em] text-muted-foreground">
                {settingsLine}
              </span>
            </div>
          )}
        </div>

        {showVoice && <VoiceTableCard roomCode={roomCode} />}
      </div>

      <div className="mt-5 grid grid-cols-2 content-start gap-2 sm:grid-cols-3">
        {players.map((p, i) => {
          const isYou = !!user && p.id === user.id;
          return (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={`flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2.5 shadow-[0_3px_0_#101012] sm:gap-2.5 sm:px-3 ${
                isYou ? "border-primary" : "border-ink"
              }`}
            >
              <Avatar name={p.name} hue={p.avatarHue} size={32} connected={p.connected} />
              <div className="min-w-0 flex-1">
                <div className="break-words text-[13px] font-bold leading-tight sm:text-sm">{p.name}</div>
                <div className="mt-0.5 font-label text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
                  {isYou ? "You" : p.ready ? "Ready" : p.connected ? "Getting ready" : "Offline"}
                </div>
              </div>
              {p.ready && (
                <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 border-ink bg-[#1fc8dc] text-ink sm:h-5 sm:w-5">
                  <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" strokeWidth={3.5} />
                </span>
              )}
            </motion.div>
          );
        })}

        {Array.from({ length: Math.max(0, meta.min - players.length) }).map((_, i) => (
          <div
            key={`empty-${i}`}
            className="grid min-h-[62px] place-items-center rounded-2xl border-2 border-dashed border-ink/30 p-2.5 text-[11px] font-bold text-foreground/50"
          >
            Open seat
          </div>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-ink bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:sticky md:bottom-auto md:z-auto md:mt-auto md:border-t-0 md:bg-transparent md:px-0 md:pb-0 md:pt-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
          {isHost ? (
            <>
              {!canStart && startHint && (
                <p className="text-center text-xs font-bold text-foreground/75">{startHint}</p>
              )}
              <button
                onClick={() => {
                  if (!canStart) return;
                  sfx.start();
                  hostStartGame();
                }}
                disabled={!canStart}
                title={canStart ? "Start the game" : startHint}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-4 font-display text-base font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:cursor-not-allowed disabled:border-ink/20 disabled:bg-[#efe7d2] disabled:text-[#6b6559] disabled:opacity-100 disabled:shadow-none sm:text-lg"
              >
                <Play className="h-5 w-5" fill="currentColor" />
                Start game
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                if (youReady) return;
                sfx.select();
                playerReady();
              }}
              disabled={youReady}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 font-display text-[15px] font-bold uppercase tracking-[0.04em] transition-colors sm:text-base ${
                youReady
                  ? "cursor-default border-2 border-[#8fe3ec] bg-[#ddf7fa] text-[#08717d]"
                  : "bg-primary-gradient text-primary-foreground"
              }`}
            >
              {youReady ? (
                <>
                  <Check className="h-5 w-5" strokeWidth={3} />
                  You're ready. Waiting for the host.
                </>
              ) : (
                "Ready up"
              )}
            </button>
          )}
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
