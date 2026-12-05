// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      host: "127.0.0.1",
      port: 8080,
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "@tanstack/react-router",
        "@tanstack/react-query",
        "recharts",
        "lucide-react",
        "axios",
        "clsx",
        "tailwind-merge",
        "sonner",
      ],
    },
    plugins: [
      {
        name: "wcert-banner",
        configureServer(server) {
          server.httpServer?.once("listening", () => {
            const address = server.httpServer?.address();
            const port = typeof address === "object" && address ? address.port : 8080;
            setTimeout(() => {
              console.log("\n  \x1b[32m✔  Hệ thống WCERT FSMS Frontend đã sẵn sàng!\x1b[0m");
              console.log(`  \x1b[36m➜  Mở trình duyệt tại:\x1b[0m \x1b[1;34mhttp://localhost:${port}/\x1b[0m\n`);
            }, 100);
          });
        },
      },
    ],
  },
});
