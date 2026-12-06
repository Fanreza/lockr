import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import {
  LayoutDashboard,
  Palette,
  ShieldCheck,
  Bot,
  CreditCard,
  Plus,
  Copy,
  Check,
  ArrowUpRight,
  ArrowLeft,
  Fingerprint,
  Mail,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  ConsoleApp,
  ConsoleStore,
  getActiveApp,
  randId,
} from "@/lib/store";
import {
  cloudClient,
  createCloudAgentKey,
  createCloudApp,
  createCloudPolicy,
  fetchCloudStore,
  generateSecureSecret,
  isCloudConfigured,
  rotateCloudAppSecret,
  toggleCloudPolicy,
  updateCloudApp,
} from "@/lib/supabase";

type ViewKey = "overview" | "branding" | "policies" | "agents" | "billing";

const SWATCHES = ["#0c0d10", "#0f766e", "#2563eb", "#7c3aed", "#c2410c"];

const NAV_ITEMS: Array<{ key: ViewKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "branding", label: "Login & Branding", icon: Palette },
  { key: "policies", label: "Policy Engine", icon: ShieldCheck },
  { key: "agents", label: "Agent Wallets", icon: Bot },
  { key: "billing", label: "Plans & Billing", icon: CreditCard },
];

interface ConsoleSession {
  method: "passkey" | "email" | "sandbox";
  identifier: string;
}

const AUTH_KEY = "signet_console_auth_v1";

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

  const app = getActiveApp(store);

  const hydrateCloudWorkspace = async (userId: string, email: string) => {
    setCloudUserId(userId);
    saveSession({ method: "email", identifier: email || "Developer" });
    setLoadingWorkspace(true);
    let remote = await fetchCloudStore(userId);
    if (!remote) {
      const sec = generateSecureSecret();
      const firstApp: ConsoleApp = {
        id: randId("sig_live"),
        secret: sec.prefix,
        name: "My App",
        color: "#0c0d10",
        plan: "developer",
        methods: { passkey: true, email: true, wallet: true },
        autoWallet: true,
        policies: [],
      };
      const created = await createCloudApp(userId, firstApp, sec.raw);
      if (created) {
        firstApp.dbId = created.dbId;
        setRevealedSecret(sec.raw);
        remote = { activeAppId: firstApp.id, apps: [firstApp] };
      }
    }
    if (remote) updateStore(remote);
    setLoadingWorkspace(false);
  };

  useEffect(() => {
    if (!cloudClient) return;
    let active = true;
    (async () => {
      const { data } = await cloudClient.auth.getSession();
      const user = data.session?.user;
      if (!active || !user) return;
      await hydrateCloudWorkspace(user.id, user.email || "Developer");
    })();
    return () => {
      active = false;
    };
  }, []);

  const saveSession = (next: ConsoleSession | null) => {
    setSession(next);
    if (!next && cloudClient) {
      cloudClient.auth.signOut().catch(() => {});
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
          rp: { name: "Signet Console", id: location.hostname },
          user: { id: userId, name: "developer@signet.app", displayName: "Signet Developer" },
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
    if (isCloudConfigured && cloudClient) {
      if (passwordInput.length < 6) {
        setAuthErr("Password must be at least 6 characters.");
        return;
      }
      setAuthBusy(true);
      try {
        if (authMode === "signup") {
          const { data, error } = await cloudClient.auth.signUp({
            email: cleaned,
            password: passwordInput,
          });
          if (error) {
            setAuthErr(error.message);
            return;
          }
          if (data.session?.user) {
            await hydrateCloudWorkspace(data.session.user.id, data.session.user.email || cleaned);
          } else {
            setAuthInfo(`Verification email sent to ${cleaned}. Confirm your inbox, then sign in.`);
          }
        } else {
          const { data, error } = await cloudClient.auth.signInWithPassword({
            email: cleaned,
            password: passwordInput,
          });
          if (error) {
            setAuthErr(error.message);
            return;
          }
          if (data.user) {
            await hydrateCloudWorkspace(data.user.id, data.user.email || cleaned);
          }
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f5] px-5 py-12 text-[#0c0d10]">
        <div className="w-full max-w-[400px] rounded-2xl border border-[#e6e6e1] bg-white p-8 shadow-[0_24px_64px_rgba(12,13,16,0.08)]">
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandMark size={36} />
            <h1 className="mt-4 font-[Space_Grotesk] text-[22px] font-bold tracking-[-0.02em]">
              Sign in to Signet Console
            </h1>
            <p className="mt-1 text-[13.5px] text-[#4b5260]">
              Manage your apps, login branding, and wallet policies.
            </p>
          </div>

          <button
            type="button"
            onClick={loginWithPasskey}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#0c0d10] py-3 text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            <Fingerprint className="h-4 w-4 text-[#5eead4]" />
            Continue with Passkey
          </button>

          <div className="my-5 flex items-center gap-3 text-[12px] text-[#7d8594]">
            <div className="h-px flex-1 bg-[#e6e6e1]" />
            <span>or</span>
            <div className="h-px flex-1 bg-[#e6e6e1]" />
          </div>

          <form onSubmit={loginWithEmail} className="grid gap-2.5">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="you@company.com"
              className="w-full rounded-[10px] border border-[#d2d2ca] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
            />
            {isCloudConfigured && (
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password (min. 6 characters)"
                className="w-full rounded-[10px] border border-[#d2d2ca] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
              />
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#d2d2ca] bg-white py-2.5 text-[13.5px] font-semibold text-[#0c0d10] hover:border-[#0c0d10] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              {authBusy
                ? "Please wait..."
                : authMode === "signup"
                ? "Create Developer Account"
                : "Sign in with Email"}
            </button>
            {isCloudConfigured && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode((m) => (m === "signin" ? "signup" : "signin"));
                  setAuthErr("");
                  setAuthInfo("");
                }}
                className="mt-0.5 cursor-pointer text-center text-[12.5px] font-medium text-[#4b5260] hover:text-[#0c0d10]"
              >
                {authMode === "signin"
                  ? "New to Signet? Create an account"
                  : "Already have an account? Sign in"}
              </button>
            )}
          </form>

          {authErr && (
            <div className="mt-3 rounded-lg bg-[#fdf2f2] px-3 py-2 text-[12.5px] font-medium text-[#c23934]">
              {authErr}
            </div>
          )}
          {authInfo && (
            <div className="mt-3 rounded-lg bg-[#f0fdfa] px-3 py-2 text-[12.5px] font-medium text-[#0f766e]">
              {authInfo}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[#e6e6e1] pt-4 text-[12.5px] text-[#7d8594]">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="cursor-pointer hover:text-[#0c0d10]"
            >
              ← Back to Website
            </button>
            <button
              type="button"
              onClick={() => saveSession({ method: "sandbox", identifier: "Sandbox Developer" })}
              className="cursor-pointer font-semibold text-[#0f766e] hover:underline"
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
      updateCloudApp(cloudUserId, updated).catch(() => {});
    }
  };

  const handleCreateApp = async () => {
    const trimmed = newAppName.trim();
    if (!trimmed) return;
    const sec = generateSecureSecret();
    const nextApp: ConsoleApp = {
      id: randId("sig_live"),
      secret: sec.prefix,
      name: trimmed,
      color: "#0f766e",
      plan: "developer",
      methods: { passkey: true, email: true, wallet: false },
      autoWallet: true,
      policies: [{ id: randId("pol"), name: "Default Spend Cap", maxPerTx: 1.0, allowance: 5.0, active: true }],
    };
    if (cloudUserId) {
      const created = await createCloudApp(cloudUserId, nextApp, sec.raw);
      if (created) nextApp.dbId = created.dbId;
    }
    setRevealedSecret(sec.raw);
    updateStore({ activeAppId: nextApp.id, apps: [...store.apps, nextApp] });
    setNewAppName("");
    setCreatingApp(false);
  };

  const handleRotateSecret = async () => {
    const rotated =
      cloudUserId && app.dbId
        ? await rotateCloudAppSecret(cloudUserId, app.dbId)
        : generateSecureSecret();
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

  const sdkSnippet = `import { SignetApp } from "@signet/sdk";

export const signet = new SignetApp({
  appId: "${app.id}",
  loginMethods: [${enabledMethods || "'passkey'"}],
  embeddedWallets: {
    createOnLogin: "${app.autoWallet ? "all-users" : "off"}"
  }
});`;

  const agentSnippet = `import { SignetServerClient } from "@signet/sdk";

const signet = new SignetServerClient({
  appId: "${app.id}",
  appSecret: process.env.SIGNET_APP_SECRET!,
});

const session = await signet.prepareAgentSession({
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
    <div className="grid min-h-screen grid-cols-1 bg-[#f7f7f5] text-[#0c0d10] md:grid-cols-[248px_1fr]">
      {/* Sidebar */}
      <aside className="flex flex-col justify-between gap-5 border-b border-[#e6e6e1] bg-white px-4 py-4.5 md:border-r md:border-b-0">
        <div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 px-1.5 py-1 font-[Space_Grotesk] text-[17px] font-bold tracking-[-0.02em]"
          >
            <BrandMark size={22} />
            Signet Console
          </button>

          <div className="mt-3.5 flex gap-1.5">
            <select
              value={app.id}
              onChange={(e) => updateStore({ ...store, activeAppId: e.target.value })}
              className="flex-1 rounded-lg border border-[#d2d2ca] bg-[#f7f7f5] px-2.5 py-2 text-[13px] font-semibold outline-none focus:border-[#0c0d10]"
            >
              {store.apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreatingApp((v) => !v)}
              title="Create new app"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-[#d2d2ca] bg-white hover:border-[#0c0d10]"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {creatingApp && (
            <div className="mt-2 flex gap-1.5">
              <input
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
                placeholder="New app name"
                className="w-full rounded-lg border border-[#d2d2ca] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#0c0d10]"
              />
              <button
                type="button"
                onClick={handleCreateApp}
                className="cursor-pointer rounded-lg bg-[#0c0d10] px-2.5 py-1.5 text-[12px] font-semibold text-white"
              >
                Add
              </button>
            </div>
          )}

          <nav className="mt-4.5 grid gap-0.5">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors ${
                    active
                      ? "bg-[#0c0d10] font-semibold text-white"
                      : "font-medium text-[#4b5260] hover:bg-[#f7f7f5] hover:text-[#0c0d10]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="grid gap-1.5 border-t border-[#e6e6e1] pt-3.5 text-[12.5px]">
          <div className="mb-1 flex items-center justify-between rounded-lg bg-[#f7f7f5] px-2.5 py-2">
            <span className="truncate font-medium text-[#0c0d10]">{session.identifier}</span>
            <button
              type="button"
              onClick={() => saveSession(null)}
              title="Sign out"
              className="cursor-pointer text-[#7d8594] hover:text-[#0c0d10]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate("/demo")}
            className="inline-flex cursor-pointer items-center gap-1.5 px-1.5 py-1 text-left font-medium text-[#4b5260] hover:text-[#0c0d10]"
          >
            Open Live Demo App
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-1.5 px-1.5 py-1 text-left font-medium text-[#4b5260] hover:text-[#0c0d10]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Website
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[#e6e6e1] bg-white px-7 py-3.5">
          <h1 className="font-[Space_Grotesk] text-[18px] font-bold tracking-[-0.02em]">
            {NAV_ITEMS.find((n) => n.key === view)?.label}
          </h1>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-lg border border-[#d2d2ca] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0c0d10] hover:border-[#0c0d10]"
            >
              Preview in Demo App
            </button>
            <span className="rounded-lg bg-[#0c0d10] px-3.5 py-2 text-[13px] font-semibold text-white">
              Saved
            </span>
          </div>
        </header>

        <main className="w-full max-w-[1040px] p-7">
          {/* OVERVIEW */}
          {view === "overview" && (
            <Skeleton loading={loadingWorkspace} id="console-overview">
              <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <div className="text-[12.5px] font-medium text-[#7d8594]">Monthly Active Users</div>
                  <div className="mt-1.5 font-[Space_Grotesk] text-[26px] font-bold tracking-[-0.03em] tabular-nums">142</div>
                  <div className="mt-0.5 text-[12px] text-[#7d8594]">{mauCapLabel}</div>
                </div>
                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <div className="text-[12.5px] font-medium text-[#7d8594]">Embedded Wallets</div>
                  <div className="mt-1.5 font-[Space_Grotesk] text-[26px] font-bold tracking-[-0.03em] tabular-nums">138</div>
                  <div className="mt-0.5 text-[12px] text-[#7d8594]">97% created via Passkey</div>
                </div>
                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <div className="text-[12.5px] font-medium text-[#7d8594]">Monthly Signatures</div>
                  <div className="mt-1.5 font-[Space_Grotesk] text-[26px] font-bold tracking-[-0.03em] tabular-nums">4,820</div>
                  <div className="mt-0.5 text-[12px] text-[#7d8594]">of 50,000 included</div>
                </div>
                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <div className="text-[12.5px] font-medium text-[#7d8594]">Active Policies</div>
                  <div className="mt-1.5 font-[Space_Grotesk] text-[26px] font-bold tracking-[-0.03em] tabular-nums">
                    {app.policies.filter((p) => p.active).length}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#7d8594]">Enforced on sessions</div>
                </div>
              </div>

              <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <h2 className="mb-3.5 font-[Space_Grotesk] text-[15.5px] font-semibold">API Credentials</h2>
                  <div className="mb-1.5 text-[12px] text-[#7d8594]">App ID (Client SDK)</div>
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#e6e6e1] bg-[#f7f7f5] px-3 py-2.5 font-mono text-[12px]">
                    <span className="truncate">{app.id}</span>
                    <button
                      type="button"
                      onClick={() => copyText("appid", app.id)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#d2d2ca] bg-white px-2.5 py-1 font-sans text-[11.5px] font-semibold"
                    >
                      {copiedId === "appid" ? <Check className="h-3 w-3 text-[#0f766e]" /> : <Copy className="h-3 w-3" />}
                      {copiedId === "appid" ? "Copied" : "Copy"}
                    </button>
                  </div>

                  <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#7d8594]">
                    <span>App Secret (Server &amp; Agent SDK)</span>
                    <button
                      type="button"
                      onClick={handleRotateSecret}
                      className="inline-flex cursor-pointer items-center gap-1 font-sans text-[11.5px] font-semibold text-[#0c0d10] hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Rotate secret
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e6e6e1] bg-[#f7f7f5] px-3 py-2.5 font-mono text-[12px]">
                    <span className="truncate">{revealedSecret || app.secret}</span>
                    <button
                      type="button"
                      onClick={() => copyText("secret", revealedSecret || app.secret)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#d2d2ca] bg-white px-2.5 py-1 font-sans text-[11.5px] font-semibold"
                    >
                      {copiedId === "secret" ? <Check className="h-3 w-3 text-[#0f766e]" /> : <Copy className="h-3 w-3" />}
                      {copiedId === "secret" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  {revealedSecret && (
                    <div className="mt-2 rounded-lg bg-[#f0fdfa] px-3 py-2 text-[12px] font-medium text-[#0f766e]">
                      Save this secret now. For security, only its prefix is stored after you leave this page.
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                  <h2 className="mb-3.5 font-[Space_Grotesk] text-[15.5px] font-semibold">Quick Install</h2>
                  <pre className="overflow-x-auto rounded-[10px] bg-[#0e1015] p-4 font-mono text-[12px] leading-[1.6] text-[#e6ebf2]">
                    {sdkSnippet}
                  </pre>
                </div>
              </div>
            </Skeleton>
          )}

          {/* LOGIN & BRANDING */}
          {view === "branding" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                <h2 className="mb-4 font-[Space_Grotesk] text-[15.5px] font-semibold">Login Modal Configuration</h2>

                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">App Name</label>
                  <input
                    value={app.name}
                    onChange={(e) => patchApp({ name: e.target.value })}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
                  />
                </div>

                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Brand Color</label>
                  <div className="flex gap-2">
                    {SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => patchApp({ color: c })}
                        style={{ backgroundColor: c }}
                        className={`h-7 w-7 cursor-pointer rounded-[7px] border-2 transition-transform ${
                          app.color === c ? "scale-105 border-[#0c0d10]" : "border-transparent"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-[#e6e6e1] text-[13.5px]">
                  {(
                    [
                      ["passkey", "Passkey (TouchID / FaceID)"],
                      ["email", "Email magic login"],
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
                        className="h-4 w-4 accent-[#0c0d10]"
                      />
                    </label>
                  ))}
                  <label className="flex cursor-pointer items-center justify-between py-2.5">
                    <span>Auto-create embedded wallet on login</span>
                    <input
                      type="checkbox"
                      checked={app.autoWallet}
                      onChange={(e) => patchApp({ autoWallet: e.target.checked })}
                      className="h-4 w-4 accent-[#0c0d10]"
                    />
                  </label>
                </div>
              </div>

              <div>
                <div className="flex justify-center rounded-xl border border-[#e6e6e1] bg-[#f7f7f5] p-6">
                  <div className="w-full max-w-[340px] rounded-2xl border border-[#e6e6e1] bg-white p-6 text-center shadow-[0_18px_42px_rgba(12,13,16,0.08)]">
                    <div
                      style={{ backgroundColor: app.color }}
                      className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl font-[Space_Grotesk] text-[18px] font-bold text-white"
                    >
                      {(app.name[0] || "A").toUpperCase()}
                    </div>
                    <h3 className="font-[Space_Grotesk] text-[18px] font-semibold">
                      Sign in to {app.name || "App"}
                    </h3>
                    <p className="mt-1 mb-4 text-[12.5px] text-[#7d8594]">
                      {app.autoWallet
                        ? "Instant non-custodial wallet included"
                        : "Sign in to connect your account"}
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
                        className="mb-2 w-full rounded-[9px] border border-[#d2d2ca] bg-white py-2 text-[12.5px] font-semibold text-[#0c0d10]"
                      >
                        Continue with Email
                      </button>
                    )}
                    {app.methods.wallet && (
                      <button
                        type="button"
                        className="mb-2 w-full rounded-[9px] border border-[#d2d2ca] bg-white py-2 text-[12.5px] font-semibold text-[#0c0d10]"
                      >
                        Connect Existing Wallet
                      </button>
                    )}
                    <div className="mt-2 text-[11px] text-[#7d8594]">Protected by Signet</div>
                  </div>
                </div>

                <pre className="mt-3.5 overflow-x-auto rounded-[10px] bg-[#0e1015] p-4 font-mono text-[12px] leading-[1.6] text-[#e6ebf2]">
                  {sdkSnippet}
                </pre>
              </div>
            </div>
          )}

          {/* POLICY ENGINE */}
          {view === "policies" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                <h2 className="mb-4 font-[Space_Grotesk] text-[15.5px] font-semibold">Create Wallet Policy</h2>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Policy Name</label>
                  <input
                    value={polName}
                    onChange={(e) => setPolName(e.target.value)}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
                  />
                </div>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">
                    Max per transaction (GNOT)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={polPerTx}
                    onChange={(e) => setPolPerTx(e.target.value)}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">
                    Total session allowance (GNOT)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={polTotal}
                    onChange={(e) => setPolTotal(e.target.value)}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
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
                      createCloudPolicy(cloudUserId, app.dbId, nextPol).catch(() => {});
                    }
                  }}
                  className="cursor-pointer rounded-lg bg-[#0c0d10] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
                >
                  Add Policy Rule
                </button>
              </div>

              <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                <h2 className="mb-3 font-[Space_Grotesk] text-[15.5px] font-semibold">Active Guardrails</h2>
                <div className="divide-y divide-[#e6e6e1]">
                  {app.policies.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <div className="font-semibold">{p.name}</div>
                        <div className="mt-0.5 font-mono text-[11.5px] text-[#7d8594]">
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
                            toggleCloudPolicy(cloudUserId, p.id, checked).catch(() => {});
                          }
                        }}
                        className="h-4 w-4 cursor-pointer accent-[#0c0d10]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* AGENT WALLETS */}
          {view === "agents" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                <h2 className="mb-4 font-[Space_Grotesk] text-[15.5px] font-semibold">
                  Provision Server / Agent Wallet
                </h2>
                <div className="mb-3.5">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Agent Name</label>
                  <input
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">
                    Spend Allowance (GNOT)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={agentCap}
                    onChange={(e) => setAgentCap(e.target.value)}
                    className="w-full rounded-lg border border-[#d2d2ca] px-3 py-2 text-[13.5px] outline-none focus:border-[#0c0d10]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = randId("agt");
                    const cleanName = agentName.trim() || "agent-1";
                    setAgentMsg(`Provisioned "${cleanName}" (${keyId}) · Cap ${agentCap} GNOT`);
                    if (cloudUserId && app.dbId) {
                      createCloudAgentKey(
                        cloudUserId,
                        app.dbId,
                        keyId,
                        cleanName,
                        app.policies[0]?.id,
                        Number(agentCap) || 5
                      ).catch(() => {});
                    }
                  }}
                  className="cursor-pointer rounded-lg bg-[#0c0d10] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
                >
                  Generate Scoped Agent Key
                </button>
                {agentMsg && (
                  <div className="mt-3 font-mono text-[12px] text-[#0f766e]">{agentMsg}</div>
                )}
              </div>

              <div className="rounded-xl border border-[#e6e6e1] bg-white p-5">
                <h2 className="mb-3.5 font-[Space_Grotesk] text-[15.5px] font-semibold">
                  Backend &amp; Agent SDK Snippet
                </h2>
                <pre className="overflow-x-auto rounded-[10px] bg-[#0e1015] p-4 font-mono text-[12px] leading-[1.6] text-[#e6ebf2]">
                  {agentSnippet}
                </pre>
              </div>
            </div>
          )}

          {/* BILLING */}
          {view === "billing" && (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {(
                [
                  {
                    key: "developer",
                    name: "Developer",
                    price: "$0",
                    items: ["Up to 499 MAUs", "50,000 signatures / month", "Embedded Passkey Wallets", "Self-hosted open-source SDK"],
                  },
                  {
                    key: "core",
                    name: "Core",
                    price: "$299",
                    items: ["Up to 2,499 MAUs", "Custom login modal branding", "Policy Engine & Agent Wallets", "Webhooks & team access"],
                  },
                  {
                    key: "scale",
                    name: "Scale",
                    price: "$499",
                    items: ["Up to 9,999 MAUs", "Gas sponsorship & paymaster", "Multi-guardian recovery SLA", "Dedicated Slack support"],
                  },
                ] as const
              ).map((tier) => {
                const isCur = app.plan === tier.key;
                return (
                  <div
                    key={tier.key}
                    className={`flex flex-col justify-between gap-4 rounded-xl border bg-white p-5 ${
                      isCur ? "border-[#0c0d10]" : "border-[#e6e6e1]"
                    }`}
                  >
                    <div>
                      <strong className="font-[Space_Grotesk] text-[15px]">{tier.name}</strong>
                      <div className="mt-1 font-[Space_Grotesk] text-[28px] font-bold tracking-[-0.03em]">
                        {tier.price}
                        <span className="text-[14px] font-medium text-[#7d8594]">/mo</span>
                      </div>
                      <ul className="mt-3 grid gap-1.5 text-[13px] text-[#4b5260]">
                        {tier.items.map((it) => (
                          <li key={it} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f766e]" />
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => patchApp({ plan: tier.key })}
                      className={`w-full cursor-pointer rounded-lg py-2 text-[13px] font-semibold ${
                        isCur
                          ? "border border-[#d2d2ca] bg-white text-[#0c0d10]"
                          : "bg-[#0c0d10] text-white hover:opacity-90"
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
