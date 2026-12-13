import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { motion } from "framer-motion";
import { Fingerprint, Copy, Check } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  ConsoleApp,
  ConsoleStore,
  GNOWEB_VAULT_URL,
  LiveStats,
  getActiveApp,
  qeval,
  randId,
} from "@/lib/store";
import {
  createWorkspaceAgentKey,
  createWorkspaceApp,
  createWorkspacePolicy,
  fetchWorkspace,
  generateLocalSecret,
  getAuthSession,
  rotateWorkspaceSecret,
  signInEmail,
  signOutApi,
  signUpEmail,
  toggleWorkspacePolicy,
  updateWorkspaceApp,
} from "@/lib/api";

type ViewKey = "overview" | "branding" | "policies" | "agents" | "billing";

const SWATCHES = ["#6366f1", "#0f766e", "#2563eb", "#9333ea", "#e11d48"];

const NAV_ITEMS: Array<{ key: ViewKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "branding", label: "Login & Branding" },
  { key: "policies", label: "Policy Engine" },
  { key: "agents", label: "Agent Wallets" },
  { key: "billing", label: "Plans & Billing" },
];

interface ConsoleSession {
  method: "passkey" | "email" | "sandbox";
  identifier: string;
}

const AUTH_KEY = "lockr_console_auth_v1";

function loadSession(): ConsoleSession | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as ConsoleSession) : null;
  } catch {
    return null;
  }
}

export function DashboardPage({
  store,
  updateStore,
  navigate,
}: {
  store: ConsoleStore;
  updateStore: (next: ConsoleStore) => void;
  navigate: (path: string) => void;
}) {
  const [session, setSession] = useState<ConsoleSession | null>(() => loadSession());
  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState("");
  const [authInfo, setAuthInfo] = useState("");
  const [view, setView] = useState<ViewKey>("overview");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [polName, setPolName] = useState("AI Agent Daily Limit");
  const [polPerTx, setPolPerTx] = useState("1.0");
  const [polTotal, setPolTotal] = useState("5.0");
  const [agentName, setAgentName] = useState("treasury-rebalancer-1");
  const [agentCap, setAgentCap] = useState("5.0");
  const [agentMsg, setAgentMsg] = useState("");
  const [creatingApp, setCreatingApp] = useState(false);
  const [newAppName, setNewAppName] = useState("");
  const [liveStats, setLiveStats] = useState<LiveStats | null>(null);

  const app = getActiveApp(store);

  const hydrateCloudWorkspace = async (userId: string, email: string) => {
    setCloudUserId(userId);
    saveSession({ method: "email", identifier: email || "Developer" });
    setLoadingWorkspace(true);
    let remote = await fetchWorkspace();
    if (!remote) {
      const firstApp: ConsoleApp = {
        id: randId("lk_live"),
        secret: "lk_sk_...",
        name: "My App",
        color: "#6366f1",
        plan: "developer",
        methods: { passkey: true, email: true, wallet: true },
        autoWallet: true,
        policies: [],
      };
      const created = await createWorkspaceApp(firstApp);
      if (created?.dbId) {
        firstApp.dbId = created.dbId;
        if (created.secretPrefix) firstApp.secret = created.secretPrefix;
        if (created.secretRaw) setRevealedSecret(created.secretRaw);
        remote = { activeAppId: firstApp.id, apps: [firstApp] };
      }
    }
    if (remote) updateStore(remote);
    setLoadingWorkspace(false);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const [auth, stats] = await Promise.all([
        getAuthSession(),
        qeval<LiveStats>("GetStatsJSON()").catch(() => null),
      ]);
      if (!active) return;
      if (stats) setLiveStats(stats);
      setCloudConfigured(auth.configured);
      if (auth.user) {
        await hydrateCloudWorkspace(auth.user.id, auth.user.email);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const saveSession = (next: ConsoleSession | null) => {
    setSession(next);
    if (!next) {
      signOutApi().catch(() => {});
      setCloudUserId(null);
    }
    try {
      if (next) localStorage.setItem(AUTH_KEY, JSON.stringify(next));
      else localStorage.removeItem(AUTH_KEY);
    } catch {
      // ignore storage error
    }
  };

  const loginWithPasskey = async () => {
    setAuthErr("");
    try {
      if (!window.PublicKeyCredential) {
        throw new Error("Passkey not supported in this browser. Use email or sandbox mode.");
      }
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Lockr Console", id: location.hostname },
          user: { id: userId, name: "developer@lockr.app", displayName: "Lockr Developer" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
          timeout: 60000,
        },
      });
      saveSession({ method: "passkey", identifier: "Hardware Passkey" });
    } catch (e) {
      setAuthErr(e instanceof Error ? e.message : "Passkey sign-in canceled.");
    }
  };

  const loginWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim();
    if (!cleaned || !cleaned.includes("@")) {
      setAuthErr("Enter a valid work email address.");
      return;
    }
    setAuthErr("");
    setAuthInfo("");
    if (cloudConfigured) {
      if (passwordInput.length < 6) {
        setAuthErr("Password must be at least 6 characters.");
        return;
      }
      setAuthBusy(true);
      try {
        if (authMode === "signup") {
          const r = await signUpEmail(cleaned, passwordInput);
          if (!r.ok || r.data.error) {
            setAuthErr(r.data.error || "Sign-up failed.");
            return;
          }
          if (r.data.user) {
            await hydrateCloudWorkspace(r.data.user.id, r.data.user.email);
          } else if (r.data.message) {
            setAuthInfo(r.data.message);
          }
        } else {
          const r = await signInEmail(cleaned, passwordInput);
          if (!r.ok || r.data.error || !r.data.user) {
            setAuthErr(r.data.error || "Invalid credentials.");
            return;
          }
          await hydrateCloudWorkspace(r.data.user.id, r.data.user.email);
        }
      } finally {
        setAuthBusy(false);
      }
      return;
    }
    saveSession({ method: "email", identifier: cleaned });
  };

  if (!session) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center bg-[#090a0f] px-5 py-12 text-[#fafafb]"
        style={{
          backgroundImage:
            "radial-gradient(640px 320px at 50% 0%, rgba(99, 102, 241, 0.2), transparent 70%)",
        }}
      >
        <div className="w-full max-w-[400px] rounded-2xl border border-white/[0.1] bg-[#11131a] p-8 shadow-[0_24px_64px_rgba(0,0,0,0.5)]">
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandMark size={36} />
            <h1 className="mt-4 font-[Plus_Jakarta_Sans] text-[22px] font-bold tracking-[-0.02em] text-white">
              Sign in to Lockr Console
            </h1>
            <p className="mt-1 text-[13.5px] text-[#94a3b8]">
              Manage your apps, login branding, and wallet policies.
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={loginWithPasskey}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#6366f1] py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#5558e6]"
          >
            <Fingerprint className="h-4 w-4" />
            Continue with Passkey
          </motion.button>

          <div className="my-5 flex items-center gap-3 text-[12px] text-[#64748b]">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span>or</span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <form onSubmit={loginWithEmail} className="grid gap-2.5">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[14px] text-white placeholder-[#64748b] outline-none focus:border-[#6366f1]"
            />
            {cloudConfigured && (
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password (min. 6 characters)"
                className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[14px] text-white placeholder-[#64748b] outline-none focus:border-[#6366f1]"
              />
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full cursor-pointer rounded-[10px] border border-white/[0.14] bg-white/[0.04] py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:border-white/30 disabled:opacity-60"
            >
              {authBusy
                ? "Please wait..."
                : authMode === "signup"
                ? "Create Developer Account"
                : "Sign in with Email"}
            </button>
            {cloudConfigured && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode((m) => (m === "signin" ? "signup" : "signin"));
                  setAuthErr("");
                  setAuthInfo("");
                }}
                className="mt-0.5 cursor-pointer text-center text-[12.5px] font-medium text-[#94a3b8] hover:text-white"
              >
                {authMode === "signin"
                  ? "New to Lockr? Create an account"
                  : "Already have an account? Sign in"}
              </button>
            )}
          </form>

          {authErr && (
            <div className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-[12.5px] font-medium text-red-300">
              {authErr}
            </div>
          )}
          {authInfo && (
            <div className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-[12.5px] font-medium text-emerald-300">
              {authInfo}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 text-[12.5px] text-[#94a3b8]">
            <button type="button" onClick={() => navigate("/")} className="cursor-pointer hover:text-white">
              ← Back to Website
            </button>
            <button
              type="button"
              onClick={() => saveSession({ method: "sandbox", identifier: "Sandbox Developer" })}
              className="cursor-pointer font-semibold text-[#818cf8] hover:text-white"
            >
              Try Sandbox →
            </button>
          </div>
        </div>
      </div>
    );
  }

  const patchApp = (patch: Partial<ConsoleApp>) => {
    const updated = { ...app, ...patch };
    const apps = store.apps.map((a) => (a.id === app.id ? updated : a));
    updateStore({ ...store, apps });
    if (cloudUserId && updated.dbId) {
      updateWorkspaceApp(updated).catch(() => {});
    }
  };

  const handleCreateApp = async () => {
    const trimmed = newAppName.trim();
    if (!trimmed) return;
    const localSec = generateLocalSecret();
    const nextApp: ConsoleApp = {
      id: randId("lk_live"),
      secret: localSec.prefix,
      name: trimmed,
      color: "#6366f1",
      plan: "developer",
      methods: { passkey: true, email: true, wallet: false },
      autoWallet: true,
      policies: [{ id: randId("pol"), name: "Default Spend Cap", maxPerTx: 1.0, allowance: 5.0, active: true }],
    };
    if (cloudUserId) {
      const created = await createWorkspaceApp(nextApp);
      if (created?.dbId) {
        nextApp.dbId = created.dbId;
        if (created.secretPrefix) nextApp.secret = created.secretPrefix;
        if (created.secretRaw) setRevealedSecret(created.secretRaw);
      }
    } else {
      setRevealedSecret(localSec.raw);
    }
    updateStore({ activeAppId: nextApp.id, apps: [...store.apps, nextApp] });
    setNewAppName("");
    setCreatingApp(false);
  };

  const handleRotateSecret = async () => {
    const rotated =
      cloudUserId && app.dbId ? await rotateWorkspaceSecret(app.dbId) : generateLocalSecret();
    if (!rotated) return;
    setRevealedSecret(rotated.raw);
    patchApp({ secret: rotated.prefix });
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1100);
    } catch {
      // ignore clipboard errors
    }
  };

  const enabledMethods = Object.entries(app.methods)
    .filter(([, v]) => v)
    .map(([k]) => `'${k}'`)
    .join(", ");

  const sdkSnippet = `import { LockrApp } from "@lockr/sdk";

export const lockr = new LockrApp({
  appId: "${app.id}",
  loginMethods: [${enabledMethods || "'passkey'"}],
  embeddedWallets: {
    createOnLogin: "${app.autoWallet ? "all-users" : "off"}"
  }
});`;

  const agentSnippet = `import { LockrServerClient } from "@lockr/sdk";

const lockr = new LockrServerClient({
  appId: "${app.id}",
  appSecret: process.env.LOCKR_APP_SECRET!,
});

const session = await lockr.prepareAgentSession({
  accountId: "alex",
  keyId: "${agentName || "agent-1"}",
  policyId: "${app.policies[0]?.id || "pol_default"}",
  expiryHeight: currentHeight + 2000,
});`;

  const mauCapLabel =
    app.plan === "core"
      ? "of 2,499 Core MAUs"
      : app.plan === "scale"
      ? "of 9,999 Scale MAUs"
      : "of 499 free MAUs";

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#090a0f] text-[#fafafb] md:grid-cols-[248px_1fr]">
      {/* Sidebar */}
      <aside className="flex flex-col justify-between gap-5 border-b border-white/[0.08] bg-[#0e1017] px-4 py-4.5 md:border-r md:border-b-0">
        <div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 px-1.5 py-1 font-[Plus_Jakarta_Sans] text-[17px] font-bold tracking-[-0.02em] text-white"
          >
            <BrandMark size={22} />
            Lockr Console
          </button>

          <div className="mt-3.5 flex gap-1.5">
            <select
              value={app.id}
              onChange={(e) => updateStore({ ...store, activeAppId: e.target.value })}
              className="flex-1 rounded-lg border border-white/[0.12] bg-[#161923] px-2.5 py-2 text-[13px] font-semibold text-white outline-none focus:border-[#6366f1]"
            >
              {store.apps.map((a) => (
                <option key={a.id} value={a.id} className="bg-[#161923]">
                  {a.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreatingApp((v) => !v)}
              title="Create new app"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-white/[0.12] bg-[#161923] text-[16px] font-semibold text-white hover:border-[#6366f1]"
            >
              +
            </button>
          </div>

          {creatingApp && (
            <div className="mt-2 flex gap-1.5">
              <input
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
                placeholder="New app name"
                className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-2.5 py-1.5 text-[12.5px] text-white outline-none focus:border-[#6366f1]"
              />
              <button
                type="button"
                onClick={handleCreateApp}
                className="cursor-pointer rounded-lg bg-[#6366f1] px-2.5 py-1.5 text-[12px] font-semibold text-white"
              >
                Add
              </button>
            </div>
          )}

          <nav className="mt-5 grid gap-0.5">
            {NAV_ITEMS.map(({ key, label }) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-left text-[13.5px] transition-colors ${
                    active
                      ? "bg-[#6366f1] font-semibold text-white"
                      : "font-medium text-[#94a3b8] hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="grid gap-1.5 border-t border-white/[0.08] pt-3.5 text-[12.5px]">
          <div className="mb-1 flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#161923] px-2.5 py-2">
            <span className="truncate font-medium text-white">{session.identifier}</span>
            <button
              type="button"
              onClick={() => saveSession(null)}
              className="cursor-pointer text-[11.5px] font-semibold text-[#94a3b8] hover:text-white"
            >
              Sign out
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate("/demo")}
            className="cursor-pointer px-1.5 py-1 text-left font-medium text-[#94a3b8] hover:text-white"
          >
            Open Live Demo →
          </button>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="cursor-pointer px-1.5 py-1 text-left font-medium text-[#94a3b8] hover:text-white"
          >
            ← Back to Website
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0e1017] px-7 py-3.5">
          <h1 className="font-[Plus_Jakarta_Sans] text-[18px] font-bold tracking-[-0.02em] text-white">
            {NAV_ITEMS.find((n) => n.key === view)?.label}
          </h1>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-lg border border-white/[0.14] bg-white/[0.03] px-3.5 py-2 text-[13px] font-semibold text-white hover:border-white/30"
            >
              Preview in Demo
            </button>
            <span className="rounded-lg bg-[#6366f1]/15 px-3 py-2 text-[12.5px] font-semibold text-[#818cf8]">
              Saved
            </span>
          </div>
        </header>

        <main className="w-full max-w-[1040px] p-7">
          {view === "overview" && (
            <Skeleton loading={loadingWorkspace} id="console-overview">
              <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <div className="text-[12.5px] font-medium text-[#94a3b8]">On-Chain Smart Accounts</div>
                  <div className="mt-1.5 font-[Plus_Jakarta_Sans] text-[26px] font-bold tracking-[-0.03em] tabular-nums text-white">
                    {liveStats ? liveStats.accounts : "..."}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#64748b]">
                    <a href={GNOWEB_VAULT_URL} target="_blank" rel="noreferrer" className="text-[#818cf8] hover:underline">
                      Live onyx-1 vault →
                    </a>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <div className="text-[12.5px] font-medium text-[#94a3b8]">Verified Vault Txs</div>
                  <div className="mt-1.5 font-[Plus_Jakarta_Sans] text-[26px] font-bold tracking-[-0.03em] tabular-nums text-white">
                    {liveStats ? liveStats.transactions : "..."}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#64748b]">ES256 P-256 & Ed25519</div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <div className="text-[12.5px] font-medium text-[#94a3b8]">Settled Volume</div>
                  <div className="mt-1.5 font-[Plus_Jakarta_Sans] text-[26px] font-bold tracking-[-0.03em] tabular-nums text-white">
                    {liveStats ? `${(liveStats.totalVolumeUgnot / 1e6).toFixed(2)} GNOT` : "..."}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#64748b]">{mauCapLabel}</div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <div className="text-[12.5px] font-medium text-[#94a3b8]">Active Policies</div>
                  <div className="mt-1.5 font-[Plus_Jakarta_Sans] text-[26px] font-bold tracking-[-0.03em] tabular-nums text-white">
                    {app.policies.filter((p) => p.active).length}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#64748b]">Enforced on sessions</div>
                </div>
              </div>

              <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">API Credentials</h2>
                  <div className="mb-1.5 text-[12px] text-[#94a3b8]">App ID (Client SDK)</div>
                  <div className="mb-3.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2.5 font-mono text-[12px] text-[#e2e8f0]">
                    <span className="truncate">{app.id}</span>
                    <button
                      type="button"
                      onClick={() => copyText("appid", app.id)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/[0.12] bg-[#161923] px-2.5 py-1 font-sans text-[11.5px] font-semibold text-white"
                    >
                      {copiedId === "appid" ? <Check className="h-3 w-3 text-[#818cf8]" /> : <Copy className="h-3 w-3" />}
                      {copiedId === "appid" ? "Copied" : "Copy"}
                    </button>
                  </div>

                  <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#94a3b8]">
                    <span>App Secret (Server SDK)</span>
                    <button
                      type="button"
                      onClick={handleRotateSecret}
                      className="cursor-pointer font-sans text-[11.5px] font-semibold text-[#818cf8] hover:text-white"
                    >
                      Rotate secret
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2.5 font-mono text-[12px] text-[#e2e8f0]">
                    <span className="truncate">{revealedSecret || app.secret}</span>
                    <button
                      type="button"
                      onClick={() => copyText("secret", revealedSecret || app.secret)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/[0.12] bg-[#161923] px-2.5 py-1 font-sans text-[11.5px] font-semibold text-white"
                    >
                      {copiedId === "secret" ? <Check className="h-3 w-3 text-[#818cf8]" /> : <Copy className="h-3 w-3" />}
                      {copiedId === "secret" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  {revealedSecret && (
                    <div className="mt-2.5 rounded-lg bg-[#6366f1]/15 px-3 py-2 text-[12px] font-medium text-[#c7d2fe]">
                      Save this secret now. For security, only its prefix is stored after you leave this page.
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                  <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">Quick Install</h2>
                  <pre className="overflow-x-auto rounded-[10px] border border-white/[0.06] bg-[#0c0e14] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                    {sdkSnippet}
                  </pre>
                </div>
              </div>
            </Skeleton>
          )}

          {view === "branding" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                <h2 className="mb-4 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                  Login Modal Configuration
                </h2>

                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">App Name</label>
                  <input
                    value={app.name}
                    onChange={(e) => patchApp({ name: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>

                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Brand Color</label>
                  <div className="flex gap-2">
                    {SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => patchApp({ color: c })}
                        style={{ backgroundColor: c }}
                        className={`h-7 w-7 cursor-pointer rounded-[7px] border-2 transition-transform ${
                          app.color === c ? "scale-105 border-white" : "border-transparent"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-white/[0.08] text-[13.5px] text-[#cbd5e1]">
                  {(
                    [
                      ["passkey", "Passkey (TouchID / FaceID)"],
                      ["email", "Email login"],
                      ["wallet", "External wallet connector"],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center justify-between py-2.5">
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={app.methods[k]}
                        onChange={(e) =>
                          patchApp({ methods: { ...app.methods, [k]: e.target.checked } })
                        }
                        className="h-4 w-4 accent-[#6366f1]"
                      />
                    </label>
                  ))}
                  <label className="flex cursor-pointer items-center justify-between py-2.5">
                    <span>Auto-create embedded wallet on login</span>
                    <input
                      type="checkbox"
                      checked={app.autoWallet}
                      onChange={(e) => patchApp({ autoWallet: e.target.checked })}
                      className="h-4 w-4 accent-[#6366f1]"
                    />
                  </label>
                </div>
              </div>

              <div>
                <div className="flex justify-center rounded-xl border border-white/[0.08] bg-[#0c0e14] p-6">
                  <div className="w-full max-w-[340px] rounded-2xl border border-white/[0.1] bg-[#161923] p-6 text-center">
                    <div
                      style={{ backgroundColor: app.color }}
                      className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl font-[Plus_Jakarta_Sans] text-[18px] font-bold text-white"
                    >
                      {(app.name[0] || "A").toUpperCase()}
                    </div>
                    <h3 className="font-[Plus_Jakarta_Sans] text-[18px] font-bold text-white">
                      Sign in to {app.name || "App"}
                    </h3>
                    <p className="mt-1 mb-4 text-[12.5px] text-[#94a3b8]">
                      {app.autoWallet ? "Instant wallet included" : "Sign in to continue"}
                    </p>
                    {app.methods.passkey && (
                      <button
                        type="button"
                        style={{ backgroundColor: app.color }}
                        className="mb-2 w-full rounded-[9px] py-2.5 text-[13px] font-semibold text-white"
                      >
                        Continue with Passkey
                      </button>
                    )}
                    {app.methods.email && (
                      <button
                        type="button"
                        className="mb-2 w-full rounded-[9px] border border-white/[0.12] bg-white/[0.03] py-2 text-[12.5px] font-semibold text-white"
                      >
                        Continue with Email
                      </button>
                    )}
                    {app.methods.wallet && (
                      <button
                        type="button"
                        className="mb-2 w-full rounded-[9px] border border-white/[0.12] bg-white/[0.03] py-2 text-[12.5px] font-semibold text-white"
                      >
                        Connect Existing Wallet
                      </button>
                    )}
                  </div>
                </div>

                <pre className="mt-3.5 overflow-x-auto rounded-[10px] border border-white/[0.08] bg-[#11131a] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                  {sdkSnippet}
                </pre>
              </div>
            </div>
          )}

          {view === "policies" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                <h2 className="mb-4 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">Create Wallet Policy</h2>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Policy Name</label>
                  <input
                    value={polName}
                    onChange={(e) => setPolName(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Max per transaction (GNOT)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={polPerTx}
                    onChange={(e) => setPolPerTx(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Total allowance (GNOT)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={polTotal}
                    onChange={(e) => setPolTotal(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextPol = {
                      id: randId("pol"),
                      name: polName.trim() || "Custom Policy",
                      maxPerTx: Number(polPerTx) || 1,
                      allowance: Number(polTotal) || 5,
                      active: true,
                    };
                    patchApp({ policies: [nextPol, ...app.policies] });
                    if (cloudUserId && app.dbId) {
                      createWorkspacePolicy(app.dbId, nextPol).catch(() => {});
                    }
                  }}
                  className="cursor-pointer rounded-lg bg-[#6366f1] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#5558e6]"
                >
                  Add Policy Rule
                </button>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                <h2 className="mb-3 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">Active Guardrails</h2>
                <div className="divide-y divide-white/[0.08]">
                  {app.policies.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <div className="font-semibold text-white">{p.name}</div>
                        <div className="mt-0.5 font-mono text-[11.5px] text-[#94a3b8]">
                          {p.id} · Max {p.maxPerTx} GNOT/tx · Cap {p.allowance} GNOT
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={p.active}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          patchApp({
                            policies: app.policies.map((item) =>
                              item.id === p.id ? { ...item, active: checked } : item
                            ),
                          });
                          if (cloudUserId) {
                            toggleWorkspacePolicy(p.id, checked).catch(() => {});
                          }
                        }}
                        className="h-4 w-4 cursor-pointer accent-[#6366f1]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {view === "agents" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                <h2 className="mb-4 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                  Provision Server / Agent Wallet
                </h2>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Agent Name</label>
                  <input
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Spend Allowance (GNOT)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={agentCap}
                    onChange={(e) => setAgentCap(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = randId("agt");
                    const cleanName = agentName.trim() || "agent-1";
                    setAgentMsg(`Provisioned "${cleanName}" (${keyId}) · Cap ${agentCap} GNOT`);
                    if (cloudUserId && app.dbId) {
                      createWorkspaceAgentKey(
                        app.dbId,
                        keyId,
                        cleanName,
                        app.policies[0]?.id,
                        Number(agentCap) || 5
                      ).catch(() => {});
                    }
                  }}
                  className="cursor-pointer rounded-lg bg-[#6366f1] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#5558e6]"
                >
                  Generate Scoped Agent Key
                </button>
                {agentMsg && <div className="mt-3 font-mono text-[12px] text-[#818cf8]">{agentMsg}</div>}
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                  Server SDK Snippet
                </h2>
                <pre className="overflow-x-auto rounded-[10px] border border-white/[0.06] bg-[#0c0e14] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                  {agentSnippet}
                </pre>
              </div>
            </div>
          )}

          {view === "billing" && (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {(
                [
                  {
                    key: "developer",
                    name: "Developer",
                    price: "$0",
                    items: ["Up to 499 MAUs", "50,000 signatures / month", "Embedded Passkey Wallets", "Self-hosted SDK"],
                  },
                  {
                    key: "core",
                    name: "Core",
                    price: "$299",
                    items: ["Up to 2,499 MAUs", "Custom login modal branding", "Policy Engine & Agent Wallets", "Webhooks & analytics"],
                  },
                  {
                    key: "scale",
                    name: "Scale",
                    price: "$499",
                    items: ["Up to 9,999 MAUs", "Higher signature limits", "Team roles & permissions", "Priority support"],
                  },
                ] as const
              ).map((tier) => {
                const isCur = app.plan === tier.key;
                return (
                  <div
                    key={tier.key}
                    className={`flex flex-col justify-between gap-4 rounded-xl border bg-[#11131a] p-5 ${
                      isCur ? "border-[#6366f1]" : "border-white/[0.08]"
                    }`}
                  >
                    <div>
                      <strong className="font-[Plus_Jakarta_Sans] text-[15px] text-white">{tier.name}</strong>
                      <div className="mt-1 font-[Plus_Jakarta_Sans] text-[28px] font-extrabold tracking-[-0.03em] text-white">
                        {tier.price}
                        <span className="text-[14px] font-medium text-[#94a3b8]">/mo</span>
                      </div>
                      <ul className="mt-3 grid gap-1.5 text-[13px] text-[#cbd5e1]">
                        {tier.items.map((it) => (
                          <li key={it}>{it}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => patchApp({ plan: tier.key })}
                      className={`w-full cursor-pointer rounded-lg py-2 text-[13px] font-semibold ${
                        isCur
                          ? "border border-white/[0.14] bg-white/[0.03] text-white"
                          : "bg-[#6366f1] text-white hover:bg-[#5558e6]"
                      }`}
                    >
                      {isCur ? "Current Plan" : `Switch to ${tier.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
