import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Loader2,
  LogIn,
  Mail,
  Play,
  Send,
  Settings,
  Shield,
  Sparkles,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useGame } from "../state/store";
import { useAuth } from "../state/auth-store";
import { sfx, unlockAudio } from "../audio/sound";
import * as api from "../lib/api";
import type { ApiDeck } from "../lib/types";

type Panel = "idle" | "host" | "join" | "login" | "signup" | "magic-link" | "profile";

const MODES = [
  {
    id: "seer_skeptic" as const,
    title: "Seer & Skeptic",
    blurb: "One sees the clue. One decides whether to believe them.",
    players: "2 players",
    Icon: Shield,
    accent: "#A2C22E",
  },
  {
    id: "multiplayer_seer" as const,
    title: "Party of Seers",
    blurb: "A rotating Seer against a table of skeptics. Follow, or trust yourself.",
    players: "3 to 6 players",
    Icon: Users,
    accent: "#22D3EE",
  },
  {
    id: "solo" as const,
    title: "Solo",
    blurb: "No bluffing. Just you against the pattern.",
    players: "1 player",
    Icon: User,
    accent: "#F59E0B",
  },
];

const TIMER_PRESETS = [20, 30, 45, 60, 90];
const ROUND_PRESETS = [3, 5, 8, 10, 15];

export function Landing() {
  const createAndHost = useGame((s) => s.createAndHost);
  const joinByCode = useGame((s) => s.joinByCode);
  const user = useAuth((s) => s.user);
  const login = useAuth((s) => s.login);
  const signup = useAuth((s) => s.signup);
  const logout = useAuth((s) => s.logout);
  const authLoading = useAuth((s) => s.loading);
  const initialized = useAuth((s) => s.initialized);

  const [panel, setPanel] = useState<Panel>("idle");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [authError, setAuthError] = useState("");
  const [decks, setDecks] = useState<ApiDeck[]>([]);
  const [decksLoading, setDecksLoading] = useState(false);
  const [deckError, setDeckError] = useState("");
  const [selectedDeckId, setSelectedDeckId] = useState("");
  const [selectedMode, setSelectedMode] = useState<"seer_skeptic" | "multiplayer_seer" | "solo">(
    "seer_skeptic"
  );
  const [timerSeconds, setTimerSeconds] = useState(45);
  const [gameRounds, setGameRounds] = useState(5);
  const [loading, setLoading] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [pendingJoinCode, setPendingJoinCode] = useState("");

  useEffect(() => {
    if (panel !== "host" || !user) return;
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

  function handleHost() {
    unlockAudio();
    sfx.start();
    if (!user) {
      setPanel("login");
      return;
    }
    setPanel("host");
  }

  async function handleCreateGame() {
    if (!selectedDeckId) return;
    setLoading(true);
    setAuthError("");
    try {
      await createAndHost(selectedDeckId, selectedMode);
    } catch (e: any) {
      setAuthError(e.message || "Failed to create room");
    }
    setLoading(false);
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 5) return;
    setLoading(true);
    setJoinError("");
    if (!user) {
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

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      await login(email, password);
      sfx.correct();
      if (pendingJoinCode) {
        const pending = pendingJoinCode;
        setPendingJoinCode("");
        await joinByCode(pending);
      } else {
        setPanel("idle");
      }
    } catch (e: any) {
      setAuthError(e.message || "Login failed");
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      await signup(email, password, displayName);
      sfx.correct();
      if (pendingJoinCode) {
        const pending = pendingJoinCode;
        setPendingJoinCode("");
        await joinByCode(pending);
      } else {
        setPanel("idle");
      }
    } catch (e: any) {
      setAuthError(e.message || "Signup failed");
    }
  }

  const selectedDeck = decks.find((d) => d.id === selectedDeckId);

  return (
    <div className="relative min-h-[100dvh] px-5 pb-12 pt-[4.5rem] md:px-8">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
        {/* ── Hero ─────────────────────────────────────────────── */}
        <div className="min-w-0 pt-2">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
              </span>
              <span className="eyebrow text-primary">Live social deduction</span>
            </div>

            <h1 className="mt-6 font-display text-5xl font-black leading-[0.95] tracking-[-0.03em] sm:text-6xl lg:text-7xl">
              Read the room.
              <br />
              <span className="text-primary">Map the fiction.</span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground">
              Every statement hides a reasoning pattern. Host a room, deal the cards, and find out
              who can spot the fiction, and who can sell it.
            </p>

            <div className="mt-8 flex flex-wrap gap-2">
              {["5 AROPE patterns", "Hidden clues", "One screen per player"].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground"
                >
                  {chip}
                </span>
              ))}
            </div>

            <Link
              to="/tutorial"
              onClick={() => sfx.click()}
              className="group mt-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.03] transition-colors group-hover:border-primary/40">
                <Play className="h-3 w-3" fill="currentColor" />
              </span>
              Watch the 90 second how to play clip
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>

          <div className="mt-12 hidden items-center gap-6 lg:flex">
            {[
              { k: "F1 to F5", v: "Authority · Rigidity · Oversimplification · Power · Evidence" },
              { k: "2 to 6", v: "Players per room" },
            ].map((s) => (
              <div key={s.k} className="border-l border-white/10 pl-4">
                <div className="font-display text-lg font-bold">{s.k}</div>
                <div className="mt-0.5 max-w-[15rem] text-[11px] leading-snug text-muted-foreground">
                  {s.v}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Action card ──────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.7 }}
          className="panel w-full min-w-0 p-5 sm:p-7"
        >
          {panel === "idle" && (
            <div className="flex flex-col gap-3">
              {user ? (
                <div className="mb-1 flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                      <Check className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{user.display_name}</div>
                      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        {user.role === "admin" ? "Admin account" : "Signed in"}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px]">
                    <button
                      onClick={() => {
                        setProfileName(user.display_name);
                        setProfileAvatar(user.avatar_url || "");
                        setProfileError("");
                        setProfileSuccess("");
                        setPanel("profile");
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      Edit
                    </button>
                    <span className="text-white/15">|</span>
                    <button onClick={logout} className="text-muted-foreground hover:text-destructive">
                      Sign out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mb-1">
                  <div className="eyebrow">Welcome</div>
                  <h2 className="mt-1 font-display text-2xl font-bold">Take a seat</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sign in to host or join a room. Your token history follows your account.
                  </p>
                </div>
              )}

              <button
                onClick={handleHost}
                className="group relative inline-flex items-center justify-between overflow-hidden rounded-2xl bg-primary-gradient px-5 py-5 text-left font-display text-lg font-bold text-primary-foreground shadow-lock transition-transform hover:scale-[1.015] active:scale-[0.99]"
              >
                <span className="inline-flex items-center gap-3">
                  <Play className="h-5 w-5" fill="currentColor" />
                  Host a game
                </span>
                <ArrowRight className="h-4 w-4 opacity-70 transition-transform group-hover:translate-x-1 group-hover:opacity-100" />
                <span className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/20 blur-2xl" />
              </button>

              <button
                onClick={() => {
                  unlockAudio();
                  sfx.click();
                  setPanel("join");
                }}
                className="group inline-flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.02] px-5 py-5 font-display text-lg font-semibold transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <span className="inline-flex items-center gap-3">
                  <LogIn className="h-5 w-5 text-primary" />
                  Join with a code
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
              </button>

              {!user && (
                <button
                  onClick={() => {
                    sfx.click();
                    setPanel("login");
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-5 py-3.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
                >
                  <UserPlus className="h-4 w-4" />
                  Sign in or create an account
                </button>
              )}

              {user?.role === "admin" && (
                <Link
                  to="/admin"
                  className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Settings className="h-3.5 w-3.5" /> Admin: decks, questions &amp; tutorial
                </Link>
              )}
            </div>
          )}

          {panel === "host" && user && (
            <div className="flex flex-col gap-5">
              <PanelHeader title="Host a game" onBack={() => setPanel("idle")} />

              <section>
                <div className="eyebrow mb-2">1 · Choose a deck</div>
                {decksLoading ? (
                  <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading decks…
                  </div>
                ) : deckError ? (
                  <p className="text-sm text-destructive">{deckError}</p>
                ) : decks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No published decks yet. An admin needs to publish one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {decks.map((d) => {
                      const active = selectedDeckId === d.id;
                      return (
                        <button
                          key={d.id}
                          onClick={() => {
                            sfx.select();
                            setSelectedDeckId(d.id);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                            active
                              ? "border-primary/60 bg-primary/10"
                              : "border-white/8 bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]"
                          }`}
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                              active ? "border-primary bg-primary" : "border-white/25"
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5 text-primary-foreground" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{d.title}</span>
                            {d.description && (
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {d.description}
                              </span>
                            )}
                          </span>
                          {typeof d.card_count === "number" && (
                            <span className="shrink-0 text-[10px] uppercase tracking-widest text-muted-foreground">
                              {d.card_count} cards
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section>
                <div className="eyebrow mb-2">2 · Game mode</div>
                <div className="space-y-2">
                  {MODES.map((m) => {
                    const active = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          sfx.select();
                          setSelectedMode(m.id);
                        }}
                        className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                          active
                            ? "border-primary/60 bg-primary/10"
                            : "border-white/8 bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]"
                        }`}
                      >
                        <span
                          className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                          style={{ background: `${m.accent}1f`, color: m.accent }}
                        >
                          <m.Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-semibold">{m.title}</span>
                            <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-muted-foreground">
                              {m.players}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                            {m.blurb}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="eyebrow mb-2">3 · Round timer</div>
                  <div className="flex flex-wrap gap-1.5">
                    {TIMER_PRESETS.map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          sfx.tick();
                          setTimerSeconds(t);
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                          timerSeconds === t
                            ? "border-primary/60 bg-primary/15 text-primary"
                            : "border-white/8 bg-white/[0.02] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t}s
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="eyebrow mb-2">4 · Rounds</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROUND_PRESETS.map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          sfx.tick();
                          setGameRounds(r);
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                          gameRounds === r
                            ? "border-primary/60 bg-primary/15 text-primary"
                            : "border-white/8 bg-white/[0.02] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {selectedDeck && (
                <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  <span className="text-foreground">{selectedDeck.title}</span> ·{" "}
                  {MODES.find((m) => m.id === selectedMode)?.title} · {gameRounds} rounds ·{" "}
                  {timerSeconds}s each
                </div>
              )}

              {authError && <p className="text-xs text-destructive">{authError}</p>}

              <button
                onClick={handleCreateGame}
                disabled={!selectedDeckId || loading}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-4 font-display text-base font-bold text-primary-foreground shadow-lock transition-transform hover:scale-[1.01] disabled:opacity-50 disabled:hover:scale-100"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Create room
              </button>
            </div>
          )}

          {panel === "join" && (
            <form onSubmit={handleJoin} className="flex flex-col gap-4">
              <PanelHeader title="Join a room" onBack={() => setPanel("idle")} />
              <p className="text-xs text-muted-foreground">
                Ask the host for the five-character room code.
              </p>
              <input
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
                placeholder="ABC42"
                className="w-full rounded-2xl border border-white/10 bg-background/60 px-4 py-6 text-center font-mono text-4xl tracking-[0.5em] outline-none transition-colors focus:border-primary/60"
              />
              {joinError && <p className="text-xs text-destructive">{joinError}</p>}
              <button
                type="submit"
                disabled={code.length !== 5 || loading}
                className="rounded-2xl bg-primary-gradient px-6 py-4 font-display text-base font-bold text-primary-foreground shadow-lock disabled:opacity-50"
              >
                {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Enter room"}
              </button>
              {!user && (
                <p className="text-center text-[11px] text-muted-foreground">
                  You&apos;ll be asked to sign in first.
                </p>
              )}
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
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                />
              </Field>
              {authError && <p className="text-xs text-destructive">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-base font-bold text-primary-foreground disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                Sign in
              </button>
              <div className="mt-1 flex flex-col gap-1.5 text-center text-xs">
                <button type="button" onClick={() => setPanel("signup")} className="text-muted-foreground hover:text-foreground">
                  No account? Create one
                </button>
                <button type="button" onClick={() => setPanel("magic-link")} className="text-muted-foreground hover:text-foreground">
                  <Mail className="mr-1 inline h-3 w-3" /> Send me a magic link
                </button>
              </div>
            </form>
          )}

          {panel === "magic-link" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthError("");
                try {
                  await api.requestMagicLink(email);
                  setAuthError("Magic link sent. Check your email.");
                } catch (err: any) {
                  setAuthError(err.message);
                }
              }}
              className="flex flex-col gap-3"
            >
              <PanelHeader title="Magic link" onBack={() => setPanel("login")} />
              <p className="text-xs text-muted-foreground">
                We&apos;ll email you a one-tap sign-in link. No password needed.
              </p>
              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                />
              </Field>
              {authError && <p className="text-xs text-primary">{authError}</p>}
              <button
                type="submit"
                disabled={!email}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-base font-bold text-primary-foreground disabled:opacity-50"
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
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                  minLength={8}
                />
              </Field>
              {authError && <p className="text-xs text-destructive">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-base font-bold text-primary-foreground disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Create account
              </button>
              <button
                type="button"
                onClick={() => setPanel("login")}
                className="text-center text-xs text-muted-foreground hover:text-foreground"
              >
                Already have an account? Sign in
              </button>
            </form>
          )}

          {panel === "profile" && user && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setProfileError("");
                setProfileSuccess("");
                setProfileLoading(true);
                try {
                  await api.updateMe({
                    display_name: profileName,
                    avatar_url: profileAvatar || undefined,
                  });
                  setProfileSuccess("Profile updated.");
                  sfx.correct();
                } catch (err: any) {
                  setProfileError(err.message || "Failed to update profile");
                }
                setProfileLoading(false);
              }}
              className="flex flex-col gap-3"
            >
              <PanelHeader title="Edit profile" onBack={() => setPanel("idle")} />
              <Field label="Display name">
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                  required
                  minLength={1}
                  maxLength={50}
                />
              </Field>
              <Field label="Avatar URL (optional)">
                <input
                  type="url"
                  value={profileAvatar}
                  placeholder="https://…"
                  onChange={(e) => setProfileAvatar(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-background/50 px-4 py-3 text-sm outline-none focus:border-primary/60"
                />
              </Field>
              {profileError && <p className="text-xs text-destructive">{profileError}</p>}
              {profileSuccess && <p className="text-xs text-primary">{profileSuccess}</p>}
              <button
                type="submit"
                disabled={profileLoading}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-base font-bold text-primary-foreground disabled:opacity-60"
              >
                {profileLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings className="h-4 w-4" />}
                Save changes
              </button>
            </form>
          )}
        </motion.div>
      </div>

      <footer className="mx-auto mt-14 flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <Eye className="h-3.5 w-3.5 text-primary" />
          <span>REL·FI · AROPE fiction detection</span>
        </div>
        <div className="flex items-center gap-4">
          {user?.role === "admin" ? (
            <Link to="/admin" className="hover:text-foreground">
              Admin
            </Link>
          ) : (
            <span>{user ? "Player" : "Guest"}</span>
          )}
          <span className="text-white/15">·</span>
          <span>v1.0</span>
        </div>
      </footer>
    </div>
  );
}

function PanelHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Back"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
      </button>
      <h2 className="font-display text-xl font-bold">{title}</h2>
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
