import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Eye, Users, MessageCircle, Trophy, Check, X } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { TokenCounter } from "../components/TokenCounter";
import { CategoryChip } from "../components/CategoryChip";
import type { WsServerEvent, Category, Player as PlayerType } from "../lib/types";
import { WS_BASE } from "../lib/ws";

function mapPhase(backendPhase: string): string {
  const map: Record<string, string> = {
    lobby: "lobby",
    role_assignment: "role-reveal",
    statement_revealed: "statement",
    reveal: "reveal",
    leaderboard: "leaderboard",
    game_ended: "final",
  };
  return map[backendPhase] || backendPhase;
}

const PHASE_LABEL: Record<string, string> = {
  lobby: "Lobby",
  "role-reveal": "Roles",
  statement: "In play",
  reveal: "Reveal",
  leaderboard: "Standings",
  final: "Final",
};

const RANK_BG = ["#FFD400", "#D9DEE7", "#F0B486"];

type BroadcastState = {
  phase: string;
  statementText: string;
  statementImageUrl: string;
  players: PlayerType[];
  categories: Category[];
  roundIndex: number;
  timerSeconds: number;
  seerPick: { userId: string; name: string; pick: string } | null;
  revealData: any;
  standings: any[];
  finalStandings: any[];
};

export const Route = createFileRoute("/broadcast/$code")({
  head: () => ({
    meta: [
      { title: "REL·FI: Broadcast View" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BroadcastPage,
});

function BroadcastPage() {
  const { code } = Route.useParams();
  const [state, setState] = useState<BroadcastState | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const ws = new WebSocket(`${WS_BASE}/${code}/spectate?code=${code}`);
    wsRef.current = ws;

    ws.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as WsServerEvent;
        handleEvent(event);
      } catch {}
    };

    ws.onclose = () => {
      setTimeout(() => {
        if (wsRef.current === ws) {
          const newWs = new WebSocket(`${WS_BASE}/${code}/spectate?code=${code}`);
          wsRef.current = newWs;
        }
      }, 2000);
    };

    return () => {
      ws.close();
    };
  }, [code]);

  function handleEvent(event: WsServerEvent) {
    setState((prev) => {
      const base = prev || {
        phase: "lobby",
        statementText: "",
        statementImageUrl: "",
        players: [],
        categories: [],
        roundIndex: 0,
        timerSeconds: 45,
        seerPick: null,
        revealData: null,
        standings: [],
        finalStandings: [],
      };

      switch (event.type) {
        case "room:state": {
          const s = event.state;
          return {
            ...base,
            phase: mapPhase(s.phase),
            statementText: s.statementText || "",
            statementImageUrl: s.statementImageUrl || "",
            players: (s.players || []).map((p: any, i: number) => ({
              id: p.userId,
              name: p.displayName,
              avatarHue: (i * 60) % 360,
              tokens: p.tokens || 0,
              connected: p.connected,
              ready: false,
            })),
            categories: (s.categoryOptions || []).map((c: any) => ({
              id: c.id,
              name: c.name,
              color: c.color_hex,
              icon: "Circle",
              definition: "",
            })),
            roundIndex: s.roundIndex || 0,
            timerSeconds: s.timerSeconds || 45,
            seerPick: (() => {
              const seer = (s.players || []).find((p: any) => p.role === "seer" && p.pick);
              return seer ? { userId: seer.userId, name: seer.displayName, pick: seer.pick } : null;
            })(),
          };
        }
        case "round:started":
          return {
            ...base,
            phase: "statement",
            statementText: event.statementText,
            statementImageUrl: event.statementImageUrl || "",
            revealData: null,
            seerPick: null,
            categories: (event.categoryOptions || []).map((c: any) => ({
              id: c.id,
              name: c.name,
              color: c.color_hex,
              icon: "Circle",
              definition: "",
            })),
            timerSeconds: event.timerSeconds,
          };
        case "round:reveal":
          return { ...base, phase: "reveal", revealData: event, seerPick: null };
        case "phase:changed":
          return { ...base, phase: mapPhase(event.phase) };
        case "round:timer_tick":
          return { ...base, timerSeconds: event.secondsRemaining };
        case "leaderboard:update":
          return {
            ...base,
            phase: "leaderboard",
            standings: event.standings,
            players: event.standings.map((s: any, i: number) => ({
              id: s.userId,
              name: s.displayName,
              avatarHue: (i * 60) % 360,
              tokens: s.tokens,
              connected: true,
              ready: false,
            })),
          };
        case "game:ended":
          return {
            ...base,
            phase: "final",
            finalStandings: event.finalStandings,
            players: event.finalStandings.map((s: any, i: number) => ({
              id: s.userId,
              name: s.displayName,
              avatarHue: (i * 60) % 360,
              tokens: s.tokens,
              connected: true,
              ready: false,
            })),
          };
        default:
          return base;
      }
    });
  }

  if (!state) {
    return (
      <div className="relfi-root flex min-h-[100dvh] items-center justify-center bg-hero px-4">
        <div className="panel flex items-center gap-3 rounded-full px-6 py-4">
          <Eye className="h-5 w-5 animate-pulse text-primary" />
          <p className="text-sm font-bold text-ink">Connecting to broadcast…</p>
        </div>
      </div>
    );
  }

  const sortedPlayers = [...state.players].sort((a, b) => b.tokens - a.tokens);

  return (
    <div className="relfi-root min-h-[100dvh] bg-hero text-ink">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col px-4 py-5 sm:px-8 sm:py-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="wordmark text-3xl">REL·FI</span>
            <span className="font-label text-[10px] uppercase leading-none tracking-[0.14em] text-ink/70">
              Broadcast
            </span>
            <span className="rounded-full border-2 border-ink bg-ink px-2.5 py-1 font-label text-[11px] leading-none tracking-[0.1em] text-white">
              {code}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3 py-1.5 text-xs font-extrabold">
              <Users className="h-3.5 w-3.5" />
              {state.players.length} player{state.players.length === 1 ? "" : "s"}
            </span>
            <span className="rounded-full border-2 border-ink bg-[#fff1a8] px-3 py-1.5 font-label text-[10px] uppercase leading-none tracking-[0.1em]">
              {PHASE_LABEL[state.phase] ?? state.phase}
            </span>
          </div>
        </header>

        {state.phase === "lobby" && (
          <div className="flex flex-1 items-center justify-center">
            <div className="panel w-full max-w-2xl rounded-[2rem] p-6 text-center sm:p-10">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[4px_4px_0_#101012]">
                <Eye className="h-8 w-8 text-primary" />
              </div>
              <div className="eyebrow mt-5 text-primary">Room {code}</div>
              <h2 className="mt-2 font-display text-[1.9rem] font-extrabold leading-[1.12] sm:text-[2.7rem]">
                Waiting for the game to start
              </h2>
              {state.players.length > 0 ? (
                <div className="mt-7 flex flex-wrap justify-center gap-2.5">
                  {state.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-2.5 rounded-2xl border-2 border-ink bg-[#fffdf5] px-3.5 py-2.5 shadow-[0_2px_0_#101012]"
                    >
                      <Avatar name={p.name} hue={p.avatarHue} size={32} />
                      <span className="text-sm font-bold">{p.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-sm font-semibold text-muted-foreground">
                  Players will appear here when they join.
                </p>
              )}
              <p className="mt-7 font-label text-[10px] uppercase tracking-[0.14em] text-ink/55">
                Share code {code} to join
              </p>
            </div>
          </div>
        )}

        {state.phase === "role-reveal" && (
          <div className="flex flex-1 items-center justify-center">
            <div className="panel w-full max-w-2xl rounded-[2rem] p-8 text-center sm:p-12">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border-2 border-ink bg-[#1fc8dc] shadow-[4px_4px_0_#101012]">
                <Eye className="h-8 w-8 text-ink" />
              </div>
              <div className="eyebrow mt-5 text-primary">Round {state.roundIndex + 1}</div>
              <h2 className="mt-2 font-display text-[2.2rem] font-extrabold leading-[1.1] sm:text-[3.2rem]">Roles are out</h2>
              <p className="mt-3 text-base font-semibold text-muted-foreground">
                Players are reading their cards. The statement is next.
              </p>
            </div>
          </div>
        )}

        {state.phase === "statement" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <div className="panel w-full max-w-3xl rounded-[2rem] p-5 text-center sm:p-8">
              <div className="flex items-center justify-center gap-2.5">
                <span className="inline-block h-2 w-2 rounded-full bg-primary" />
                <span className="eyebrow text-primary">The statement</span>
                {state.timerSeconds > 0 && (
                  <span className="rounded-full border-2 border-ink bg-white px-2.5 py-1 font-label text-[10px] leading-none">
                    {state.timerSeconds}s
                  </span>
                )}
              </div>
              {state.statementImageUrl ? (
                <img
                  src={state.statementImageUrl}
                  alt="Statement"
                  className="mx-auto mt-5 max-h-[52vh] w-auto max-w-full rounded-xl border-2 border-ink object-contain"
                />
              ) : (
                <p className="font-statement mt-5 text-[1.4rem] leading-[1.4] sm:text-[2rem] sm:leading-[1.35]">
                  <span className="mr-0.5 align-[-0.08em] font-display text-[1.3em] leading-none text-primary/40">&ldquo;</span>
                  {state.statementText}
                  <span className="ml-0.5 align-[-0.08em] font-display text-[1.3em] leading-none text-primary/40">&rdquo;</span>
                </p>
              )}
            </div>

            {state.seerPick ? (
              <div className="w-full max-w-xl rounded-3xl border-2 border-ink bg-[#ddf7fa] p-5 text-center shadow-[4px_4px_0_#101012]">
                <div className="font-label text-[10px] uppercase tracking-[0.12em] text-[#08717d]">
                  The Seer has picked
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                  <Avatar
                    name={state.seerPick.name}
                    hue={state.players.find((p) => p.id === state.seerPick?.userId)?.avatarHue || 0}
                    size={44}
                  />
                  <div className="font-display text-lg font-bold leading-none sm:text-xl">{state.seerPick.name}</div>
                  {(() => {
                    const cat = state.categories.find((c) => c.id === state.seerPick?.pick);
                    return cat ? <CategoryChip category={cat} selected size="sm" /> : null;
                  })()}
                </div>
                <p className="mt-3 text-sm font-semibold text-ink/70">
                  Others are choosing to follow the Seer or go solo.
                </p>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-bold text-ink/70 shadow-[0_2px_0_#101012]">
                <MessageCircle className="h-4 w-4" />
                The Seer is analyzing in the Secret Room
              </div>
            )}
          </div>
        )}

        {state.phase === "reveal" && state.revealData && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <RevealContent revealData={state.revealData} players={state.players} />
          </div>
        )}

        {(state.phase === "leaderboard" || state.phase === "final") && (
          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <div className="text-center">
              <div className="eyebrow text-primary">
                {state.phase === "final" ? "Game over" : "Standings"}
              </div>
              <h2 className="mt-1.5 font-display text-[2rem] font-extrabold leading-[1.1] sm:text-[2.7rem]">
                {state.phase === "final" ? "Final standings" : "Standings"}
              </h2>
            </div>
            <div className="w-full max-w-2xl space-y-2.5">
              {sortedPlayers.map((p, i) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3.5 shadow-[0_2px_0_#101012] sm:gap-4 sm:p-4"
                >
                  <div
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink font-display text-base leading-none"
                    style={{ background: RANK_BG[i] ?? "#F5EFE0" }}
                  >
                    {i + 1}
                  </div>
                  <Avatar name={p.name} hue={p.avatarHue} size={44} />
                  <div className="min-w-0 flex-1 truncate font-display text-lg font-bold leading-none sm:text-xl">{p.name}</div>
                  <TokenCounter value={p.tokens} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RevealContent({ revealData, players }: { revealData: any; players: PlayerType[] }) {
  const answerName = revealData.correctCategoryName || "Correct";
  const answerBg = revealData.correctCategoryColor || "#FFD400";
  const answers = (revealData.perPlayerAnswers || []).slice().sort((a: any, b: any) => {
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
    return (b.tokensAwarded || 0) - (a.tokensAwarded || 0);
  });

  return (
    <div className="panel w-full max-w-2xl rounded-[2rem] p-4 sm:p-6">
      <div className="text-center">
        <div className="eyebrow text-primary">The answer is</div>
        <div className="mt-2.5 flex justify-center">
          <span
            className="inline-flex max-w-full items-center gap-2 rounded-full border-2 border-ink px-4 py-2.5 text-center font-display text-xl font-bold leading-tight shadow-[3px_3px_0_#101012] sm:px-6 sm:text-2xl"
            style={{ background: answerBg, color: "#101012" }}
          >
            {answerName}
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-2.5">
        {answers.map((a: any, i: number) => {
          const player = players.find((p) => p.id === a.userId);
          const right = a.isCorrect;
          return (
            <motion.div
              key={a.userId}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_2px_0_#101012] sm:gap-4 sm:p-3.5"
            >
              <Avatar
                name={player?.name || a.displayName}
                hue={player?.avatarHue || (i * 60) % 360}
                size={38}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold sm:text-base">
                  {player?.name || a.displayName}
                </div>
                <div className="mt-0.5 font-label text-[10px] uppercase tracking-[0.06em] text-ink/65">
                  {a.role}
                </div>
              </div>
              <div className="grid w-6 shrink-0 place-items-center">
                {right ? (
                  <Check className="h-5 w-5" style={{ color: "var(--success)" }} strokeWidth={3} />
                ) : (
                  <X className="h-5 w-5 text-destructive" strokeWidth={3} />
                )}
              </div>
              <div className="shrink-0 text-right">
                <span className="font-display text-lg font-bold leading-none">{a.tokensAwarded || 0}</span>
                <div className="mt-0.5 font-label text-[8px] uppercase tracking-[0.1em] text-ink/60">
                  tokens
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
