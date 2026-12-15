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

const MEDALS = [
  { bg: "#FFD400", ink: "#101012" },
  { bg: "#D9DEE7", ink: "#101012" },
  { bg: "#F0B486", ink: "#101012" },
];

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
    <div className="relfi-root min-h-[100dvh] bg-hero text-ink">
      <header className="sticky top-0 z-20 border-b-2 border-ink bg-sun/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 py-2 font-label text-[10px] uppercase tracking-[0.08em] text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <span className="wordmark text-2xl">REL·FI</span>
          <button
            onClick={() => {
              setLoading(true);
              api
                .getLeaderboard(period)
                .then(setData)
                .catch(() => {})
                .finally(() => setLoading(false));
            }}
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
            title="Refresh"
            aria-label="Refresh the board"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-14 pt-7">
        <div className="text-center">
          <div className="eyebrow text-primary">Global standings</div>
          <h1 className="mt-1.5 font-display text-[2.3rem] font-extrabold leading-[1.05] sm:text-[3rem]">The board</h1>
          <p className="mt-3 text-sm font-medium text-ink/70 sm:text-base">
            Tokens from every room. One list.
          </p>
        </div>

        <div className="mt-5 flex justify-center">
          <div className="inline-flex rounded-full border-2 border-ink bg-white p-1 shadow-[0_3px_0_#101012]">
            {(
              [
                { id: "all", label: "All time" },
                { id: "week", label: "Last 7 days" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`rounded-full px-4 py-2 font-label text-[10px] uppercase leading-none tracking-[0.08em] transition ${
                  period === p.id
                    ? "bg-primary text-white"
                    : "text-ink/65 hover:bg-[#fff6d6] hover:text-ink"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <div className="panel mt-7 flex items-center justify-center gap-3 p-10">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-sm font-bold text-ink/70">Loading the board…</span>
          </div>
        ) : error ? (
          <div className="panel mt-7 p-6 text-center">
            <p className="text-sm font-bold text-destructive">{error}</p>
            <button
              onClick={() => setPeriod(period)}
              className="mt-4 rounded-xl border-2 border-ink bg-white px-5 py-2.5 font-display text-sm uppercase tracking-[0.06em] text-ink shadow-[0_3px_0_#101012] active:translate-y-[2px] active:shadow-none"
            >
              Try again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="panel mt-7 p-8 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[3px_3px_0_#101012]">
              <Trophy className="h-7 w-7 text-ink" />
            </span>
            <p className="mt-4 font-display text-2xl font-bold">The board is empty</p>
            <p className="mt-1.5 text-sm font-semibold text-muted-foreground">
              No tokens yet. Host a game and set the first score.
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
            >
              <Sparkles className="h-4 w-4" /> Play a game
            </Link>
          </div>
        ) : (
          <>
            <Podium entries={entries.slice(0, 3)} />

            {me && <YourRank me={me} />}

            <div className="mt-4 space-y-2.5">
              {entries.slice(3).map((entry) => (
                <BoardRow key={entry.id} entry={entry} isMe={me?.id === entry.id} />
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-label text-[10px] uppercase tracking-[0.12em] text-ink/65">
              <span>{data?.total_players ?? 0} players</span>
              <span className="text-ink/30">·</span>
              <span>{data?.total_tokens ?? 0} tokens scored</span>
              <span className="text-ink/30">·</span>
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
            className={`panel relative flex min-w-0 flex-col items-center gap-1.5 rounded-3xl px-2 pb-4 ${
              first ? "border-primary pt-5 sm:pb-5" : "pt-4"
            }`}
          >
            <span
              className="inline-flex items-center gap-1 rounded-full border-2 border-ink px-2.5 py-1 font-label text-[10px] leading-none"
              style={{ background: medal.bg, color: medal.ink }}
            >
              {first && <Crown className="h-3 w-3" fill="currentColor" strokeWidth={2.5} />}#{place}
            </span>
            <div className="mt-1">
              <Avatar entry={entry} size={first ? "lg" : "md"} />
            </div>
            <div className="line-clamp-2 w-full break-words text-center text-sm font-bold leading-tight sm:text-base">
              {entry.display_name}
            </div>
            <div className="font-label text-[9px] uppercase tracking-[0.1em] text-ink/60">
              {tier.current.name}
            </div>
            <div className="font-display text-2xl leading-none">{entry.tokens}</div>
            <div className="font-label text-[9px] uppercase tracking-[0.12em] text-ink/60">tokens</div>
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
    <div className="panel mt-4 flex items-center gap-3 rounded-3xl p-3.5 sm:p-4">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] font-display text-base text-ink shadow-[2px_2px_0_#101012]">
        #{me.rank}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold">
            <Flame className="h-4 w-4 text-primary" /> Your rank
          </span>
          <span className="shrink-0 font-display text-base leading-none">{me.tokens} tokens</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full border border-ink/15 bg-[#efe7d2]">
          <div className="h-full rounded-full bg-primary" style={{ width: `${tier.progress * 100}%` }} />
        </div>
        <div className="mt-1.5 font-label text-[10px] uppercase tracking-[0.08em] text-ink/65">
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
      className={`flex items-center gap-2.5 rounded-2xl border-2 border-ink px-3 py-2.5 shadow-[0_2px_0_#101012] ${
        isMe ? "bg-[#fffbe8]" : "bg-white"
      }`}
    >
      <div className="w-7 shrink-0 text-center font-display text-sm text-ink/55">{entry.rank}</div>
      <Avatar entry={entry} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold">{entry.display_name}</span>
          {isMe && (
            <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-label text-[8px] uppercase leading-none tracking-[0.06em] text-white">
              you
            </span>
          )}
          {sharp && (
            <span
              className="hidden shrink-0 items-center gap-0.5 rounded-full border-2 border-ink bg-[#ddf7fa] px-1.5 py-0.5 font-label text-[8px] uppercase leading-none tracking-[0.06em] text-[#08717d] sm:inline-flex"
              title={`${accuracy}% correct`}
            >
              Sharp eye
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate font-label text-[9px] uppercase tracking-[0.06em] text-ink/65 sm:text-[10px]">
          {tierOf(entry.tokens).current.name} · {entry.games} {entry.games === 1 ? "game" : "games"}
          {accuracy !== null ? ` · ${accuracy}%` : ""}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="font-display text-lg leading-none">{entry.tokens}</div>
        <div className="mt-0.5 font-label text-[8px] uppercase tracking-[0.1em] text-ink/60">tokens</div>
      </div>
    </div>
  );
}

function Avatar({ entry, size }: { entry: ApiLeaderboardEntry; size: "sm" | "md" | "lg" }) {
  const dims =
    size === "lg" ? "h-14 w-14 text-base" : size === "md" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";
  if (entry.avatar_url) {
    return (
      <img
        src={entry.avatar_url}
        alt={entry.display_name}
        className={`${dims} shrink-0 rounded-full border-2 border-ink object-cover`}
      />
    );
  }
  return (
    <div
      className={`${dims} grid shrink-0 place-items-center rounded-full border-2 border-ink bg-[#fff1a8] font-display text-ink`}
    >
      {entry.display_name.slice(0, 2).toUpperCase()}
    </div>
  );
}
