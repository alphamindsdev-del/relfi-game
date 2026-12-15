import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { ArrowLeft, Play, Loader2, AlertCircle, Eye } from "lucide-react";
import { getTutorialInfo } from "../lib/api";

export const Route = createFileRoute("/tutorial")({
  head: () => ({
    meta: [
      { title: "REL·FI: How to Play" },
      { name: "robots", content: "index" },
    ],
  }),
  component: TutorialPage,
});

function TutorialPage() {
  const [info, setInfo] = useState<{ exists: boolean; url?: string; filename?: string; uploadedAt?: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getTutorialInfo()
      .then(setInfo)
      .catch(() => setError("Failed to load tutorial"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="relfi-root flex min-h-[100dvh] items-center justify-center bg-hero">
        <div className="panel flex items-center gap-3 px-6 py-5">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span className="text-sm font-bold text-ink">Loading the tutorial…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relfi-root min-h-[100dvh] bg-hero text-ink">
      <div className="mx-auto flex min-h-[100dvh] max-w-4xl flex-col px-4 py-5 sm:px-6 sm:py-8">
        <header className="mb-6 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 py-2 font-label text-[10px] uppercase tracking-[0.08em] text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="wordmark text-2xl">REL·FI</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-2.5 py-1 font-label text-[10px] uppercase leading-none tracking-[0.08em]">
              <Eye className="h-3 w-3 text-primary" /> How to play
            </span>
          </div>
        </header>

        {error && (
          <div className="panel flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[3px_3px_0_#101012]">
              <AlertCircle className="h-7 w-7 text-destructive" />
            </span>
            <h1 className="font-display text-2xl">{error}</h1>
            <p className="max-w-sm text-sm font-semibold text-muted-foreground">
              Check your connection and try again.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
            >
              Go home
            </Link>
          </div>
        )}

        {!error && info && !info.exists && (
          <div className="panel flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-ink bg-[#fff1a8] shadow-[4px_4px_0_#101012]">
              <Play className="h-8 w-8 text-primary" fill="currentColor" />
            </span>
            <div className="eyebrow text-primary">Tutorial</div>
            <h1 className="font-display text-[1.9rem] font-extrabold leading-[1.12]">No tutorial yet</h1>
            <p className="max-w-md text-sm font-medium leading-relaxed text-muted-foreground">
              The tutorial video has not been uploaded yet. Check back later, or start a game and
              learn as you play.
            </p>
            <Link
              to="/"
              className="mt-1 inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3.5 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
            >
              <Play className="h-4 w-4" fill="currentColor" /> Start playing
            </Link>
          </div>
        )}

        {!error && info && info.exists && info.url && (
          <div className="flex flex-1 flex-col gap-5">
            <div className="panel overflow-hidden p-2 sm:p-3">
              <div className="overflow-hidden rounded-xl border-2 border-ink bg-ink">
                <div className="aspect-video">
                  <video
                    key={info.url}
                    className="h-full w-full"
                    controls
                    autoPlay
                    playsInline
                  >
                    <source
                      src={info.url}
                      type={
                        info.url.endsWith(".webm")
                          ? "video/webm"
                          : info.url.endsWith(".mov")
                            ? "video/quicktime"
                            : "video/mp4"
                      }
                    />
                    Your browser does not support video playback.
                  </video>
                </div>
              </div>
            </div>

            <div className="panel p-5 sm:p-6">
              <div className="eyebrow text-primary">Start here</div>
              <h1 className="mt-1.5 font-display text-2xl font-extrabold leading-[1.12] sm:text-[1.9rem]">
                Welcome to REL·FI
              </h1>
              <p className="mt-3 max-w-2xl text-sm font-medium leading-relaxed text-muted-foreground sm:text-base">
                This tutorial walks you through the five patterns, how each round works, how to be
                a Seer, how to think like a Skeptic, and how to win. Watch the video above, then
                jump into a game to practice.
              </p>
              <div className="mt-5">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
                >
                  <Play className="h-4 w-4" fill="currentColor" /> Play now
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
