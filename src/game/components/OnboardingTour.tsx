import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pointer, X } from "lucide-react";
import { sfx } from "../audio/sound";

export const TOUR_STORAGE_KEY = "relfi_onboarding_v1";
export const TOUR_START_EVENT = "relfi:start-tour";

type TourStep = {
  target: string;
  title: string;
  body: string;
  icon: string;
};

const STEPS: TourStep[] = [
  {
    target: '[data-tour="play"]',
    icon: "▶",
    title: "Tap Play to begin",
    body: "Choose Solo, play with bots, or open a room for friends. This is where every game starts.",
  },
  {
    target: '[data-tour="join"]',
    icon: "#",
    title: "Join with a code",
    body: "A friend shares a 5 character room code. Type it here to sit at their table.",
  },
  {
    target: '[data-tour="leaderboard"]',
    icon: "★",
    title: "Climb the token board",
    body: "Every token you earn counts on the global board and moves you up the rank ladder in your profile.",
  },
  {
    target: '[data-tour="how-to-play"]',
    icon: "?",
    title: "How to play",
    body: "Open the guide any time you want the rules, roles, and scoring explained again.",
  },
  {
    target: '[data-tour="sound"]',
    icon: "♪",
    title: "Sound and music",
    body: "Tap here to mute effects or the soundtrack. Pick your favourite track inside Game settings before you start.",
  },
  {
    target: '[data-tour="account"]',
    icon: "☺",
    title: "Your profile and rank",
    body: "Sign in or tap your avatar to see your profile, stats, rank progress, and the full rank ladder.",
  },
];

const TOOLTIP_W = 320;

export function OnboardingTour({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  // Show once per browser, after the first paint settles.
  useEffect(() => {
    if (!active) return;
    let done = false;
    try {
      done = localStorage.getItem(TOUR_STORAGE_KEY) === "1";
    } catch {
      done = true;
    }
    if (done) return;
    const timer = setTimeout(() => {
      setStep(0);
      setOpen(true);
    }, 800);
    return () => clearTimeout(timer);
  }, [active]);

  // "Replay the tour" from the profile fires this event.
  useEffect(() => {
    const onStart = () => {
      try {
        localStorage.removeItem(TOUR_STORAGE_KEY);
      } catch {}
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_START_EVENT, onStart);
    return () => window.removeEventListener(TOUR_START_EVENT, onStart);
  }, []);

  // Close if the player leaves the landing screen.
  useEffect(() => {
    if (!active && open) setOpen(false);
  }, [active, open]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {}
    setOpen(false);
  }, []);

  const next = useCallback(() => {
    sfx.tick();
    if (step >= STEPS.length - 1) finish();
    else setStep((s) => s + 1);
  }, [step, finish]);

  // Track the highlighted element as the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    const current = STEPS[step];
    const update = () => {
      const el = document.querySelector(current.target) as HTMLElement | null;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setRect(el ? el.getBoundingClientRect() : null);
    };
    const el = document.querySelector(current.target) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 80) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    update();
    const interval = setInterval(update, 180);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearInterval(interval);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, step]);

  // Keyboard: Esc skips, Enter / Space goes on.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, next]);

  if (!open) return null;

  const current = STEPS[step];
  const vw = viewport.w || (typeof window !== "undefined" ? window.innerWidth : 1024);
  const vh = viewport.h || (typeof window !== "undefined" ? window.innerHeight : 768);
  const tipWidth = Math.min(TOOLTIP_W, vw - 24);

  let tipStyle: React.CSSProperties = {
    left: Math.max(12, (vw - tipWidth) / 2),
    top: Math.max(12, vh / 2 - 100),
    width: tipWidth,
  };
  if (rect) {
    const preferBelow = rect.bottom + 230 < vh;
    const top = preferBelow
      ? Math.min(vh - 210, rect.bottom + 22)
      : Math.max(12, rect.top - 210);
    const left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - tipWidth / 2),
      vw - tipWidth - 12
    );
    tipStyle = { left, top, width: tipWidth };
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="How to use REL·FI">
      {/* Click-blocking dim layer */}
      <div className="absolute inset-0 bg-[#101012]/70" onClick={finish} />

      {/* Spotlight ring around the button */}
      {rect && (
        <>
          <motion.div
            layout
            className="pointer-events-none fixed z-[72] rounded-2xl border-4 border-[#FFD400]"
            style={{
              left: Math.max(4, rect.left - 7),
              top: Math.max(4, rect.top - 7),
              width: rect.width + 14,
              height: rect.height + 14,
              boxShadow: "0 0 0 4px #101012, 0 0 0 9999px rgba(16,16,18,0.28)",
            }}
            animate={{ scale: [1, 1.035, 1] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
          {/* Animated pointing hand */}
          <motion.span
            className="pointer-events-none fixed z-[76] grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-[#FFD400] text-ink shadow-[2px_2px_0_#101012]"
            style={{
              left: Math.min(vw - 52, Math.max(8, rect.right - 18)),
              top: Math.min(vh - 52, Math.max(8, rect.bottom - 10)),
            }}
            animate={{
              x: [0, -10, -10, 0],
              y: [0, -8, -8, 0],
              rotate: [0, -16, -16, 0],
            }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut", times: [0, 0.35, 0.65, 1] }}
          >
            <Pointer className="h-5 w-5" fill="currentColor" strokeWidth={2.5} />
            <motion.span
              className="absolute -inset-2 rounded-full border-2 border-[#FFD400]"
              animate={{ scale: [0.8, 1.5], opacity: [0.9, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
            />
          </motion.span>
        </>
      )}

      {/* Coach card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97 }}
          transition={{ duration: 0.22 }}
          className="fixed z-[80] rounded-2xl border-2 border-ink bg-white p-4 text-ink shadow-[4px_4px_0_#101012]"
          style={tipStyle}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-label text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              <span className="grid h-5 w-5 place-items-center rounded-full border-2 border-ink bg-[#FFD400] font-display text-[10px] font-bold text-ink">
                {current.icon}
              </span>
              Step {step + 1} of {STEPS.length}
            </span>
            <button
              type="button"
              onClick={finish}
              aria-label="Close tour"
              className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-[#fff1a8] hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <h3 className="mt-2 font-display text-lg font-extrabold leading-tight">{current.title}</h3>
          <p className="mt-1.5 text-[13px] font-medium leading-relaxed text-foreground/75">
            {current.body}
          </p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={finish}
              className="font-label text-[10px] uppercase tracking-[0.08em] text-muted-foreground hover:text-ink"
            >
              Skip tour
            </button>
            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tick();
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  className="rounded-xl border-2 border-ink bg-white px-3 py-2 font-label text-[10px] uppercase tracking-[0.06em] text-ink shadow-[0_2px_0_#101012] active:translate-y-[2px] active:shadow-none"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={next}
                className="rounded-xl bg-primary-gradient px-4 py-2 font-display text-[12px] font-bold uppercase tracking-[0.05em] text-primary-foreground"
              >
                {step >= STEPS.length - 1 ? "Got it" : "Next"}
              </button>
            </div>
          </div>
          <div className="mt-3 flex justify-center gap-1.5">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? "w-5 bg-primary" : "w-1.5 bg-ink/20"
                }`}
              />
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
