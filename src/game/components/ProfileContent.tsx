import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  Compass,
  Crown,
  Eye,
  Feather,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Repeat2,
  Search,
  Settings,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { useAuth } from "../state/auth-store";
import * as api from "../lib/api";
import type { ApiUserProfile } from "../lib/types";
import { getRank, RANKS, type RankTier } from "../lib/ranks";
import { sfx } from "../audio/sound";

const RANK_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  curious: Sparkles,
  "pattern-scout": Search,
  "fiction-mapper": Compass,
  "fact-flipper": Repeat2,
  "signal-seer": Eye,
  "truth-weaver": Feather,
  "grand-seer": Crown,
  "relfi-legend": Star,
};

function RankIcon({ tier, className }: { tier: RankTier; className?: string }) {
  const Icon = RANK_ICONS[tier.id] || Sparkles;
  return <Icon className={className || "h-4 w-4"} />;
}

export function ProfileContent({
  onClose,
  onReplayTour,
  showTourReplay = false,
}: {
  onClose?: () => void;
  onReplayTour?: () => void;
  showTourReplay?: boolean;
}) {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const loadSession = useAuth((s) => s.loadSession);

  const [profile, setProfile] = useState<ApiUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState(user?.display_name || "");
  const [profileAvatar, setProfileAvatar] = useState(user?.avatar_url || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setProfileName(user?.display_name || "");
    setProfileAvatar(user?.avatar_url || "");
  }, [user?.id, user?.display_name, user?.avatar_url]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getMyProfile()
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (!user) return null;

  const tokens = profile?.lifetime_tokens ?? 0;
  const rank = getRank(tokens);
  const tier = rank.current;
  const hue = user.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      await api.updateMe({
        display_name: profileName,
        avatar_url: profileAvatar || undefined,
      });
      await loadSession();
      setSuccess("Profile updated.");
      sfx.correct();
    } catch (err: any) {
      setError(err.message || "Failed to update profile");
    }
    setSaving(false);
  }

  async function refreshProfile() {
    setLoading(true);
    try {
      setProfile(await api.getMyProfile());
    } catch {
      // Keep the last known numbers.
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Rank hero */}
      <div
        className="relative overflow-hidden rounded-2xl border-2 border-ink p-4 shadow-[3px_3px_0_#101012]"
        style={{ background: tier.bg, color: tier.ink }}
      >
        <div
          className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full opacity-25"
          style={{ background: tier.accent }}
          aria-hidden="true"
        />
        <div className="relative flex items-center gap-3">
          <span className="rounded-full bg-white p-0.5 shadow-[2px_2px_0_#101012]">
            <Avatar name={user.display_name} hue={hue} size={56} avatarUrl={user.avatar_url} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-xl font-extrabold leading-tight">
              {user.display_name}
            </div>
            <div className="truncate text-xs font-semibold opacity-75">{user.email}</div>
            <div
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-1 font-label text-[10px] uppercase leading-none tracking-[0.08em]"
              style={{ background: tier.bg === "#101012" ? "#FFD400" : "#ffffff", color: "#101012" }}
            >
              <RankIcon tier={tier} className="h-3.5 w-3.5" />
              {tier.name}
            </div>
          </div>
          <button
            type="button"
            onClick={refreshProfile}
            title="Refresh profile"
            aria-label="Refresh profile"
            className="grid h-8 w-8 shrink-0 place-items-center self-start rounded-full border-2 border-ink bg-white text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <p className="relative mt-3 text-xs font-semibold opacity-80">{tier.tagline}</p>

        <div className="relative mt-3">
          <div className="flex items-end justify-between gap-2 text-xs font-bold">
            <span>{tokens} lifetime token{tokens === 1 ? "" : "s"}</span>
            <span className="font-label text-[10px] uppercase tracking-[0.06em] opacity-80">
              {loading && !profile
                ? "Loading…"
                : rank.next
                  ? `${rank.toNext} to ${rank.next.name}`
                  : "Top rank reached"}
            </span>
          </div>
          <div
            className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-ink"
            style={{ background: tier.bg === "#101012" ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.75)" }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(3, rank.progress * 100)}%`, background: tier.accent }}
            />
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatBox
          label="Global rank"
          value={profile?.global_rank ? `#${profile.global_rank}` : "—"}
          note={profile?.global_rank ? `of ${profile.total_players}` : "Play a game"}
        />
        <StatBox label="Games" value={profile?.games_played ?? 0} note="finished or live" />
        <StatBox
          label="Accuracy"
          value={profile && profile.total_answers > 0 ? `${profile.accuracy}%` : "—"}
          note={`${profile?.correct_answers ?? 0} of ${profile?.total_answers ?? 0} right`}
        />
        <StatBox
          label="Seer calls"
          value={`${profile?.seer_correct ?? 0}/${profile?.seer_rounds ?? 0}`}
          note="right as Seer"
        />
      </div>

      {/* Rank ladder */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="eyebrow flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 text-primary" /> The rank ladder
          </span>
          <span className="font-label text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
            {rank.index + 1} of {RANKS.length}
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          {RANKS.map((t, i) => {
            const reached = tokens >= t.minTokens;
            const isCurrent = i === rank.index;
            const isNext = i === rank.index + 1;
            return (
              <div
                key={t.id}
                className={`flex items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 ${
                  isCurrent
                    ? "border-primary bg-[#fffbe8] shadow-[0_2px_0_#101012]"
                    : reached
                      ? "border-ink/25 bg-white"
                      : "border-ink/10 bg-[#f7f2e6]"
                }`}
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-ink"
                  style={{
                    background: t.bg,
                    color: t.ink,
                    opacity: reached ? 1 : 0.55,
                  }}
                >
                  <RankIcon tier={t} className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span
                      className={`text-[13px] font-bold leading-tight ${
                        reached ? "text-ink" : "text-ink/55"
                      }`}
                    >
                      {t.name}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-primary px-1.5 py-0.5 font-label text-[8px] uppercase leading-none tracking-[0.06em] text-white">
                        you
                      </span>
                    )}
                    {isNext && (
                      <span className="rounded-full border border-ink/20 bg-white px-1.5 py-0.5 font-label text-[8px] uppercase leading-none tracking-[0.06em] text-ink/65">
                        next
                      </span>
                    )}
                  </div>
                  <div
                    className={`truncate text-[10px] font-semibold ${
                      reached ? "text-ink/60" : "text-ink/40"
                    }`}
                  >
                    {t.tagline}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 font-label text-[9px] uppercase tracking-[0.06em] text-ink/60">
                  {isCurrent ? (
                    <span className="font-bold text-ink">{t.minTokens}+</span>
                  ) : reached ? (
                    <>
                      <span>{t.minTokens}</span>
                      <Check className="h-3.5 w-3.5 text-[#08717d]" strokeWidth={3} />
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-ink/35" />
                      <span>{t.minTokens}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] font-semibold leading-relaxed text-muted-foreground">
          Every token you earn in any game counts toward the ladder. Tokens never expire.
        </p>
      </div>

      {/* Edit profile */}
      <details className="rounded-xl border-2 border-ink bg-[#fffdf5] px-3.5 py-2.5">
        <summary className="flex cursor-pointer list-none items-center justify-between font-label text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
          Edit profile
          <ChevronDown className="h-4 w-4" />
        </summary>
        <form onSubmit={saveProfile} className="mt-3 flex flex-col gap-2.5">
          <label className="block">
            <span className="eyebrow mb-1 block">Display name</span>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary"
              required
              minLength={1}
              maxLength={50}
            />
          </label>
          <label className="block">
            <span className="eyebrow mb-1 block">Avatar URL (optional)</span>
            <input
              type="url"
              value={profileAvatar}
              placeholder="https://…"
              onChange={(e) => setProfileAvatar(e.target.value)}
              className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary"
            />
          </label>
          {error && <p className="text-xs font-bold text-destructive">{error}</p>}
          {success && <p className="text-xs font-bold text-[#08717d]">{success}</p>}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-gradient px-5 py-3 font-display text-[13px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings className="h-4 w-4" />}
            Save changes
          </button>
        </form>
      </details>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-bold">
        {showTourReplay && onReplayTour && (
          <button
            type="button"
            onClick={() => {
              onReplayTour();
              onClose?.();
            }}
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <Sparkles className="h-3.5 w-3.5" /> Replay the tour
          </button>
        )}
        {user.role === "admin" && (
          <Link
            to="/admin"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => onClose?.()}
          >
            Admin
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            logout();
            onClose?.();
          }}
          className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-destructive"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );
}

function StatBox({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-xl border-2 border-ink bg-white px-2 py-2.5 text-center shadow-[0_2px_0_#101012]">
      <div className="font-display text-lg font-extrabold leading-none">{value}</div>
      <div className="mt-1.5 font-label text-[8px] uppercase tracking-[0.1em] text-ink/65">
        {label}
      </div>
      {note && (
        <div className="mt-0.5 truncate text-[9px] font-semibold text-ink/45">{note}</div>
      )}
    </div>
  );
}
