import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Nitro picks its deploy target from the environment: Vercel builds get the Vercel preset,
// local builds get a Node server you can run with `node .output/server/index.mjs`.
export default defineConfig({
  server: { port: 3000 },
  plugins: [
    tsConfigPaths(),
    // src/server.ts wraps TanStack Start's server entry with a friendly SSR error page.
    tanstackStart({ server: { entry: "server" } }),
    nitro(),
    viteReact(),
    tailwindcss(),
  ],
});
