import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import * as api from "../lib/api";
import { useAuth } from "../state/auth-store";

export const Route = createFileRoute("/magic-link")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  head: () => ({
    meta: [
      { title: "REL·FI: Signing you in" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MagicLinkPage,
});

function MagicLinkPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setError("This sign in link is missing its code. Ask for a new magic link.");
      return;
    }
    api
      .exchangeMagicLink(token)
      .then(async () => {
        await useAuth.getState().loadSession();
        navigate({ to: "/" });
      })
      .catch((err: any) => {
        setError(err.message || "This sign in link is invalid or has expired.");
      });
  }, [token, navigate]);

  return (
    <div className="relfi-root flex min-h-[100dvh] items-center justify-center bg-hero px-4 text-ink">
      <div className="panel w-full max-w-md p-6 text-center">
        {error ? (
          <>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border-2 border-ink bg-[#ffe3e5] text-destructive">
              <AlertCircle className="h-6 w-6" />
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold">Link did not work</h1>
            <p className="mt-2 text-sm font-semibold text-muted-foreground">{error}</p>
            <Link
              to="/"
              className="mt-5 inline-flex w-full items-center justify-center rounded-2xl bg-primary-gradient px-5 py-3.5 font-display text-sm font-bold uppercase tracking-[0.05em] text-primary-foreground"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
            <h1 className="mt-3 font-display text-2xl font-extrabold">Signing you in…</h1>
            <p className="mt-2 text-sm font-semibold text-muted-foreground">
              One moment while we open your table.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
