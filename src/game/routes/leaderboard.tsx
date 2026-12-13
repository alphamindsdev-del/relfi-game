import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Crown, Flame, Loader2, RefreshCw, Sparkles, Trophy } from "lucide-react";
import * as api from "../lib/api";
import { useAuth } from "../state/auth-store";
import type { ApiLeaderboard, ApiLeaderboardEntry } from "../lib/types";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "REL·FI: the board" },
      { name: "description", content: "Every token from every REL·FI room. One global leaderboard." },
    ],
  }),
  component: LeaderboardPage,
});

const TIERS = [
  { name: "Curious", min: 0 },
  { name: "Reader", min: 10 },
  { name: "Analyst", min: 30 },
  { name: "Seer", min: 75 },
  { name: "Oracle", min: 150 },
];

const MEDALS = ["#F2C94C", "#C7CED8", "#D08A4E"];

function tierOf(tokens: number) {
  let index = 0;
  for (let i = 0; i < TIERS.length; i++) {
    if (tokens >= TIERS[i].min) index = i;
  }
  const current = TIERS[index];
  const next = TIERS[index + 1];
  const span = next ? next.min - current.min : 1;
  const progress = next ? Math.min(1, Math.max(0, (tokens - current.min) / span)) : 1;
  return { current, next, progress };
}

function accuracyOf(entry: ApiLeaderboardEntry): number | null {
  if (!entry.answers) return null;
  return Math.round((entry.correct / entry.answers) * 100);
}

function LeaderboardPage() {
  const [period, setPeriod] = useState<"all" | "week">("all");
  const [data, setData] = useState<ApiLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadSession = useAuth((s) => s.loadSession);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .getLeaderboard(period)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e: any) => {
        if (!cancelled) setError(e.message || "Could not load the board.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  useEffect(() => {
    const timer = setInterval(() => {
      api.getLeaderboard(period).then(setData).catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [period]);

  const entries = data?.entries ?? [];
  const me = data?.me ?? null;

  return (
    <div className="relfi-root min-h-[100dvh] bg-hero">
      <header className="sticky top-0 z-20 border-b border-white/8 bg-background/75 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <div className="font-display text-sm font-bold tracking-[0.18em]">REL·FI</div>
          <button
            onClick={() => {
              setLoading(true);
              api.getLeaderboard(period).then(setData).catch(() => {}).finally(() => setLoading(false));
            }}
            className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:text-foreground"
            title="Refresh"
            aria-label="Refresh the board"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-14 pt-6">
        <div className="text-center">
          <div className="eyebrow text-primary">Global standings</div>
          <h1 className="mt-1 font-display text-4xl font-black tracking-tight sm:text-5xl">The board</h1>
          <p className="mt-2 text-sm text-muted-foreground">Tokens from every room. One list.</p>
        </div>

        <div className="mt-5 flex justify-center">
          <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
            {(
              [
                { id: "all", label: "All time" },
                { id: "week", label: "Last 7 days" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-widest transition ${
                  period === p.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <div className="grid place-items-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="panel mt-8 p-6 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button
              onClick={() => setPeriod(period)}
              className="mt-3 rounded-full border border-white/12 px-4 py-2 text-xs font-semibold"
            >
              Try again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="panel mt-8 p-8 text-center">
            <Trophy className="mx-auto h-8 w-8 text-[var(--warning)]" />
            <p className="mt-3 font-display text-lg font-bold">The board is empty</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No tokens yet. Host a game and set the first score.
            </p>
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary-gradient px-5 py-2.5 text-sm font-bold text-primary-foreground"
            >
              <Sparkles className="h-4 w-4" /> Play a game
            </Link>
          </div>
        ) : (
          <>
            <Podium entries={entries.slice(0, 3)} />

            {me && <YourRank me={me} />}

            <div className="mt-5 space-y-2">
              {entries.slice(3).map((entry) => (
                <BoardRow key={entry.id} entry={entry} isMe={me?.id === entry.id} />
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              <span>{data?.total_players ?? 0} players</span>
              <span className="text-white/15">·</span>
              <span>{data?.total_tokens ?? 0} tokens scored</span>
              <span className="text-white/15">·</span>
              <span>Top {entries.length}</span>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Podium({ entries }: { entries: ApiLeaderboardEntry[] }) {
  if (entries.length === 0) return null;
  const order = [entries[1], entries[0], entries[2]].filter(Boolean) as ApiLeaderboardEntry[];

  return (
    <div className="mt-7 grid grid-cols-3 items-end gap-2 sm:gap-3">
      {order.map((entry) => {
        const place = entries.indexOf(entry) + 1;
        const medal = MEDALS[place - 1];
        const tier = tierOf(entry.tokens);
        const first = place === 1;
        return (
          <motion.div
            key={entry.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: place === 1 ? 0 : 0.1, duration: 0.4 }}
            className={`panel relative flex min-w-0 flex-col items-center gap-1.5 px-2 ${
              first ? "py-5" : "py-3.5"
            }`}
            style={first ? { borderColor: `${medal}66` } : undefined}
          >
            {first && (
              <>
                <span
                  className="pointer-events-none absolute -top-3 left-1/2 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border bg-background"
                  style={{ borderColor: `${medal}88`, color: medal }}
                >
                  <Crown className="h-3.5 w-3.5" />
                </span>
                <span
                  className="pointer-events-none absolute inset-x-6 -top-6 h-16 rounded-full opacity-25 blur-2xl"
                  style={{ background: medal }}
                />
              </>
            )}
            <span
              className="mt-1 font-mono text-[10px] font-bold tracking-[0.2em]"
              style={{ color: medal }}
            >
              #{place}
            </span>
            <Avatar entry={entry} size={first ? "lg" : "md"} />
            <div className="w-full truncate text-center text-xs font-semibold sm:text-sm">
              {entry.display_name}
            </div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
              {tier.current.name}
            </div>
            <div className="font-display text-lg font-black leading-none sm:text-xl">{entry.tokens}</div>
            <div className="text-[8px] uppercase tracking-[0.18em] text-muted-foreground">tokens</div>
          </motion.div>
        );
      })}
    </div>
  );
}

function YourRank({ me }: { me: ApiLeaderboardEntry }) {
  const tier = tierOf(me.tokens);
  const toNext = tier.next ? tier.next.min - me.tokens : 0;

  return (
    <div className="panel mt-4 flex items-center gap-3 p-3.5">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 font-display text-sm font-black text-primary">
        #{me.rank}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 truncate text-sm font-semibold">
            <Flame className="h-3.5 w-3.5 text-primary" /> Your rank
          </span>
          <span className="shrink-0 font-display text-sm font-bold">{me.tokens} tokens</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-primary" style={{ width: `${tier.progress * 100}%` }} />
        </div>
        <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {tier.next
            ? `${tier.current.name} · ${toNext} to ${tier.next.name}`
            : `${tier.current.name} · top tier`}
        </div>
      </div>
    </div>
  );
}

function BoardRow({ entry, isMe }: { entry: ApiLeaderboardEntry; isMe: boolean }) {
  const accuracy = accuracyOf(entry);
  const sharp = accuracy !== null && entry.answers >= 8 && accuracy >= 65;

  return (
    <div
      className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 ${
        isMe ? "border-primary/50 bg-primary/10" : "border-white/8 bg-white/[0.02]"
      }`}
    >
      <div className="w-7 shrink-0 text-center font-mono text-xs text-muted-foreground">{entry.rank}</div>
      <Avatar entry={entry} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{entry.display_name}</span>
          {isMe && (
            <span className="shrink-0 rounded-full bg-primary/20 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-primary">
              you
            </span>
          )}
          {sharp && (
            <span
              className="hidden shrink-0 items-center gap-0.5 rounded-full border border-primary/30 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-widest text-primary sm:inline-flex"
              title={`${accuracy}% correct`}
            >
              Sharp eye
            </span>
          )}
        </div>
        <div className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          {tierOf(entry.tokens).current.name} · {entry.games} {entry.games === 1 ? "game" : "games"}
          {accuracy !== null ? ` · ${accuracy}%` : ""}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="font-display text-base font-bold leading-none">{entry.tokens}</div>
        <div className="mt-0.5 text-[8px] uppercase tracking-[0.16em] text-muted-foreground">tokens</div>
      </div>
    </div>
  );
}

function Avatar({ entry, size }: { entry: ApiLeaderboardEntry; size: "sm" | "md" | "lg" }) {
  const dims = size === "lg" ? "h-12 w-12 text-sm" : size === "md" ? "h-10 w-10 text-xs" : "h-8 w-8 text-[10px]";
  if (entry.avatar_url) {
    return (
      <img
        src={entry.avatar_url}
        alt={entry.display_name}
        className={`${dims} shrink-0 rounded-full border border-white/15 object-cover`}
      />
    );
  }
  return (
    <div
      className={`${dims} grid shrink-0 place-items-center rounded-full bg-primary/15 font-display font-bold text-primary`}
    >
      {entry.display_name.slice(0, 2).toUpperCase()}
    </div>
  );
}
