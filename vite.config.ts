// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Dev only: proxy API + websockets to a locally running worker
  // (`cd backend && npm run dev`). In production the client talks to the
  // deployed worker directly, so this has no effect on the build.
  vite: {
    server: {
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
          ws: true,
        },
      },
    },
  },
  tanstackStart: {
    router: {
      entry: "game/routes/router",
      routesDirectory: "game/routes",
      generatedRouteTree: "game/routes/routeTree.gen.ts",
      routeFileIgnorePattern: "(router|server|start|routeTree\\.gen)\\.",
    },
    start: { entry: "game/routes/start" },
    server: { entry: "game/routes/server" },
  },
});
