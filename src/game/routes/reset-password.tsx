import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Check, KeyRound, Loader2 } from "lucide-react";
import * as api from "../lib/api";
import { useAuth } from "../state/auth-store";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  head: () => ({
    meta: [
      { title: "REL·FI: Choose a new password" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(token, password);
      await useAuth.getState().loadSession();
      setDone(true);
      setTimeout(() => navigate({ to: "/" }), 900);
    } catch (err: any) {
      setError(err.message || "Could not reset your password. Ask for a new link.");
    }
    setLoading(false);
  }

  return (
    <div className="relfi-root flex min-h-[100dvh] flex-col bg-hero text-ink">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 py-2 font-label text-[10px] uppercase tracking-[0.08em] text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Home
        </Link>
        <span className="flex flex-col items-end leading-none">
          <span className="wordmark text-2xl">REL·FI</span>
          <span className="mt-1 font-label text-[6.5px] uppercase tracking-[0.24em] text-ink/70">
            Insight Games
          </span>
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-12">
        <div className="panel p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[2px_2px_0_#101012]">
              <KeyRound className="h-5 w-5 text-ink" />
            </span>
            <div>
              <div className="eyebrow text-primary">Password reset</div>
              <h1 className="font-display text-2xl font-extrabold leading-tight">
                Choose a new password
              </h1>
            </div>
          </div>

          {!token ? (
            <div className="mt-5">
              <p className="text-sm font-semibold text-destructive">
                This link is missing its reset code. Ask for a new reset email from the sign in
                screen.
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex w-full items-center justify-center rounded-2xl bg-primary-gradient px-5 py-3.5 font-display text-sm font-bold uppercase tracking-[0.05em] text-primary-foreground"
              >
                Back to sign in
              </Link>
            </div>
          ) : done ? (
            <div className="mt-5 flex flex-col items-center gap-3 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-ink bg-[#ddf7fa] text-[#08717d]">
                <Check className="h-6 w-6" strokeWidth={3} />
              </span>
              <p className="text-sm font-bold">Password saved. Taking you to the game…</p>
              <Link to="/" className="text-xs font-bold text-muted-foreground underline">
                Go now
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3">
              <p className="text-sm font-medium leading-relaxed text-foreground/75">
                Pick something you will remember. At least 8 characters.
              </p>
              <label className="block">
                <span className="eyebrow mb-1.5 block">New password</span>
                <input
                  type="password"
                  autoFocus
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </label>
              <label className="block">
                <span className="eyebrow mb-1.5 block">Repeat the password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Type it again"
                  minLength={8}
                  className="w-full rounded-xl border-2 border-[#e5e5e5] bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  required
                />
              </label>
              {error && <p className="text-xs font-bold text-destructive">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-gradient px-6 py-3.5 font-display text-[15px] font-bold uppercase tracking-[0.04em] text-primary-foreground disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Save new password
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
