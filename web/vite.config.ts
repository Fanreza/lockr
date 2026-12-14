import path from "path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function localApiPlugin(): Plugin {
  return {
    name: "lockr-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        try {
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
          if (pathname === "/api/relay") {
            const mod = await import("./api/relay.mjs");
            await mod.default(req, res);
            return;
          }
          if (pathname === "/api/webhook-test") {
            const mod = await import("./api/webhook-test.mjs");
            await mod.default(req, res);
            return;
          }
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = 502;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Local API upstream error" }));
          }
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
  for (const key of [
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "LOCKR_CHAIN_ID",
    "LOCKR_RPC_URL",
    "LOCKR_NAMESPACE",
    "LOCKR_VAULT_PATH",
    "LOCKR_TOKEN_PATH",
    "LOCKR_GNOWEB_BASE",
    "LOCKR_RELAYER_PRIVKEY",
    "LOCKR_SPONSOR_UGNOT",
    "LOCKR_DAILY_CREATE_LIMIT",
  ]) {
    if (env[key]) process.env[key] = env[key];
  }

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
