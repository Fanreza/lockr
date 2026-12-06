import path from "path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function localApiPlugin(): Plugin {
  return {
    name: "signet-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        if (pathname === "/api/auth") {
          const mod = await import("./api/auth.mjs");
          await mod.default(req, res);
          return;
        }
        if (pathname === "/api/console") {
          const mod = await import("./api/console.mjs");
          await mod.default(req, res);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load server-only env vars into Node process.env ONLY (never exposed to browser via define/VITE_)
  const env = loadEnv(mode, process.cwd(), "");
  if (env.SUPABASE_URL) process.env.SUPABASE_URL = env.SUPABASE_URL;
  if (env.SUPABASE_PUBLISHABLE_KEY) process.env.SUPABASE_PUBLISHABLE_KEY = env.SUPABASE_PUBLISHABLE_KEY;

  return {
    plugins: [react(), tailwindcss(), localApiPlugin()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      port: 5176,
      strictPort: true,
    },
  };
});
