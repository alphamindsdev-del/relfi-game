import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";

import { SoundToggle } from "../components/SoundToggle";
import { Background } from "../components/Background";
import { AdminTools } from "../components/AdminTools";
import { Avatar } from "../components/Avatar";
import { Landing } from "../screens/Landing";
import { Lobby } from "../screens/Lobby";
import { RoleReveal } from "../screens/RoleReveal";
import { Statement } from "../screens/Statement";
import { Reveal } from "../screens/Reveal";
import { LeaderboardScreen } from "../screens/LeaderboardScreen";
import { Final } from "../screens/Final";
import { useGame } from "./store";
import { useAuth } from "./auth-store";
import { useUi } from "./ui-store";
import { relfiSocket } from "../lib/ws";
import { sfx, unlockAudio } from "../audio/sound";
import { setIntensity, setMood, startMusic, stopMusic, type Mood } from "../audio/music";
import { cn } from "@/game/lib/utils";

export type RelFiGameProps = {
  mode?: "standalone" | "embedded";
  containerMode?: "fullscreen" | "contained";
  authToken?: string;
};

const PHASE_MOOD: Record<string, Mood> = {
  landing: "intro",
  lobby: "lobby",
  "role-reveal": "tension",
  statement: "tension",
  reveal: "reveal",
  leaderboard: "lobby",
  final: "final",
};

const PHASE_TINT: Record<string, string> = {
  landing: "verdant",
  lobby: "cyan",
  "role-reveal": "amber",
  statement: "amber",
  reveal: "rose",
  leaderboard: "verdant",
  final: "verdant",
};

const PHASE_LABEL: Record<string, string> = {
  lobby: "Waiting room",
  "role-reveal": "Roles",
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
  const soundOn = useGame((s) => s.soundOn);
  const user = useAuth((s) => s.user);
  const loadSession = useAuth((s) => s.loadSession);
  const initialized = useAuth((s) => s.initialized);
  const setLandingPanel = useUi((s) => s.setLandingPanel);
  const [armed, setArmed] = useState(false);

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

  // Browsers only allow audio after a gesture. Arm the score on the first one.
  useEffect(() => {
    if (armed) return;
    const arm = () => {
      unlockAudio();
      setArmed(true);
    };
    window.addEventListener("pointerdown", arm, { once: true });
    window.addEventListener("keydown", arm, { once: true });
    return () => {
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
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
    startMusic(mood);
    setMood(mood);
    setIntensity(
      phase === "statement" ? 0.62 : phase === "reveal" ? 0.95 : phase === "final" ? 0.8 : 0.3
    );
  }, [armed, musicOn, phase]);

  useEffect(() => {
    if (!soundOn) return;
    if (phase === "role-reveal" || phase === "statement") sfx.whoosh();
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
        {/* soft scrim so scrolling content never collides with the logo */}
                  <div
            className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white via-white/80 to-transparent"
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
            <span className="font-display text-lg font-extrabold uppercase tracking-[0.14em] text-foreground">
              REL<span className="text-primary">·</span>FI
            </span>
            {inGame && (
              <span className="ml-1 hidden items-center gap-2 sm:flex">
                <span className="h-1 w-1 rounded-full bg-white/25" />
                <span className="eyebrow">{PHASE_LABEL[phase] ?? phase}</span>
                {phase !== "lobby" && phase !== "final" && (
                  <span className="rounded-full border-2 border-[#e5e5e5] px-2 py-0.5 text-[10px] font-extrabold text-muted-foreground">
                    R{roundIndex + 1}
                  </span>
                )}
              </span>
            )}
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              to="/tutorial"
              title="How to play"
              className="glass-panel inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">How to play</span>
            </Link>
            <AdminTools />
            <SoundToggle />
            {user ? (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  if (!inGame) setLandingPanel("profile");
                }}
                className="ml-0.5 shrink-0 pr-0.5"
                title={inGame ? user.display_name : "Your profile"}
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
                  onClick={() => {
                    sfx.click();
                    setLandingPanel("login");
                  }}
                  className="ml-0.5 shrink-0 rounded-full border-2 border-[#e5e5e5] px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.04em] text-[#1cb0f6] transition-colors hover:bg-[#f7f7f7] sm:px-3.5 sm:text-xs"
                >
                  Sign in
                </button>
              )
            )}
          </div>
        </div>
      </header>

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
          {phase === "role-reveal" && <RoleReveal />}
          {phase === "statement" && <Statement />}
          {phase === "reveal" && <Reveal />}
          {phase === "leaderboard" && <LeaderboardScreen />}
          {phase === "final" && <Final />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
