import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { BookOpen, X } from "lucide-react";

import { SoundToggle } from "../components/SoundToggle";
import { VoiceHeaderControl } from "../components/VoiceRoom";
import { JoinRequests } from "../components/JoinRequests";
import { Background } from "../components/Background";
import { AdminTools } from "../components/AdminTools";
import { Avatar } from "../components/Avatar";
import { ProfileContent } from "../components/ProfileContent";
import { Landing } from "../screens/Landing";
import { Lobby } from "../screens/Lobby";
import { Statement } from "../screens/Statement";
import { Reveal } from "../screens/Reveal";
import { LeaderboardScreen } from "../screens/LeaderboardScreen";
import { Final } from "../screens/Final";
import { useGame } from "./store";
import { useAuth } from "./auth-store";
import { useUi } from "./ui-store";
import { relfiSocket } from "../lib/ws";
import { useVoiceRoom } from "../voice/voice-store";
import { sfx, unlockAudio } from "../audio/sound";
import {
  ensureMusicPlaying,
  resumeMusic,
  suspendMusic,
  setIntensity,
  setMood,
  setTrack as applyMusicTrack,
  startMusic,
  stopMusic,
  type Mood,
} from "../audio/music";
import { cn } from "@/game/lib/utils";

export type RelFiGameProps = {
  mode?: "standalone" | "embedded";
  containerMode?: "fullscreen" | "contained";
  authToken?: string;
};

const PHASE_MOOD: Record<string, Mood> = {
  landing: "intro",
  lobby: "lobby",
  statement: "tension",
  reveal: "reveal",
  leaderboard: "lobby",
  final: "final",
};

const PHASE_TINT: Record<string, string> = {
  landing: "verdant",
  lobby: "cyan",
  statement: "amber",
  reveal: "rose",
  leaderboard: "verdant",
  final: "verdant",
};

const PHASE_LABEL: Record<string, string> = {
  lobby: "Waiting room",
  statement: "In play",
  reveal: "Reveal",
  leaderboard: "Standings",
  final: "Final",
};

export function RelFiGame({ mode = "standalone", containerMode = "fullscreen" }: RelFiGameProps) {
  const phase = useGame((s) => s.phase);
  const roundIndex = useGame((s) => s.roundIndex);
  const setPhase = useGame((s) => s.setPhase);
  const applyWsEvent = useGame((s) => s.applyWsEvent);
  const tryReconnect = useGame((s) => s.tryReconnect);
  const musicOn = useGame((s) => s.musicOn);
  const musicTrack = useGame((s) => s.musicTrack);
  const soundOn = useGame((s) => s.soundOn);
  const roomCode = useGame((s) => s.roomCode);
  const roomId = useGame((s) => s.roomId);
  const gameMode = useGame((s) => s.mode);
  const botCount = useGame((s) => s.botCount);
  const joinPending = useGame((s) => s.joinPending);
  const user = useAuth((s) => s.user);
  const loadSession = useAuth((s) => s.loadSession);
  const initialized = useAuth((s) => s.initialized);
  const setLandingPanel = useUi((s) => s.setLandingPanel);
  const [armed, setArmed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    loadSession().catch(() => {});
  }, [loadSession]);

  useEffect(() => {
    if (initialized && phase === "landing") {
      tryReconnect();
    }
  }, [initialized]);

  useEffect(() => {
    const unsub = relfiSocket.onServerEvent((event) => {
      applyWsEvent(event);
    });
    return unsub;
  }, [applyWsEvent]);

  useEffect(() => {
    if (mode === "embedded" && phase === "landing" && initialized) setPhase("lobby");
  }, [mode, phase, setPhase, initialized]);

  // Panels belong to the landing screen. Reset them once play starts.
  useEffect(() => {
    if (phase !== "landing") setLandingPanel("idle");
  }, [phase, setLandingPanel]);

  // The voice table exists only for real friend rooms. Leaving the room, or
  // starting a new room, closes the old voice call so the mic never lingers.
  const voiceAvailable =
    phase !== "landing" &&
    !!roomCode &&
    roomCode !== "LOCAL" &&
    !!roomId &&
    gameMode !== "solo" &&
    gameMode !== "" &&
    botCount === 0 &&
    !joinPending;
  const voiceRoomKey = voiceAvailable ? roomCode : "";
  useEffect(() => {
    const voice = useVoiceRoom.getState();
    if (voice.joinedRoom !== voiceRoomKey || (!voiceRoomKey && voice.status !== "idle")) {
      voice.leave();
    }
  }, [voiceRoomKey]);

  // Every screen opens at the top, even after a scroll on the screen before.
  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo(0, 0);
  }, [phase]);

  // Browsers only allow audio after a gesture. Arm the score inside the first
  // tap so phone browsers let the track start.
  useEffect(() => {
    if (armed) return;
    const arm = () => {
      unlockAudio();
      const state = useGame.getState();
      if (state.musicOn) {
        applyMusicTrack(state.musicTrack);
        const nextMood = PHASE_MOOD[state.phase] ?? "intro";
        startMusic(nextMood);
        setMood(nextMood);
      }
      setArmed(true);
    };
    window.addEventListener("pointerdown", arm, { once: true, capture: true });
    window.addEventListener("keydown", arm, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", arm, true);
      window.removeEventListener("keydown", arm, true);
    };
  }, [armed]);

  useEffect(() => {
    if (!armed) return;
    if (!musicOn) {
      stopMusic();
      return;
    }
    const mood = PHASE_MOOD[phase] ?? "intro";
    unlockAudio();
    applyMusicTrack(musicTrack);
    startMusic(mood);
    setMood(mood);
    setIntensity(
      phase === "statement" ? 0.62 : phase === "reveal" ? 0.95 : phase === "final" ? 0.8 : 0.3
    );
  }, [armed, musicOn, phase, musicTrack]);

  // If the browser blocked the first play, retry inside the next tap or when
  // the page becomes visible again. Hidden tabs and closed pages pause the
  // song at once, so it never plays on in the background.
  useEffect(() => {
    if (!armed) return;
    const retry = () => {
      if (useGame.getState().musicOn) ensureMusicPlaying();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        if (useGame.getState().musicOn) resumeMusic();
        retry();
      } else {
        suspendMusic();
      }
    };
    const onPageHide = () => suspendMusic();
    const onPageShow = () => {
      if (useGame.getState().musicOn) retry();
    };
    window.addEventListener("pointerdown", retry, true);
    window.addEventListener("keydown", retry, true);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("beforeunload", onPageHide);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pointerdown", retry, true);
      window.removeEventListener("keydown", retry, true);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("beforeunload", onPageHide);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [armed]);

  useEffect(() => {
    if (!soundOn) {
      sfx.stopCelebration();
      return;
    }
    if (phase === "statement") sfx.whoosh();
  }, [phase, soundOn]);

  const inGame = phase !== "landing";

  return (
    <div
      className={cn(
        "relfi-root relative isolate overflow-x-hidden",
        phase === "landing"
          ? "min-h-[100dvh]"
          : "min-h-[100dvh] md:h-[100dvh] md:overflow-hidden",
        containerMode === "fullscreen" ? "" : "min-h-[720px] rounded-3xl"
      )}
    >
      <Background tint={PHASE_TINT[phase] ?? "verdant"} />

      <header className="fixed inset-x-0 top-0 z-40">
        {/* soft yellow scrim so scrolling content never collides with the logo */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#ffd400] via-[#ffd400]/85 to-transparent"
          aria-hidden="true"
        />
        <div className="relative mx-auto flex h-[3.75rem] max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
          <Link
            to="/"
            className="group inline-flex items-center gap-2.5"
            onClick={() => {
              if (inGame) return;
              sfx.click();
            }}
          >
            <span className="flex flex-col leading-none">
              <span className="wordmark text-[1.6rem]">REL·FI</span>
              <span className="mt-1 font-label text-[6.5px] uppercase tracking-[0.24em] text-ink/70">
                Insight Games
              </span>
            </span>
            {inGame && (
              <span className="ml-1.5 hidden items-center gap-2 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                <span className="eyebrow text-ink/75">{PHASE_LABEL[phase] ?? phase}</span>
                {phase !== "lobby" && phase !== "final" && (
                  <span className="rounded-full border-2 border-ink bg-white px-2 py-0.5 font-label text-[10px] leading-none text-ink">
                    R{roundIndex + 1}
                  </span>
                )}
              </span>
            )}
          </Link>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {voiceAvailable && <VoiceHeaderControl roomCode={roomCode} />}
            <Link
              to="/tutorial"
              title="How to play"
              aria-label="How to play"
              data-tour="how-to-play"
              className="glass-panel grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-[#fff1a8]"
            >
              <BookOpen className="h-4 w-4" />
            </Link>
            <AdminTools />
            <SoundToggle />
            {user ? (
              <button
                type="button"
                data-tour="account"
                onClick={() => {
                  sfx.click();
                  if (!inGame) setLandingPanel("profile");
                  else setProfileOpen(true);
                }}
                className="ml-0.5 shrink-0 pr-0.5"
                title="Your profile"
                aria-label="Open your profile"
              >
                <Avatar
                  name={user.display_name}
                  hue={user.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360}
                  size={32}
                  avatarUrl={user.avatar_url}
                />
              </button>
            ) : (
              !inGame && (
                <button
                  type="button"
                  data-tour="account"
                  onClick={() => {
                    sfx.click();
                    setLandingPanel("login");
                  }}
                  className="glass-panel ml-0.5 h-9 shrink-0 rounded-full px-3 font-label text-[10px] uppercase tracking-[0.08em] text-ink transition-colors hover:bg-[#fff1a8] sm:px-3.5 sm:text-[11px]"
                >
                  Sign in
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <JoinRequests />

      <AnimatePresence mode="wait">
        <motion.div
          key={phase}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.4, ease: [0.2, 0.9, 0.3, 1] }}
          className="relative"
        >
          {phase === "landing" && <Landing />}
          {phase === "lobby" && <Lobby />}
          {phase === "statement" && <Statement />}
          {phase === "reveal" && <Reveal />}
          {phase === "leaderboard" && <LeaderboardScreen />}
          {phase === "final" && <Final />}
        </motion.div>
      </AnimatePresence>

      {profileOpen && user && (
        <div
          className="fixed inset-0 z-[65] grid place-items-center overflow-y-auto bg-black/60 px-3 py-6 backdrop-blur-sm"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="panel w-full max-w-lg p-4 sm:p-5"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Your profile"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-[1.5rem] font-extrabold leading-tight">
                Your profile
              </h2>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ProfileContent onClose={() => setProfileOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
