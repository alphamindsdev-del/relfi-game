import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  X,
} from "lucide-react";
import { useVoiceRoom } from "../voice/voice-store";
import { sfx } from "../audio/sound";

/**
 * Compact header control for the voice table. It sits beside the game sound
 * toggles, but it is a separate channel: muting the game never mutes the mic,
 * and leaving voice never changes the game audio settings.
 */
export function VoiceHeaderControl({ roomCode }: { roomCode: string }) {
  const status = useVoiceRoom((s) => s.status);
  const muted = useVoiceRoom((s) => s.muted);
  const panelOpen = useVoiceRoom((s) => s.panelOpen);
  const join = useVoiceRoom((s) => s.join);
  const setPanelOpen = useVoiceRoom((s) => s.setPanelOpen);
  const unlockAudio = useVoiceRoom((s) => s.unlockAudio);
  const [setupOpen, setSetupOpen] = useState(false);

  const live = status === "live";
  const busy = status === "joining";

  useEffect(() => {
    if (!panelOpen || !live) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanelOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen, live, setPanelOpen]);

  let label = "Voice";
  let ariaLabel = "Join voice table";
  if (busy) {
    label = "Joining";
    ariaLabel = "Joining voice table";
  } else if (live) {
    label = muted ? "Muted" : "Voice on";
    ariaLabel = muted ? "Voice controls, microphone muted" : "Voice controls, microphone on";
  } else if (status === "error") {
    label = "Retry voice";
    ariaLabel = "Retry voice table";
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (busy) return;
          sfx.click();
          if (live) {
            if (!panelOpen) void unlockAudio();
            setPanelOpen(!panelOpen);
          } else {
            setSetupOpen(true);
          }
        }}
        disabled={busy}
        aria-label={ariaLabel}
        aria-expanded={live ? panelOpen : undefined}
        title={
          live
            ? "Voice table controls"
            : busy
              ? "Connecting to voice…"
              : "Join the voice table"
        }
        className={`glass-panel flex h-9 items-center gap-1.5 rounded-full px-2.5 text-ink transition-colors hover:bg-[#fff1a8] disabled:cursor-wait ${
          live && muted ? "!bg-[#fff1a8]" : live ? "!bg-[#ddf7fa]" : "bg-white"
        }`}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : live ? (
          muted ? (
            <MicOff className="h-4 w-4 text-[#b3141d]" />
          ) : (
            <Mic className="h-4 w-4 text-[#08717d]" />
          )
        ) : (
          <Headphones className="h-4 w-4" />
        )}
        <span className="hidden font-label text-[10px] uppercase leading-none tracking-[0.06em] sm:inline">
          {label}
        </span>
        {live && (
          <span
            className={`h-2 w-2 shrink-0 rounded-full border border-ink ${
              muted ? "bg-[#ffd400]" : "animate-heartbeat bg-[#1fc8dc]"
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {panelOpen && live && (
        <>
          <button
            type="button"
            aria-label="Close voice controls"
            className="fixed inset-0 z-40 cursor-default"
            tabIndex={-1}
            onClick={() => setPanelOpen(false)}
          />
          <div className="panel absolute right-0 top-[calc(100%+0.65rem)] z-50 w-[min(19.5rem,calc(100vw-2rem))] p-3 text-left">
            <VoicePanelBody onClose={() => setPanelOpen(false)} />
          </div>
        </>
      )}
      <VoiceSetupModal open={setupOpen} roomCode={roomCode} onClose={() => setSetupOpen(false)} />
    </div>
  );
}

/**
 * Lobby card that makes the voice table easy to find before the round starts.
 */
export function VoiceTableCard({ roomCode }: { roomCode: string }) {
  const status = useVoiceRoom((s) => s.status);
  const error = useVoiceRoom((s) => s.error);
  const [setupOpen, setSetupOpen] = useState(false);

  // Joining replaces the setup card with the live panel, so the modal is
  // unmounted before its own close effect can run. Clear the flag here so it
  // does not pop back open when the player later leaves voice.
  useEffect(() => {
    if (status === "live") setSetupOpen(false);
  }, [status]);

  if (status === "live") {
    return (
      <section className="panel px-4 py-3">
        <VoicePanelBody />
      </section>
    );
  }

  const busy = status === "joining";
  return (
    <section className="panel flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <VoiceSetupModal open={setupOpen} roomCode={roomCode} onClose={() => setSetupOpen(false)} />
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-[#ddf7fa] text-ink shadow-[2px_2px_0_#101012]">
          <Headphones className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="font-display text-base leading-tight">Voice table</div>
          <p className="mt-0.5 text-xs font-medium leading-snug text-muted-foreground">
            Hear each other while you play. Headphones help. The music dips while voice is on.
          </p>
          {error && (
            <p className="mt-1 flex items-start gap-1.5 text-xs font-bold text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          sfx.click();
          setSetupOpen(true);
        }}
        disabled={busy}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 font-label text-[11px] uppercase tracking-[0.05em] text-ink shadow-[0_3px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-[0_1px_0_#101012] disabled:cursor-wait disabled:opacity-70"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
        {busy ? "Connecting…" : status === "error" ? "Try again" : "Join voice"}
      </button>
    </section>
  );
}

function micHelpText(name: string | undefined): string {
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "The microphone is blocked for this site. Open the lock or microphone icon in the browser address bar, set Microphone to Allow, then test again. On a phone, open the browser site settings and allow the microphone.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone was found. Connect a headset or microphone, check the device is switched on, then test again.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Another app or browser tab is using your microphone. Close it and test again.";
  }
  return "The microphone could not be opened. Check your device settings and test again.";
}

/**
 * Voice check: ask for the microphone, show a live level meter so the player can
 * see the mic is working, then join the table. This makes browser and device
 * permission problems visible before the game starts.
 */
function VoiceSetupModal({
  open,
  roomCode,
  onClose,
}: {
  open: boolean;
  roomCode: string;
  onClose: () => void;
}) {
  const status = useVoiceRoom((s) => s.status);
  const error = useVoiceRoom((s) => s.error);
  const join = useVoiceRoom((s) => s.join);
  const [perm, setPerm] = useState<"idle" | "asking" | "granted" | "denied">("idle");
  const [permError, setPermError] = useState("");
  const [level, setLevel] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  function stopTest() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setLevel(0);
  }

  useEffect(() => {
    if (status === "live" && open) {
      stopTest();
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, open]);

  useEffect(() => {
    if (!open) {
      stopTest();
      setPerm("idle");
      setPermError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => stopTest(), []);

  async function testMic() {
    setPerm("asking");
    setPermError("");
    stopTest();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error("no mediaDevices"), { name: "NotFoundError" })
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      // Keep the test stream only while the dialog is open.
      streamRef.current = stream;
      const AudioCtor = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtor();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setLevel(Math.min(1, sum / data.length / 45));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setPerm("granted");
    } catch (e: any) {
      setPerm("denied");
      setPermError(micHelpText(e?.name));
    }
  }

  async function enterTable() {
    stopTest();
    await join(roomCode);
  }

  if (!open) return null;
  const joining = status === "joining";

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 px-3 py-6 backdrop-blur-sm" onClick={onClose}>
      <div
        className="panel w-full max-w-md p-5 text-left"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Voice check"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="eyebrow text-primary">Voice table</div>
            <h2 className="mt-0.5 font-display text-xl font-extrabold leading-tight">Check your microphone first</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice check"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-ink hover:bg-[#fff1a8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-3 space-y-2 text-xs font-medium leading-relaxed text-ink/80">
          <li><strong>1.</strong> Tap <strong>Test my microphone</strong> and choose Allow when the browser asks.</li>
          <li><strong>2.</strong> Speak. The bar moves when your mic works.</li>
          <li><strong>3.</strong> Tap <strong>Join voice table</strong>. Use headphones to stop echo.</li>
        </ol>

        <div className="mt-4 rounded-2xl border-2 border-ink/15 bg-white p-3">
          {perm === "granted" ? (
            <div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#08717d]"><Check className="h-3.5 w-3.5" /> Microphone is on</span>
                <span className="text-muted-foreground">Speak now</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
                <div
                  className="h-full rounded-full bg-[#1fc8dc] transition-[width] duration-100"
                  style={{ width: `${Math.max(4, Math.round(level * 100))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
                If the bar does not move, pick another microphone in your device settings or check it is not muted.
              </p>
            </div>
          ) : perm === "denied" ? (
            <p className="text-xs font-bold leading-relaxed text-destructive">{permError}</p>
          ) : (
            <button
              type="button"
              onClick={() => void testMic()}
              disabled={perm === "asking"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-[#fff1a8] px-4 py-2.5 text-xs font-bold text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#ffe97a] active:translate-y-[2px] active:shadow-none disabled:opacity-60"
            >
              {perm === "asking" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              {perm === "asking" ? "Waiting for permission…" : "Test my microphone"}
            </button>
          )}
        </div>

        {error && (
          <p className="mt-3 flex items-start gap-1.5 rounded-xl border-2 border-destructive/30 bg-[#fff1f1] px-2.5 py-2 text-[11px] font-bold leading-snug text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void enterTable()}
            disabled={joining || perm !== "granted"}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-gradient px-4 py-3 font-display text-sm font-bold uppercase tracking-[0.05em] text-primary-foreground disabled:opacity-50"
          >
            {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Headphones className="h-4 w-4" />}
            {joining ? "Connecting to voice…" : "Join voice table"}
          </button>
          <p className="text-center text-[10px] font-medium leading-snug text-muted-foreground">
            No microphone yet? Join after testing the mic. If the browser blocks it, allow the microphone from the icon in the address bar.
          </p>
        </div>
      </div>
    </div>
  );
}

function VoicePanelBody({
  onClose,
  onDone,
}: {
  onClose?: () => void;
  onDone?: () => void;
}) {
  const muted = useVoiceRoom((s) => s.muted);
  const participants = useVoiceRoom((s) => s.participants);
  const error = useVoiceRoom((s) => s.error);
  const needsAudioUnlock = useVoiceRoom((s) => s.needsAudioUnlock);
  const leave = useVoiceRoom((s) => s.leave);
  const toggleMute = useVoiceRoom((s) => s.toggleMute);
  const unlockAudio = useVoiceRoom((s) => s.unlockAudio);

  const finish = () => {
    onDone?.();
    onClose?.();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`h-2 w-2 shrink-0 rounded-full border border-ink ${
                muted ? "bg-[#ffd400]" : "animate-heartbeat bg-[#1fc8dc]"
              }`}
            />
            <span className="font-display text-base leading-none">Voice on</span>
            <span className="font-label text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              {participants.length} in room
            </span>
          </div>
          <p className="mt-1 text-[11px] font-medium leading-snug text-muted-foreground">
            Game music is dipped. Headphones help stop echo.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice controls"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-ink transition-colors hover:bg-[#fff1a8]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {error && (
        <p className="flex items-start gap-1.5 rounded-xl border-2 border-destructive/30 bg-[#fff1f1] px-2.5 py-2 text-[11px] font-bold leading-snug text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {needsAudioUnlock && (
        <button
          type="button"
          onClick={() => void unlockAudio()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-[#fff1a8] px-3 py-2 text-xs font-bold text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#ffe97a] active:translate-y-[2px] active:shadow-none"
        >
          <Headphones className="h-4 w-4" />
          Tap to hear the voice table
        </button>
      )}

      {participants.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {participants.map((p) => (
            <span
              key={p.id}
              className={`inline-flex max-w-full items-center gap-1 rounded-full border-2 px-2 py-0.5 text-[11px] font-bold ${
                p.self ? "border-primary bg-[#fffbe8] text-ink" : "border-ink/15 bg-white text-ink"
              }`}
            >
              {p.muted ? (
                <MicOff className="h-3 w-3 shrink-0 text-[#b3141d]" />
              ) : (
                <Mic className="h-3 w-3 shrink-0 text-[#08717d]" />
              )}
              <span className="truncate">{p.self ? "You" : p.name}</span>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            sfx.tick();
            void toggleMute();
          }}
          className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-ink px-3 py-2 font-label text-[11px] uppercase tracking-[0.04em] text-ink shadow-[0_2px_0_#101012] transition-colors active:translate-y-[2px] active:shadow-none ${
            muted ? "bg-[#1fc8dc] hover:bg-[#3ad4e6]" : "bg-white hover:bg-[#fff1a8]"
          }`}
        >
          {muted ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          {muted ? "Unmute mic" : "Mute mic"}
        </button>
        <button
          type="button"
          onClick={() => {
            sfx.click();
            leave();
            finish();
          }}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-white px-3 py-2 font-label text-[11px] uppercase tracking-[0.04em] text-destructive shadow-[0_2px_0_#101012] transition-colors hover:bg-[#ffe3e5] active:translate-y-[2px] active:shadow-none"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          Leave
        </button>
      </div>
    </div>
  );
}
