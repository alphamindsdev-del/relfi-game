import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "./styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="relfi-root flex min-h-[100dvh] items-center justify-center bg-hero px-4 text-ink">
      <div className="panel w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mx-auto w-fit">
          <span className="wordmark text-3xl">REL·FI</span>
        </div>
        <h1 className="mt-5 font-display text-6xl leading-none text-primary [text-shadow:0.07em_0.07em_0_#1FC8DC]">404</h1>
        <h2 className="mt-4 font-display text-2xl">Page not found</h2>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">
          The page you are looking for does not exist or has moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="relfi-root flex min-h-[100dvh] items-center justify-center bg-hero px-4 text-ink">
      <div className="panel w-full max-w-md rounded-3xl p-8 text-center">
        <div className="eyebrow text-primary">Something went wrong</div>
        <h1 className="mt-2 font-display text-3xl leading-tight">This page did not load</h1>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">
          Something went wrong on our end. Refresh the page or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-xl bg-primary-gradient px-5 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-xl border-2 border-ink bg-white px-5 py-3 font-display text-sm uppercase tracking-[0.06em] text-ink shadow-[0_3px_0_#101012] transition-colors hover:bg-[#fff6d6] active:translate-y-[2px] active:shadow-none"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#FFD400" },
      { title: "REL·FI: the social deduction party game" },
      {
        name: "description",
        content:
          "REL·FI is a live social deduction party game. Read the statement, spot the Seer, bluff the Skeptic, lock in your answer.",
      },
      { property: "og:title", content: "REL·FI: social deduction, live" },
      {
        property: "og:description",
        content: "Read the card. Spot the Seer. Lock in. A premium live party game.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Russo+One&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  );
}
