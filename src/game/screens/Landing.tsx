import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Loader2,
  LogIn,
  Mail,
  Play,
  Send,
  Settings,
  Shield,
  Trophy,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { useUi } from "../state/ui-store";
import { sfx, unlockAudio } from "../audio/sound";
import { MUSIC_TRACKS, getTrack } from "../audio/music";
import { MusicPicker } from "../components/MusicPicker";
import { ProfileContent } from "../components/ProfileContent";
import { OnboardingTour, TOUR_START_EVENT } from "../components/OnboardingTour";
import * as api from "../lib/api";
import type { ApiDeck } from "../lib/types";

type PlayMode = "solo" | "bots" | "friends";

const PLAY_MODES: {
  id: PlayMode;
  label: string;
  note: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  color: string;
  ink: string;
}[] = [
  { id: "solo", label: "Solo", note: "1 player", Icon: User, color: "#FFD400", ink: "#101012" },
  { id: "bots", label: "With bots", note: "4 players", Icon: Bot, color: "#1FC8DC", ink: "#101012" },
  { id: "friends", label: "With friends", note: "2 to 6", Icon: Users, color: "#E5232E", ink: "#FFFFFF" },
];

const TIMER_PRESETS = [20, 30, 45, 60, 90];
const ROUND_PRESETS = [3, 5, 8, 10, 15];

export function Landing() {
  const createAndHost = useGame((s) => s.createAndHost);
  const joinByCode = useGame((s) => s.joinByCode);
  const user = useAuth((s) => s.user);
  const login = useAuth((s) => s.login);
  const signup = useAuth((s) => s.signup);
  const guest = useAuth((s) => s.guest);
  const authLoading = useAuth((s) => s.loading);
  const initialized = useAuth((s) => s.initialized);

  const panel = useUi((s) => s.landingPanel);
  const setPanel = useUi((s) => s.setLandingPanel);

  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const musicTrack = useGame((s) => s.musicTrack);
  const currentTrack = MUSIC_TRACKS.find((t) => t.id === musicTrack) || getTrack(musicTrack);
  const [decks, setDecks] = useState<ApiDeck[]>([]);
  const [decksLoading, setDecksLoading] = useState(false);
  const [deckError, setDeckError] = useState("");
  const [selectedDeckId, setSelectedDeckId] = useState("");
  const [playMode, setPlayMode] = useState<PlayMode | null>(null);
  const [friendMode, setFriendMode] = useState<"seer_skeptic" | "multiplayer_seer">("multiplayer_seer");
  const [timerSeconds, setTimerSeconds] = useState(45);
  const [gameRounds, setGameRounds] = useState(5);
  const [loading, setLoading] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [pendingJoinCode, setPendingJoinCode] = useState("");
  const [pendingStart, setPendingStart] = useState(false);

  useEffect(() => {
    if (panel !== "play" || !user) return;
    setDecksLoading(true);
    api
      .getDecks(true)
      .then((d) => {
        setDecks(d);
        setSelectedDeckId((current) => current || d[0]?.id || "");
      })
      .catch(() => setDeckError("Could not load decks. Check your connection and try again."))
      .finally(() => setDecksLoading(false));
  }, [panel, user]);

  useEffect(() => {
    if (!initialized) return;
    const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    const joinCode = params.get("join");
    if (joinCode && joinCode.length === 5) {
      if (user) {
        joinByCode(joinCode).catch(() => setPanel("join"));
      } else {
        setPendingJoinCode(joinCode);
        setPanel("login");
      }
    }
  }, [initialized]);

  useEffect(() => {
    useGame.setState({ timerSeconds });
  }, [timerSeconds]);

  useEffect(() => {
    useGame.setState({ maxRounds: gameRounds });
  }, [gameRounds]);

  function openPlay() {
    unlockAudio();
    sfx.start();
    if (!user) {
      setPendingStart(true);
      setPanel("login");
      return;
    }
    setPanel("play");
  }

  async function startGame() {
    if (!user) {
      setPendingStart(true);
      setPanel("login");
      return;
    }
    if (!playMode || !selectedDeckId) return;
    unlockAudio();
    sfx.start();
    setAuthError("");
    setLoading(true);
    try {
      let list = decks;
      if (!list.length) {
        list = await api.getDecks(true);
        setDecks(list);
      }
      const deck = list.find((d) => d.id === selectedDeckId) ?? list[0];
      if (!deck) {
        setAuthError("No published deck yet.");
        setLoading(false);
        return;
      }
      setSelectedDeckId(deck.id);
      if (playMode === "solo") await createAndHost(deck.id, "solo", 0);
      else if (playMode === "bots") await createAndHost(deck.id, "multiplayer_seer", 3);
      else await createAndHost(deck.id, friendMode, 0);
    } catch (e: any) {
      setAuthError(e.message || "Could not start the game");
    }
    setLoading(false);
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 5) return;
    setLoading(true);
    setJoinError("");
    if (!user) {
      setPendingJoinCode(code);
      setPanel("login");
      setLoading(false);
      return;
    }
    try {
      await joinByCode(code);
    } catch (e: any) {
      setJoinError(e.message || "Room not found");
    }
    setLoading(false);
  }

  async function afterAuth() {
    sfx.correct();
    if (pendingJoinCode) {
      const pending = pendingJoinCode;
      setPendingJoinCode("");
      await joinByCode(pending);
      return;
    }
    if (pendingStart) {
      setPendingStart(false);
      setPanel("play");
      return;
    }
    setPanel("idle");
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      await login(email, password);
      await afterAuth();
    } catch (e: any) {
      setAuthError(e.message || "Login failed");
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      await signup(email, password, displayName);
      await afterAuth();
    } catch (e: any) {
      setAuthError(e.message || "Signup failed");
    }
  }

  async function handleGuest(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const name = (displayName || "").trim();
    if (name.length < 2) {
      setAuthError("Enter a name with at least 2 characters.");
      return;
    }
    try {
      await guest(name);
      await afterAuth();
    } catch (err: any) {
      setAuthError(err.message || "Could not start guest play.");
    }
  }

  function openGuest() {
    setAuthError("");
    setAuthNotice("");
    setPendingStart(true);
    setPanel("guest");
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    setResetLoading(true);
    try {
      const res = await api.requestPasswordReset(email);
      setAuthNotice(res.message);
    } catch (err: any) {
      setAuthError(err.message || "Could not send the reset link");
    }
    setResetLoading(false);
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col px-5 pb-8 pt-[5.25rem] md:px-8">
      <div className="mx-auto my-auto grid w-full max-w-5xl items-center gap-10 py-6 sm:gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">
        {/* ── Hero ─────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="min-w-0"
        >
          <h1 className="max-w-xl font-display text-[2.35rem] font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-[2.9rem] lg:text-[3.3rem]">
            Map the Fiction.
            <span className="block text-primary [text-shadow:0.055em_0.055em_0_#1FC8DC]">Flip To Facts.</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] font-medium leading-relaxed text-foreground/75 sm:text-base lg:text-[17px]">
            One clue. One bluff. Lock your answer and take the tokens.
          </p>
        </motion.div>

        {/* ── Actions ──────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.7 }}
          className="panel w-full min-w-0 p-4 sm:p-6"
        >
          {panel === "idle" && (
            <div className="flex flex-col gap-3">
              <button
                onClick={openPlay}
                data-tour="play"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-5 py-4 font-display text-[17px] font-bold uppercase tracking-[0.04em] text-primary-foreground sm:text-lg"
              >
                <Play className="h-5 w-5" fill="currentColor" />
                Play
              </button>
              <button
                onClick={() => {
                  unlockAudio();
                  sfx.click();
                  setPanel("join");
                }}
                data-tour="join"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white px-5 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-ink transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] sm:text-base"
              >
                <LogIn className="h-4 w-4" />
                Join with a code
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={openGuest}
                  data-tour="guest"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/50 bg-transparent px-5 py-3 font-display text-[14px] font-bold uppercase tracking-[0.04em] text-ink/80 transition-colors hover:border-ink hover:bg-[#fff6d6] active:translate-y-[2px]"
                >
                  <User className="h-4 w-4" />
                  Play without an account
                </button>
              )}
              <Link
                to="/leaderboard"
                data-tour="leaderboard"
                className="mt-1 inline-flex items-center justify-center gap-1.5 py-1 font-label text-[11px] uppercase tracking-[0.08em] text-ink underline decoration-primary decoration-2 underline-offset-4 transition-colors hover:text-primary"
              >
                <Trophy className="h-4 w-4" />
                Token board
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {panel === "play" && user && (
            <div className="flex flex-col gap-5">
              <PanelHeader title="Play" onBack={() => setPanel("idle")} />

              <div className="grid grid-cols-3 gap-2">
                {PLAY_MODES.map((m) => {
                  const active = playMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        sfx.select();
                        setPlayMode(m.id);
                      }}
                      className={`flex flex-col items-center gap-2 rounded-2xl border-2 px-2 py-3.5 transition-colors active:translate-y-[2px] ${
                        active
                          ? "border-primary bg-[#fff1a8]"
                          : "border-ink bg-white hover:bg-[#fff6d6]"
                      }`}
                    >
                      <span
                        className="grid h-9 w-9 place-items-center rounded-xl border-2 border-ink shadow-[2px_2px_0_#101012]"
                        style={{ background: m.color, color: m.ink }}
                      >
                        <m.Icon className="h-4 w-4" strokeWidth={2.5} />
                      </span>
                      <span className="font-label text-[10px] uppercase tracking-[0.03em]">
                        {m.label}
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground">{m.note}</span>
                    </button>
                  );
                })}
              </div>

              {playMode && (
                <div className="flex flex-col gap-4">
                  <label className="block">
                    <span className="eyebrow">Deck</span>
                    {decksLoading ? (
                      <span className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading decks…
                      </span>
                    ) : deckError ? (
                      <span className="mt-2 block text-sm text-destructive">{deckError}</span>
                    ) : decks.length === 0 ? (
                      <span className="mt-2 block text-sm text-muted-foreground">
                        No published deck yet.
                      </span>
                    ) : (
                      <span className="relative mt-2 block">
                        <select
                          value={selectedDeckId}
                          onChange={(e) => {
                            sfx.select();
                            setSelectedDeckId(e.target.value);
                          }}
                          className="w-full appearance-none rounded-xl border-2 border-ink bg-white px-4 py-3 pr-10 text-sm font-semibold outline-none focus:border-primary"
                        >
                          {decks.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.title}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      </span>
                    )}
                  </label>

                  {playMode === "friends" && (
                    <div className="flex gap-2">
                      {(
                        [
                          { id: "seer_skeptic" as const, label: "2 players" },
                          { id: "multiplayer_seer" as const, label: "3 to 6 players" },
                        ]
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => {
                            sfx.tick();
                            setFriendMode(f.id);
                          }}
                          className={`flex-1 rounded-xl border-2 px-2 py-2 font-label text-[10px] uppercase tracking-[0.04em] transition-colors ${
                            friendMode === f.id
                              ? "border-primary bg-[#fff1a8] text-ink"
                              : "border-ink/20 text-muted-foreground hover:bg-[#fff6d6]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <details className="rounded-xl border-2 border-ink bg-[#fffdf5] px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-label text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                      Game settings
                      <ChevronDown className="h-4 w-4" />
                    </summary>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div>
                        <div className="eyebrow mb-2">Round timer</div>
                        <div className="flex flex-wrap gap-1.5">
                          {TIMER_PRESETS.map((t) => (
                            <button
                              key={t}
                              onClick={() => {
                                sfx.tick();
                                setTimerSeconds(t);
                              }}
                              className={`rounded-lg border-2 px-2.5 py-1.5 font-label text-[11px] transition-colors ${
                                timerSeconds === t
                                  ? "border-primary bg-[#fff1a8] text-ink"
                                  : "border-ink/20 text-muted-foreground hover:bg-white"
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
                          {ROUND_PRESETS.map((r) => (
                            <button
                              key={r}
                              onClick={() => {
                                sfx.tick();
                                setGameRounds(r);
                              }}
                              className={`rounded-lg border-2 px-2.5 py-1.5 font-label text-[11px] transition-colors ${
                                gameRounds === r
                                  ? "border-primary bg-[#fff1a8] text-ink"
                                  : "border-ink/20 text-muted-foreground hover:bg-white"
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 border-t-2 border-ink/10 pt-3">
                      <div className="eyebrow mb-2">Soundtrack · pick your vibe</div>
                      <MusicPicker columns={1} />
                    </div>
                  </details>

                  {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}

                  <button
                    onClick={startGame}
                    disabled={!selectedDeckId || loading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-4 font-display text-base font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-50 sm:text-lg"
                  >
                    {loading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Play className="h-5 w-5" fill="currentColor" />
                    )}
                    {playMode === "solo"
                      ? "Start solo"
                      : playMode === "bots"
                        ? "Play with bots"
                        : "Create room"}
                  </button>
                </div>
              )}
            </div>
          )}

          {panel === "join" && (
            <form onSubmit={handleJoin} className="flex flex-col gap-4">
              <PanelHeader title="Join a room" onBack={() => setPanel("idle")} />
              <p className="text-sm font-semibold text-muted-foreground">Enter the room code.</p>
              <input
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
                placeholder="ABC42"
                className="font-code w-full rounded-2xl border-2 border-ink bg-white px-4 py-5 text-center text-4xl tracking-[0.4em] outline-none transition-colors placeholder:text-ink/20 focus:border-primary"
              />
              {joinError && <p className="text-xs text-destructive">{joinError}</p>}
              <button
                type="submit"
                disabled={code.length !== 5 || loading}
                className="rounded-2xl bg-primary-gradient px-6 py-4 font-display text-base font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-50"
              >
                {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Enter room"}
              </button>
            </form>
          )}

          {panel === "login" && (
            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <PanelHeader title="Sign in" onBack={() => setPanel("idle")} />
              <Field label="Email">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                Sign in
              </button>
              <div className="mt-1 flex flex-col gap-2 text-center text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthNotice("");
                    setPanel("forgot");
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthNotice("");
                    setPanel("signup");
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  No account? Create one
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthNotice("");
                    setPanel("magic-link");
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Mail className="mr-1 inline h-3 w-3" /> Send me a magic link
                </button>
                <button
                  type="button"
                  onClick={openGuest}
                  className="text-ink underline decoration-primary decoration-2 underline-offset-4 hover:text-primary"
                >
                  Skip sign in. Play as a guest
                </button>
              </div>
            </form>
          )}

          {panel === "guest" && (
            <form onSubmit={handleGuest} className="flex flex-col gap-3">
              <PanelHeader
                title="Play as guest"
                onBack={() => {
                  setAuthError("");
                  setPanel("login");
                }}
              />
              <p className="text-sm font-semibold text-muted-foreground">
                No email needed. Enter a name and play. Guest points and history are not saved and leave the game after 24 hours.
              </p>
              <Field label="Display name">
                <input
                  type="text"
                  placeholder="How others see you"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                  minLength={2}
                  maxLength={30}
                  autoFocus
                />
              </Field>
              {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Play now
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError("");
                  setPanel("login");
                }}
                className="text-center text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                I have an account. Sign in
              </button>
            </form>
          )}

          {panel === "forgot" && (
            <form onSubmit={handleForgot} className="flex flex-col gap-3">
              <PanelHeader
                title="Forgot password"
                onBack={() => {
                  setAuthError("");
                  setAuthNotice("");
                  setPanel("login");
                }}
              />
              <p className="text-sm text-muted-foreground">
                Type your email. We will send you a link to choose a new password.
              </p>
              <Field label="Email">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}
              {authNotice && <p className="text-xs font-bold text-[#08717d]">{authNotice}</p>}
              <button
                type="submit"
                disabled={!email || resetLoading}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-50"
              >
                {resetLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send reset link
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError("");
                  setAuthNotice("");
                  setPanel("login");
                }}
                className="text-center text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                Back to sign in
              </button>
            </form>
          )}

          {panel === "magic-link" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthError("");
                setAuthNotice("");
                try {
                  const res = await api.requestMagicLink(email);
                  setAuthNotice(res.message || "Magic link sent. Check your email.");
                } catch (err: any) {
                  setAuthError(err.message);
                }
              }}
              className="flex flex-col gap-3"
            >
              <PanelHeader
                title="Magic link"
                onBack={() => {
                  setAuthError("");
                  setAuthNotice("");
                  setPanel("login");
                }}
              />
              <p className="text-sm text-muted-foreground">
                We will email you a one tap sign in link. No password needed.
              </p>
              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}
              {authNotice && <p className="text-xs font-bold text-[#08717d]">{authNotice}</p>}
              <button
                type="submit"
                disabled={!email}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-50"
              >
                <Send className="h-4 w-4" /> Send link
              </button>
            </form>
          )}

          {panel === "signup" && (
            <form onSubmit={handleSignup} className="flex flex-col gap-3">
              <PanelHeader title="Create account" onBack={() => setPanel("login")} />
              <Field label="Display name">
                <input
                  type="text"
                  placeholder="How others see you"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                  minLength={8}
                />
              </Field>
              {authError && <p className="text-xs font-bold text-destructive">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Create account
              </button>
              <button
                type="button"
                onClick={() => setPanel("login")}
                className="text-center text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                Already have an account? Sign in
              </button>
            </form>
          )}

          {panel === "profile" && user && (
            <div className="flex flex-col gap-3">
              <PanelHeader title="Your profile" onBack={() => setPanel("idle")} />
              <ProfileContent
                onClose={() => setPanel("idle")}
                showTourReplay
                onReplayTour={() => {
                  setPanel("idle");
                  setTimeout(() => window.dispatchEvent(new Event(TOUR_START_EVENT)), 120);
                }}
              />
            </div>
          )}
        </motion.div>
      </div>
      <footer className="mx-auto mt-6 w-full max-w-5xl pb-1 text-center text-[10px] font-medium leading-relaxed text-ink/55">
        Music: “{currentTrack.title}” by {currentTrack.artist} ·{" "}
        <a
          href={currentTrack.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-ink/30 underline-offset-2 transition-colors hover:text-ink"
        >
          {currentTrack.sourceName}
        </a>
      </footer>
      <OnboardingTour active={panel === "idle"} />
    </div>
  );
}

function PanelHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-white text-ink transition-colors hover:bg-[#fff1a8]"
        aria-label="Back"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <h2 className="font-display text-[1.65rem] font-bold">{title}</h2>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}
