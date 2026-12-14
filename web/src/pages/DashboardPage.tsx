import { useEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";
import { AnimatePresence, motion } from "framer-motion";
import { toast as sonnerToast } from "sonner";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Fingerprint,
  Fuel,
  Globe,
  Loader2,
  Palette,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Webhook,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { formatReadableError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  ConsoleApp,
  ConsoleStore,
  GNOWEB_VAULT_URL,
  LiveAccount,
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

type ViewKey = "overview" | "users" | "branding" | "policies" | "agents" | "network" | "audit" | "billing";

const SWATCHES = ["#6366f1", "#0f766e", "#2563eb", "#9333ea", "#e11d48"];

const WEBHOOK_EVENTS = [
  "wallet.created",
  "tx.executed",
  "session.authorized",
  "session.revoked",
  "guardian.updated",
  "wallet.exported",
] as const;

const NAV_ITEMS: Array<{ key: ViewKey; label: string; icon: typeof Activity }> = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "users", label: "Users & Wallets", icon: Users },
  { key: "branding", label: "Login & Branding", icon: Palette },
  { key: "policies", label: "Policy Engine", icon: ShieldCheck },
  { key: "agents", label: "Agent Wallets", icon: Bot },
  { key: "network", label: "Domains & Webhooks", icon: Globe },
  { key: "audit", label: "Audit Logs", icon: ScrollText },
  { key: "billing", label: "Plans & Billing", icon: CreditCard },
];

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface ConsoleSession {
  method: "passkey" | "email";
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
  activeSection = "overview",
}: {
  store: ConsoleStore;
  updateStore: (next: ConsoleStore) => void;
  navigate: (path: string) => void;
  activeSection?: ViewKey;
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
  const view: ViewKey = activeSection;
  const setView = (next: ViewKey) => {
    navigate(next === "overview" ? "/dashboard" : `/dashboard/${next}`);
  };
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [polName, setPolName] = useState("");
  const [polPerTx, setPolPerTx] = useState("");
  const [polTotal, setPolTotal] = useState("");
  const [polDefaultAction, setPolDefaultAction] = useState<"deny" | "allow">("deny");
  const [polAllowedRecips, setPolAllowedRecips] = useState("");
  const [polBlockedRecips, setPolBlockedRecips] = useState("");
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simRecipient, setSimRecipient] = useState("");
  const [simAmount, setSimAmount] = useState("");
  const [simResult, setSimResult] = useState<{ allowed: boolean; reason: string } | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userAlgFilter, setUserAlgFilter] = useState<"all" | "p256" | "ed25519">("all");
  const [originModalOpen, setOriginModalOpen] = useState(false);
  const [originInput, setOriginInput] = useState("");
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState("");
  const [webhookEvents, setWebhookEvents] = useState<string[]>(["wallet.created", "tx.executed"]);
  const [gasCapModalOpen, setGasCapModalOpen] = useState(false);
  const [gasCapInput, setGasCapInput] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentCap, setAgentCap] = useState("");
  const [agentMsg, setAgentMsg] = useState("");
  const [agentKeys, setAgentKeys] = useState<Array<{ id: string; name: string; cap: number }>>([]);
  const [creatingApp, setCreatingApp] = useState(false);
  const [newAppName, setNewAppName] = useState("");
  const [newAppColor, setNewAppColor] = useState("#6366f1");
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [rotateModalOpen, setRotateModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"json" | "csv">("json");
  const [inspectUser, setInspectUser] = useState<LiveAccount | null>(null);
  const [appAccounts, setAppAccounts] = useState<LiveAccount[]>([]);
  const [liveStats, setLiveStats] = useState<LiveStats>({ accounts: 0, transactions: 0, totalVolumeUgnot: 0 });
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsErr, setStatsErr] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [modalErr, setModalErr] = useState<string | null>(null);
  const activeToastId = useRef<string | number | undefined>(undefined);

  const showToast = (kind: "loading" | "success" | "error", text: string) => {
    if (kind === "loading") {
      activeToastId.current = sonnerToast.loading(text, { id: activeToastId.current });
      return;
    }
    if (kind === "error") {
      sonnerToast.error(text, { id: activeToastId.current });
      activeToastId.current = undefined;
      return;
    }
    sonnerToast.success(text, { id: activeToastId.current });
    activeToastId.current = undefined;
  };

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
        allowedOrigins: [],
        webhooks: [],
        gasPolicy: { enabled: true, mode: "app_pays", dailyCapGnot: 10 },
        auditLogs: [
          {
            id: randId("aud"),
            time: new Date().toISOString(),
            action: "app.created",
            detail: 'Created app "My App"',
            actor: email || "Developer",
          },
        ],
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
      const auth = await getAuthSession();
      if (!active) return;
      setCloudConfigured(auth.configured);
      if (auth.user) {
        await hydrateCloudWorkspace(auth.user.id, auth.user.email);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate strictly per-app live on-chain stats from the accounts created under this app
  const appAccountKey = (app?.accountIds || []).join(",");
  useEffect(() => {
    let active = true;
    const ids = app?.accountIds || [];
    if (!ids.length) {
      setAppAccounts([]);
      setLiveStats({ accounts: 0, transactions: 0, totalVolumeUgnot: 0 });
      setStatsErr(null);
      setStatsLoading(false);
      return;
    }
    setStatsLoading(true);
    setStatsErr(null);
    Promise.all(ids.map((id) => qeval<LiveAccount>(`GetAccountJSON("${id}")`).catch(() => null)))
      .then((results) => {
        if (!active) return;
        const valid = results.filter((a): a is LiveAccount => Boolean(a));
        setAppAccounts(valid);
        const transactions = valid.reduce((sum, a) => sum + (a.nonce ?? a.audit?.length ?? 0), 0);
        const totalVolumeUgnot = valid.reduce((sum, a) => sum + (a.balanceUgnot ?? 0), 0);
        setLiveStats({
          accounts: valid.length,
          transactions,
          totalVolumeUgnot,
        });
      })
      .catch((e) => {
        if (active) setStatsErr(formatReadableError(e, "Unable to load on-chain stats for this app."));
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [app?.id, appAccountKey]);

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
    setAuthInfo("");
    setAuthBusy(true);
    try {
      if (!window.PublicKeyCredential) {
        throw new Error("Passkey not supported in this browser. Sign in with email instead.");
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
      showToast("success", "Signed in with Hardware Passkey.");
    } catch (e) {
      setAuthErr(formatReadableError(e, "Passkey sign-in failed."));
    } finally {
      setAuthBusy(false);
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
            setAuthErr(formatReadableError(r.data.error || `HTTP ${r.status}`, "Sign-up failed."));
            return;
          }
          if (r.data.user) {
            await hydrateCloudWorkspace(r.data.user.id, r.data.user.email);
            showToast("success", `Signed in as ${r.data.user.email}.`);
          } else if (r.data.message) {
            setAuthInfo(r.data.message);
          }
        } else {
          const r = await signInEmail(cleaned, passwordInput);
          if (!r.ok || r.data.error || !r.data.user) {
            setAuthErr(formatReadableError(r.data.error || `HTTP ${r.status}`, "Invalid email or password."));
            return;
          }
          await hydrateCloudWorkspace(r.data.user.id, r.data.user.email);
          showToast("success", `Signed in as ${r.data.user.email}.`);
        }
      } catch (err) {
        setAuthErr(formatReadableError(err, "Authentication request failed."));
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
        <Card className="w-full max-w-[410px] border-white/[0.11] bg-[#11131a]/95 p-8 shadow-[0_28px_72px_rgba(0,0,0,0.58)]">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-[#6366f1]/35 bg-[#6366f1]/10">
              <BrandMark size={32} />
            </div>
            <h1 className="mt-4 font-[Plus_Jakarta_Sans] text-[22px] font-bold tracking-[-0.02em] text-white">
              Sign in to Lockr Console
            </h1>
            <p className="mt-1 text-[13.5px] text-[#94a3b8]">
              Manage your apps, login branding, and wallet policies.
            </p>
          </div>

          <Button onClick={loginWithPasskey} disabled={authBusy} size="lg" className="w-full">
            {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
            {authBusy ? "Waiting for Passkey..." : "Continue with Passkey"}
          </Button>

          <div className="my-5 flex items-center gap-3 text-[12px] text-[#64748b]">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span>or</span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <form onSubmit={loginWithEmail} className="grid gap-3">
            <Input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="you@company.com"
            />
            {cloudConfigured && (
              <Input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password (min. 6 characters)"
              />
            )}
            <Button type="submit" variant="outline" disabled={authBusy} className="w-full">
              {authBusy
                ? "Please wait..."
                : authMode === "signup"
                ? "Create Developer Account"
                : "Sign in with Email"}
            </Button>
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
              onClick={() => navigate("/demo")}
              className="cursor-pointer font-semibold text-[#818cf8] hover:text-white"
            >
              Open Live Wallet →
            </button>
          </div>
        </Card>
      </div>
    );
  }

  const patchApp = (
    patch: Partial<ConsoleApp>,
    successLabel?: string,
    auditEntry?: { action: string; detail: string }
  ) => {
    if (!app) return;
    const nextLogs = auditEntry
      ? [
          {
            id: randId("aud"),
            time: new Date().toISOString(),
            action: auditEntry.action,
            detail: auditEntry.detail,
            actor: session?.identifier || "Developer",
          },
          ...(app.auditLogs || []),
        ].slice(0, 100)
      : app.auditLogs;
    const updated = { ...app, ...patch, ...(nextLogs ? { auditLogs: nextLogs } : {}) };
    const apps = store.apps.map((a) => (a.id === app.id ? updated : a));
    updateStore({ ...store, apps });
    if (cloudUserId && updated.dbId) {
      showToast("loading", "Saving workspace changes...");
      updateWorkspaceApp(updated)
        .then(() => showToast("success", successLabel || "Changes saved."))
        .catch((err) => showToast("error", formatReadableError(err, "Failed to sync changes to database.")));
    } else if (successLabel) {
      showToast("success", successLabel);
    }
  };

  const handleCreateApp = async () => {
    const trimmed = newAppName.trim();
    if (trimmed.length < 2) {
      setModalErr("App name must be at least 2 characters.");
      return;
    }
    setModalErr(null);
    setBusyAction("create_app");
    showToast("loading", `Creating app "${trimmed}"...`);
    try {
      const localSec = generateLocalSecret();
      const nextApp: ConsoleApp = {
        id: randId("lk_live"),
        secret: localSec.prefix,
        name: trimmed,
        color: newAppColor,
        plan: "developer",
        methods: { passkey: true, email: true, wallet: false },
        autoWallet: true,
        policies: [],
        allowedOrigins: [],
        webhooks: [],
        gasPolicy: { enabled: true, mode: "app_pays", dailyCapGnot: 10 },
        auditLogs: [
          {
            id: randId("aud"),
            time: new Date().toISOString(),
            action: "app.created",
            detail: `Created app "${trimmed}"`,
            actor: session?.identifier || "Developer",
          },
        ],
      };
      if (cloudUserId) {
        const created = await createWorkspaceApp(nextApp);
        if (!created?.dbId) throw new Error("Failed to create app in database.");
        nextApp.dbId = created.dbId;
        if (created.secretPrefix) nextApp.secret = created.secretPrefix;
        if (created.secretRaw) setRevealedSecret(created.secretRaw);
      } else {
        setRevealedSecret(localSec.raw);
      }
      updateStore({ activeAppId: nextApp.id, apps: [...store.apps, nextApp] });
      setNewAppName("");
      setCreatingApp(false);
      showToast("success", `App "${trimmed}" created (${nextApp.id}).`);
    } catch (err) {
      const readable = formatReadableError(err, "Could not create app.");
      setModalErr(readable);
      showToast("error", readable);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRotateSecret = async () => {
    if (!app) return;
    setModalErr(null);
    setBusyAction("rotate_secret");
    showToast("loading", `Rotating secret for "${app.name}"...`);
    try {
      const rotated =
        cloudUserId && app.dbId ? await rotateWorkspaceSecret(app.dbId) : generateLocalSecret();
      if (!rotated) throw new Error("Secret rotation failed.");
      setRevealedSecret(rotated.raw);
      patchApp({ secret: rotated.prefix }, undefined, {
        action: "secret.rotated",
        detail: `Rotated server API secret (${rotated.prefix})`,
      });
      setRotateModalOpen(false);
      showToast("success", `App secret rotated for "${app.name}". Copy and store it now.`);
    } catch (err) {
      const readable = formatReadableError(err, "Could not rotate app secret.");
      setModalErr(readable);
      showToast("error", readable);
    } finally {
      setBusyAction(null);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast("success", key === "appid" ? "App ID copied to clipboard." : "App Secret copied to clipboard.");
      setTimeout(() => setCopiedId(null), 1100);
    } catch {
      showToast("error", "Clipboard access blocked by browser. Select and copy manually.");
    }
  };

  const enabledMethods = app
    ? Object.entries(app.methods)
        .filter(([, v]) => v)
        .map(([k]) => `'${k}'`)
        .join(", ")
    : "'passkey'";

  const sdkSnippet = `import { LockrApp } from "@lockr/sdk";

export const lockr = new LockrApp({
  appId: "${app?.id || "YOUR_APP_ID"}",
  loginMethods: [${enabledMethods || "'passkey'"}],
  embeddedWallets: {
    createOnLogin: "${app?.autoWallet ? "all-users" : "off"}"
  }
});`;

  const agentSnippet = `import { LockrServerClient } from "@lockr/sdk";

const lockr = new LockrServerClient({
  appId: "${app?.id || "YOUR_APP_ID"}",
  appSecret: process.env.LOCKR_APP_SECRET!,
});

const session = await lockr.prepareAgentSession({
  accountId: "YOUR_HANDLE",
  keyId: "${agentName || "YOUR_AGENT_KEY"}",
  policyId: "${app?.policies[0]?.id || "YOUR_POLICY_ID"}",
  expiryHeight: currentHeight + 2000,
});`;

  const mauCapLabel =
    app?.plan === "core"
      ? "of 2,499 Core MAUs"
      : app?.plan === "scale"
      ? "of 9,999 Scale MAUs"
      : "of 499 free MAUs";

  return (
    <div className="grid min-h-screen grid-cols-1 overflow-x-clip bg-[#090a0f] text-[#fafafb] md:grid-cols-[248px_1fr]">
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
            {app ? (
              <Select
                value={app.id}
                onValueChange={(nextId) => updateStore({ ...store, activeAppId: nextId })}
              >
                <SelectTrigger className="h-9" aria-label="Active workspace app">
                  <SelectValue placeholder="Select app">{app.name}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {store.apps.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreatingApp(true)}
                className="h-9 flex-1 justify-start bg-[#161923] text-[#94a3b8]"
              >
                No apps yet
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCreatingApp(true)}
              title="Create new app"
              className="shrink-0 bg-[#161923]"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <nav className="mt-5 grid gap-1">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={`relative flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] transition-colors ${
                    active
                      ? "font-semibold text-white"
                      : "font-medium text-[#94a3b8] hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="console-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[#6366f1] shadow-[0_6px_20px_rgba(99,102,241,0.32)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" />
                  <span className="relative z-10">{label}</span>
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
            onClick={() => navigate("/docs")}
            className="cursor-pointer px-1.5 py-1 text-left font-medium text-[#94a3b8] hover:text-white"
          >
            Documentation →
          </button>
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
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0e1017] px-5 py-3.5 lg:px-8">
          <h1 className="font-[Plus_Jakarta_Sans] text-[18px] font-bold tracking-[-0.02em] text-white">
            {NAV_ITEMS.find((n) => n.key === view)?.label}
          </h1>
          <div className="flex items-center gap-2.5">
            {app && (
              <Button variant="outline" size="sm" onClick={() => setExportModalOpen(true)}>
                <Download className="h-3.5 w-3.5" />
                Export Data
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => navigate("/demo")}>
              Preview in Demo
            </Button>
            <span className="rounded-lg bg-[#6366f1]/15 px-3 py-1.5 text-[12.5px] font-semibold text-[#818cf8]">
              Saved
            </span>
          </div>
        </header>

        <main className="w-full flex-1 p-6 lg:p-8">
          {statsErr && view === "overview" && (
            <div
              role="alert"
              className="mb-5 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>On-chain stats sync warning: {statsErr}</span>
            </div>
          )}

          {!app ? (
            <Card className="p-10 text-center">
              <h2 className="font-[Plus_Jakarta_Sans] text-[20px] font-bold text-white">
                Create your first Lockr app
              </h2>
              <p className="mx-auto mt-2 max-w-[420px] text-[14px] text-[#94a3b8]">
                No apps exist in this workspace yet. Create an app to generate your App ID, server secret, login branding, and spend guardrails.
              </p>
              <div className="mt-6">
                <Button size="lg" onClick={() => setCreatingApp(true)}>
                  <Plus className="h-4 w-4" />
                  Create New App
                </Button>
              </div>
            </Card>
          ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
            >
          {view === "overview" && (
            <Skeleton loading={loadingWorkspace} id="console-overview">
              <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="transition-colors hover:border-[#6366f1]/40">
                  <CardContent className="p-5">
                    <div className="text-[12.5px] font-medium text-[#94a3b8]">App Smart Accounts</div>
                    <div className="mt-2 font-[Plus_Jakarta_Sans] text-[28px] font-bold tracking-[-0.03em] tabular-nums text-white">
                      {statsLoading ? "..." : liveStats.accounts}
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#64748b]">
                      <a href={GNOWEB_VAULT_URL} target="_blank" rel="noreferrer" className="text-[#818cf8] hover:underline">
                        Inspect smart vault →
                      </a>
                    </div>
                  </CardContent>
                </Card>

                <Card className="transition-colors hover:border-sky-400/40">
                  <CardContent className="p-5">
                    <div className="text-[12.5px] font-medium text-[#94a3b8]">App Verified Txs</div>
                    <div className="mt-2 font-[Plus_Jakarta_Sans] text-[28px] font-bold tracking-[-0.03em] tabular-nums text-white">
                      {statsLoading ? "..." : liveStats.transactions}
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#64748b]">Passkey & session signatures</div>
                  </CardContent>
                </Card>

                <Card className="transition-colors hover:border-emerald-400/40">
                  <CardContent className="p-5">
                    <div className="text-[12.5px] font-medium text-[#94a3b8]">App Vault Balance</div>
                    <div className="mt-2 font-[Plus_Jakarta_Sans] text-[28px] font-bold tracking-[-0.03em] tabular-nums text-white">
                      {statsLoading ? "..." : `${(liveStats.totalVolumeUgnot / 1e6).toFixed(2)} GNOT`}
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#64748b]">{mauCapLabel}</div>
                  </CardContent>
                </Card>

                <Card className="transition-colors hover:border-violet-400/40">
                  <CardContent className="p-5">
                    <div className="text-[12.5px] font-medium text-[#94a3b8]">Active Policies</div>
                    <div className="mt-2 font-[Plus_Jakarta_Sans] text-[28px] font-bold tracking-[-0.03em] tabular-nums text-white">
                      {app.policies.filter((p) => p.active).length}
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#64748b]">Enforced on sessions</div>
                  </CardContent>
                </Card>
              </div>

              {/* Informative Operational Panels (Zero decorative gimmicks) */}
              <div className="mb-5 grid grid-cols-1 gap-4.5 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-5">
                    <div className="mb-3.5 flex items-center justify-between">
                      <h2 className="font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                        App Configuration & Security Posture
                      </h2>
                      <span className="font-mono text-[11.5px] text-[#94a3b8]">{app.plan.toUpperCase()}</span>
                    </div>
                    <div className="divide-y divide-white/[0.07] text-[13px]">
                      <div className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-medium text-white">Login Methods</div>
                          <div className="text-[12px] text-[#94a3b8]">
                            {Object.entries(app.methods).filter(([, v]) => v).map(([k]) => k).join(", ") || "None"} · Auto-wallet {app.autoWallet ? "ON" : "OFF"}
                          </div>
                        </div>
                        <button type="button" onClick={() => setView("branding")} className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#818cf8] hover:text-white">
                          Edit <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-medium text-white">Allowed Origins</div>
                          <div className="text-[12px] text-[#94a3b8]">
                            {(app.allowedOrigins || []).length > 0
                              ? `${(app.allowedOrigins || []).length} domain(s) whitelisted`
                              : "No domain restriction configured yet"}
                          </div>
                        </div>
                        <button type="button" onClick={() => setView("network")} className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#818cf8] hover:text-white">
                          Manage <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-medium text-white">Gas Sponsorship</div>
                          <div className="text-[12px] text-[#94a3b8]">
                            {(app.gasPolicy?.enabled ?? true) ? "Active" : "Paused"} ·{" "}
                            {(app.gasPolicy?.mode || "app_pays") === "app_pays" ? "App Pays" : "User Pays"} · Cap{" "}
                            {(app.gasPolicy?.dailyCapGnot ?? 10).toFixed(2)} GNOT/day
                          </div>
                        </div>
                        <button type="button" onClick={() => setView("network")} className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#818cf8] hover:text-white">
                          Configure <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-medium text-white">Webhooks & Guardrails</div>
                          <div className="text-[12px] text-[#94a3b8]">
                            {(app.webhooks || []).length} webhook(s) · {app.policies.filter((p) => p.active).length}/{app.policies.length} policies active
                          </div>
                        </div>
                        <button type="button" onClick={() => setView("policies")} className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#818cf8] hover:text-white">
                          Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <div className="mb-3.5 flex items-center justify-between">
                      <h2 className="font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                        Recent Wallets & Activity
                      </h2>
                      <button
                        type="button"
                        onClick={() => setView(appAccounts.length > 0 ? "users" : "audit")}
                        className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#818cf8] hover:text-white"
                      >
                        View all <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {appAccounts.length > 0 ? (
                      <div className="divide-y divide-white/[0.07] text-[12.5px]">
                        {appAccounts.slice(0, 4).map((u) => (
                          <div key={u.id} className="flex items-center justify-between py-2.5">
                            <div>
                              <div className="font-mono font-semibold text-white">{u.id}.gno</div>
                              <div className="font-mono text-[11.5px] text-[#94a3b8]">
                                {u.lastSignCount ?? u.nonce ?? 0} signs · {u.sessionCount ?? 0} sess · {u.guardianCount ?? 0} guard
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-emerald-300">
                                {((u.balanceUgnot ?? 0) / 1e6).toFixed(2)} GNOT
                              </span>
                              <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => setInspectUser(u)}>
                                Inspect
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (app.auditLogs || []).length > 0 ? (
                      <div className="divide-y divide-white/[0.07] text-[12.5px]">
                        {(app.auditLogs || []).slice(0, 4).map((ev) => (
                          <div key={ev.id} className="flex items-center justify-between gap-2 py-2.5">
                            <div className="min-w-0 truncate">
                              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-[#a5b4fc]">
                                {ev.action}
                              </span>
                              <span className="ml-2 text-[#cbd5e1]">{ev.detail}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#64748b]">
                              {new Date(ev.time).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-6 text-center text-[12.5px] text-[#94a3b8]">
                        No wallets or activity recorded for {app.name} yet. Open the Live Demo to create your first Passkey wallet.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-5">
                    <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">API Credentials</h2>
                    <Label className="mb-1.5">App ID (Client SDK)</Label>
                    <div className="mb-3.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2.5 font-mono text-[12px] text-[#e2e8f0]">
                      <span className="truncate">{app.id}</span>
                      <Button size="sm" variant="outline" onClick={() => copyText("appid", app.id)} className="h-7 shrink-0 px-2.5 text-[11.5px]">
                        {copiedId === "appid" ? <Check className="h-3 w-3 text-[#818cf8]" /> : <Copy className="h-3 w-3" />}
                        {copiedId === "appid" ? "Copied" : "Copy"}
                      </Button>
                    </div>

                    <div className="mb-1.5 flex items-center justify-between">
                      <Label>App Secret (Server SDK)</Label>
                      <button
                        type="button"
                        onClick={() => setRotateModalOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1 font-sans text-[11.5px] font-semibold text-[#818cf8] hover:text-white"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Rotate secret
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2.5 font-mono text-[12px] text-[#e2e8f0]">
                      <span className="truncate">{revealedSecret || app.secret}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => copyText("secret", revealedSecret || app.secret)}
                        className="h-7 shrink-0 px-2.5 text-[11.5px]"
                      >
                        {copiedId === "secret" ? <Check className="h-3 w-3 text-[#818cf8]" /> : <Copy className="h-3 w-3" />}
                        {copiedId === "secret" ? "Copied" : "Copy"}
                      </Button>
                    </div>
                    {revealedSecret && (
                      <div className="mt-2.5 rounded-lg bg-[#6366f1]/15 px-3 py-2 text-[12px] font-medium text-[#c7d2fe]">
                        Save this secret now. For security, only its prefix is stored after you leave this page.
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">Quick Install</h2>
                    <pre className="overflow-x-auto rounded-[10px] border border-white/[0.06] bg-[#0c0e14] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                      {sdkSnippet}
                    </pre>
                  </CardContent>
                </Card>
              </div>
            </Skeleton>
          )}

          {view === "users" && (
            <Card>
              <CardContent className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-[Plus_Jakarta_Sans] text-[16.5px] font-bold text-white">
                      Users & Signed Wallets ({appAccounts.length})
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#94a3b8]">
                      Live on-chain smart accounts created under {app.name}, with total signature counts, balances, and export controls.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setExportModalOpen(true)}>
                      <Download className="h-3.5 w-3.5" />
                      Export Users
                    </Button>
                    <Button size="sm" onClick={() => navigate("/demo")}>
                      + New Wallet in Demo
                    </Button>
                  </div>
                </div>

                {statsLoading ? (
                  <div className="flex items-center gap-2.5 py-8 text-[13px] text-[#94a3b8]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#818cf8]" />
                    Syncing on-chain user accounts...
                  </div>
                ) : appAccounts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-8 text-center">
                    <div className="font-semibold text-white">No signed users yet for {app.name}</div>
                    <p className="mt-1 text-[13px] text-[#94a3b8]">
                      Open the Live Wallet Demo and create a Passkey wallet to see user accounts, total signatures, and export options here.
                    </p>
                    <Button className="mt-4" size="sm" onClick={() => navigate("/demo")}>
                      Open Live Wallet Demo
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap items-center gap-3">
                      <div className="relative min-w-[220px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
                        <Input
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search handle..."
                          className="h-9 pl-9"
                        />
                      </div>
                      <div className="w-[180px]">
                        <Select
                          value={userAlgFilter}
                          onValueChange={(v) => setUserAlgFilter(v as "all" | "p256" | "ed25519")}
                        >
                          <SelectTrigger className="h-9" aria-label="Filter by signer">
                            <SelectValue>
                              {userAlgFilter === "all"
                                ? "All Signers"
                                : userAlgFilter === "p256"
                                ? "NIST P-256"
                                : "Ed25519"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Signers</SelectItem>
                            <SelectItem value="p256">NIST P-256</SelectItem>
                            <SelectItem value="ed25519">Ed25519</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-white/[0.08] text-[12px] text-[#94a3b8]">
                            <th className="py-2.5 pr-4 font-semibold">Handle</th>
                            <th className="py-2.5 pr-4 font-semibold">Signer</th>
                            <th className="py-2.5 pr-4 font-semibold">Total Signs</th>
                            <th className="py-2.5 pr-4 font-semibold">Balance</th>
                            <th className="py-2.5 pr-4 font-semibold">Sessions / Guardians</th>
                            <th className="py-2.5 text-right font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {appAccounts
                            .filter((u) => {
                              const matchSearch = !userSearch.trim() || u.id.toLowerCase().includes(userSearch.trim().toLowerCase());
                              const matchAlg =
                                userAlgFilter === "all" ||
                                (userAlgFilter === "p256" && u.alg !== -8) ||
                                (userAlgFilter === "ed25519" && u.alg === -8);
                              return matchSearch && matchAlg;
                            })
                            .map((u) => (
                              <tr key={u.id} className="hover:bg-white/[0.02]">
                                <td className="py-3 pr-4 font-mono font-semibold text-white">{u.id}.gno</td>
                                <td className="py-3 pr-4 font-mono text-[12px] text-[#cbd5e1]">
                                  {u.alg === -8 ? "Ed25519" : "NIST P-256"}
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums text-white">
                                  {u.lastSignCount ?? u.nonce ?? 0}
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums text-emerald-300">
                                  {((u.balanceUgnot ?? 0) / 1e6).toFixed(2)} GNOT
                                </td>
                                <td className="py-3 pr-4 font-mono text-[12px] text-[#94a3b8]">
                                  {u.sessionCount ?? 0} sess · {u.guardianCount ?? 0} guard
                                </td>
                                <td className="py-3 text-right">
                                  <Button variant="outline" size="sm" onClick={() => setInspectUser(u)}>
                                    Inspect / Export
                                  </Button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {view === "branding" && (
            <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
              <Card>
                <CardContent className="p-5">
                  <h2 className="mb-4 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                    Login Modal Configuration
                  </h2>

                  <div className="mb-4">
                    <Label className="mb-1.5">App Name</Label>
                    <Input value={app.name} onChange={(e) => patchApp({ name: e.target.value })} />
                  </div>

                  <div className="mb-4">
                    <Label className="mb-1.5">Brand Color</Label>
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
                      <div key={k} className="flex items-center justify-between py-3">
                        <span>{label}</span>
                        <Switch
                          checked={app.methods[k]}
                          onCheckedChange={(checked) =>
                            patchApp({ methods: { ...app.methods, [k]: checked } })
                          }
                          aria-label={label}
                        />
                      </div>
                    ))}
                    <div className="flex items-center justify-between py-3">
                      <span>Auto-create embedded wallet on login</span>
                      <Switch
                        checked={app.autoWallet}
                        onCheckedChange={(checked) => patchApp({ autoWallet: checked })}
                        aria-label="Auto-create embedded wallet on login"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div>
                <div className="flex justify-center rounded-2xl border border-white/[0.08] bg-[#0c0e14] p-6">
                  <motion.div
                    layout
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="w-full max-w-[340px] rounded-2xl border border-white/[0.1] bg-[#161923] p-6 text-center shadow-[0_20px_48px_rgba(0,0,0,0.45)]"
                  >
                    <div
                      style={{ backgroundColor: app.color }}
                      className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl font-[Plus_Jakarta_Sans] text-[18px] font-bold text-white transition-colors"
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
                  </motion.div>
                </div>

                <pre className="mt-3.5 overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#11131a] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                  {sdkSnippet}
                </pre>
              </div>
            </div>
          )}

          {view === "policies" && (
            <Card>
              <CardContent className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-[Plus_Jakarta_Sans] text-[16.5px] font-bold text-white">Active Guardrails</h2>
                    <p className="mt-0.5 text-[13px] text-[#94a3b8]">
                      Spending limits enforced automatically across scoped session keys and agent wallets.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSimResult(null);
                        setModalErr(null);
                        setSimModalOpen(true);
                      }}
                    >
                      <Play className="h-4 w-4" />
                      Simulate Policy
                    </Button>
                    <Button onClick={() => setPolicyModalOpen(true)}>
                      <Plus className="h-4 w-4" />
                      Create Policy
                    </Button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.08]">
                  {app.policies.map((p) => {
                    const ratio = Math.min(100, Math.round((p.maxPerTx / Math.max(p.allowance, 0.01)) * 100));
                    return (
                      <div key={p.id} className="py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-white">{p.name}</div>
                            <div className="mt-0.5 font-mono text-[12px] text-[#94a3b8]">
                              {p.id} · Max {p.maxPerTx} GNOT/tx · Cap {p.allowance} GNOT · Default {(p.defaultAction || "deny").toUpperCase()}
                              {p.allowedRecipients?.length ? ` · Allowlist(${p.allowedRecipients.length})` : ""}
                              {p.blockedRecipients?.length ? ` · Denylist(${p.blockedRecipients.length})` : ""}
                            </div>
                          </div>
                          <Switch
                            checked={p.active}
                            onCheckedChange={(checked) => {
                              patchApp(
                                {
                                  policies: app.policies.map((item) =>
                                    item.id === p.id ? { ...item, active: checked } : item
                                  ),
                                },
                                `Policy "${p.name}" ${checked ? "enabled" : "disabled"}.`
                              );
                              if (cloudUserId) {
                                toggleWorkspacePolicy(p.id, checked).catch((err) =>
                                  showToast("error", formatReadableError(err, "Failed to update policy state."))
                                );
                              }
                            }}
                            aria-label={`Toggle ${p.name}`}
                          />
                        </div>
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            style={{ width: `${ratio}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              p.active ? "bg-[#6366f1]" : "bg-white/20"
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {view === "agents" && (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <Card>
                <CardContent className="p-6">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-[Plus_Jakarta_Sans] text-[16.5px] font-bold text-white">
                        Server & Agent Wallets
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#94a3b8]">
                        Scoped Ed25519 keys bounded by active spend policies.
                      </p>
                    </div>
                    <Button onClick={() => setAgentModalOpen(true)}>
                      <Plus className="h-4 w-4" />
                      Provision Agent Key
                    </Button>
                  </div>

                  {agentMsg && (
                    <div className="mb-4 rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/10 px-3.5 py-2.5 font-mono text-[12px] text-[#c7d2fe]">
                      {agentMsg}
                    </div>
                  )}

                  {agentKeys.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-6 text-center text-[13px] text-[#94a3b8]">
                      No agent keys provisioned in this session yet. Click Provision Agent Key to create one.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {agentKeys.map((k) => (
                        <div key={k.id} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <div className="font-semibold text-white">{k.name}</div>
                            <div className="font-mono text-[11.5px] text-[#94a3b8]">{k.id}</div>
                          </div>
                          <span className="rounded-md bg-white/[0.06] px-2.5 py-1 font-mono text-[11.5px] text-[#cbd5e1]">
                            Cap {k.cap} GNOT
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <h2 className="mb-3.5 font-[Plus_Jakarta_Sans] text-[15.5px] font-bold text-white">
                    Server SDK Snippet
                  </h2>
                  <pre className="overflow-x-auto rounded-[10px] border border-white/[0.06] bg-[#0c0e14] p-4 font-mono text-[12px] leading-[1.6] text-[#e2e8f0]">
                    {agentSnippet}
                  </pre>
                </CardContent>
              </Card>
            </div>
          )}

          {view === "network" && (
            <div className="grid gap-5">
              {/* Allowed Origins & Gas Sponsorship */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-6">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-[Plus_Jakarta_Sans] text-[16px] font-bold text-white">Allowed Origins</h2>
                        <p className="mt-0.5 text-[12.5px] text-[#94a3b8]">
                          Restrict which web domains can invoke {app.name} Passkey signing.
                        </p>
                      </div>
                      <Button size="sm" onClick={() => setOriginModalOpen(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        Add Origin
                      </Button>
                    </div>
                    {!(app.allowedOrigins || []).length ? (
                      <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-5 text-center text-[12.5px] text-[#94a3b8]">
                        No origins restricted yet. Add your production domain (e.g. https://app.example.com).
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.08]">
                        {(app.allowedOrigins || []).map((orig) => (
                          <div key={orig} className="flex items-center justify-between gap-2 py-2.5 font-mono text-[12.5px]">
                            <span className="truncate text-white">{orig}</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                patchApp(
                                  { allowedOrigins: (app.allowedOrigins || []).filter((o) => o !== orig) },
                                  `Removed origin ${orig}.`,
                                  { action: "origin.removed", detail: orig }
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#94a3b8]" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Fuel className="h-4 w-4 text-[#818cf8]" />
                        <div>
                          <h2 className="font-[Plus_Jakarta_Sans] text-[16px] font-bold text-white">Gas Sponsorship</h2>
                          <p className="mt-0.5 text-[12.5px] text-[#94a3b8]">
                            Control paymaster sponsorship and daily spending caps.
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={app.gasPolicy?.enabled ?? true}
                        onCheckedChange={(checked) =>
                          patchApp(
                            {
                              gasPolicy: {
                                enabled: checked,
                                mode: app.gasPolicy?.mode || "app_pays",
                                dailyCapGnot: app.gasPolicy?.dailyCapGnot ?? 10,
                              },
                            },
                            `Gas sponsorship ${checked ? "enabled" : "disabled"}.`,
                            { action: "gas.updated", detail: `enabled=${checked}` }
                          )
                        }
                        aria-label="Toggle Gas Sponsorship"
                      />
                    </div>

                    <div className="grid gap-4">
                      <div>
                        <Label className="mb-1.5">Fee Payer Mode</Label>
                        <Select
                          value={app.gasPolicy?.mode || "app_pays"}
                          onValueChange={(v) =>
                            patchApp(
                              {
                                gasPolicy: {
                                  enabled: app.gasPolicy?.enabled ?? true,
                                  mode: v as "app_pays" | "user_pays",
                                  dailyCapGnot: app.gasPolicy?.dailyCapGnot ?? 10,
                                },
                              },
                              `Fee payer mode set to ${v === "app_pays" ? "App Pays" : "User Pays"}.`,
                              { action: "gas.updated", detail: `mode=${v}` }
                            )
                          }
                        >
                          <SelectTrigger aria-label="Fee payer mode">
                            <SelectValue>
                              {(app.gasPolicy?.mode || "app_pays") === "app_pays"
                                ? "App Pays (Sponsored Paymaster)"
                                : "User Pays (Relayer Fee Deduction)"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="app_pays">App Pays (Sponsored Paymaster)</SelectItem>
                            <SelectItem value="user_pays">User Pays (Relayer Fee Deduction)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0c0e14] px-3.5 py-3">
                        <div>
                          <div className="text-[12px] text-[#94a3b8]">Daily Sponsorship Budget</div>
                          <div className="font-mono text-[15px] font-bold text-white">
                            {(app.gasPolicy?.dailyCapGnot ?? 10).toFixed(2)} GNOT / day
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setGasCapInput(String(app.gasPolicy?.dailyCapGnot ?? 10));
                            setGasCapModalOpen(true);
                          }}
                        >
                          Configure Cap
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Webhooks */}
              <Card>
                <CardContent className="p-6">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Webhook className="h-4 w-4 text-[#818cf8]" />
                      <div>
                        <h2 className="font-[Plus_Jakarta_Sans] text-[16px] font-bold text-white">
                          Webhooks (HMAC-SHA256)
                        </h2>
                        <p className="mt-0.5 text-[12.5px] text-[#94a3b8]">
                          Stream signed wallet, transaction, and session events to your backend in real time.
                        </p>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => setWebhookModalOpen(true)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Webhook
                    </Button>
                  </div>

                  {!(app.webhooks || []).length ? (
                    <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-6 text-center text-[13px] text-[#94a3b8]">
                      No webhook endpoints configured yet. Add an HTTPS or localhost endpoint to test signed deliveries.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {(app.webhooks || []).map((wh) => (
                        <div key={wh.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-mono text-[13px] font-semibold text-white">{wh.url}</div>
                            <div className="mt-0.5 font-mono text-[11.5px] text-[#94a3b8]">
                              {wh.events.join(", ")} · secret {wh.secret.slice(0, 14)}...
                              {wh.lastStatus ? ` · ${wh.lastStatus}` : ""}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busyAction === `wh_${wh.id}`}
                              onClick={async () => {
                                setBusyAction(`wh_${wh.id}`);
                                showToast("loading", `Sending signed HMAC-SHA256 test event to ${wh.url}...`);
                                try {
                                  const r = await fetch("/api/webhook-test", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      url: wh.url,
                                      secret: wh.secret,
                                      event: wh.events[0] || "wallet.created",
                                      appId: app.id,
                                    }),
                                  });
                                  const d = await r.json();
                                  const statusLabel = d.ok
                                    ? `HTTP ${d.status} (${d.latencyMs}ms)`
                                    : d.error || `HTTP ${r.status}`;
                                  patchApp(
                                    {
                                      webhooks: (app.webhooks || []).map((item) =>
                                        item.id === wh.id ? { ...item, lastStatus: statusLabel } : item
                                      ),
                                    },
                                    undefined,
                                    { action: "webhook.tested", detail: `${wh.url} -> ${statusLabel}` }
                                  );
                                  if (!r.ok || !d.ok) {
                                    showToast("error", formatReadableError(d.error || statusLabel, "Webhook delivery failed."));
                                  } else {
                                    showToast("success", `Webhook delivered (${statusLabel}, ${d.signaturePrefix}).`);
                                  }
                                } catch (err) {
                                  showToast("error", formatReadableError(err, "Webhook delivery failed."));
                                } finally {
                                  setBusyAction(null);
                                }
                              }}
                            >
                              {busyAction === `wh_${wh.id}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              Send Test
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                patchApp(
                                  { webhooks: (app.webhooks || []).filter((item) => item.id !== wh.id) },
                                  "Webhook endpoint removed.",
                                  { action: "webhook.removed", detail: wh.url }
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#94a3b8]" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {view === "audit" && (
            <Card>
              <CardContent className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-[Plus_Jakarta_Sans] text-[16.5px] font-bold text-white">
                      Console Audit Logs ({(app.auditLogs || []).length})
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#94a3b8]">
                      Immutable record of credential rotations, policy updates, origins, webhooks, and exports for {app.name}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative w-[220px]">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
                      <Input
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="Filter action..."
                        className="h-9 pl-9"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(app.auditLogs || [], null, 2)], { type: "application/json" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `${app.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-audit-logs.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        showToast("success", "Exported console audit logs as JSON.");
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </Button>
                  </div>
                </div>

                {!(app.auditLogs || []).length ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-6 text-center text-[13px] text-[#94a3b8]">
                    No audit events recorded yet. Actions like creating policies, rotating secrets, or adding origins appear here automatically.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {(app.auditLogs || [])
                      .filter(
                        (ev) =>
                          !auditSearch.trim() ||
                          ev.action.toLowerCase().includes(auditSearch.trim().toLowerCase()) ||
                          ev.detail.toLowerCase().includes(auditSearch.trim().toLowerCase())
                      )
                      .map((ev) => (
                        <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[12.5px]">
                          <div>
                            <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[11.5px] font-semibold text-[#a5b4fc]">
                              {ev.action}
                            </span>
                            <span className="ml-2.5 text-white">{ev.detail}</span>
                          </div>
                          <div className="font-mono text-[11.5px] text-[#64748b]">
                            {ev.actor} · {new Date(ev.time).toLocaleTimeString()}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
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
                  <Card
                    key={tier.key}
                    className={`flex flex-col justify-between gap-4 p-5 ${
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
                    <Button
                      variant={isCur ? "outline" : "default"}
                      onClick={() => patchApp({ plan: tier.key }, `Switched active plan to ${tier.name}.`)}
                      className="w-full"
                    >
                      {isCur ? "Current Plan" : `Switch to ${tier.name}`}
                    </Button>
                  </Card>
                );
              })}
            </div>
          )}
            </motion.div>
          </AnimatePresence>
          )}
        </main>
      </div>

      {/* shadcn Modal: Create New App */}
      <Dialog
        open={creatingApp}
        onOpenChange={(v) => {
          setCreatingApp(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setCreatingApp(false)}>
          <DialogHeader>
            <DialogTitle>Create New App</DialogTitle>
            <DialogDescription>
              Generate a dedicated App ID, server secret, and login configuration for your project.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreateApp();
            }}
            className="grid gap-4"
          >
            <div>
              <Label className="mb-1.5">App Name</Label>
              <Input
                autoFocus
                value={newAppName}
                onChange={(e) => {
                  setNewAppName(e.target.value);
                  setModalErr(null);
                }}
                placeholder="New app name"
              />
            </div>
            <div>
              <Label className="mb-1.5">Brand Color</Label>
              <div className="flex gap-2">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewAppColor(c)}
                    style={{ backgroundColor: c }}
                    className={`h-7 w-7 cursor-pointer rounded-[7px] border-2 transition-transform ${
                      newAppColor === c ? "scale-105 border-white" : "border-transparent"
                    }`}
                  />
                ))}
              </div>
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={busyAction === "create_app"} onClick={() => setCreatingApp(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyAction === "create_app"}>
                {busyAction === "create_app" && <Loader2 className="h-4 w-4 animate-spin" />}
                {busyAction === "create_app" ? "Creating..." : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Create Wallet Policy */}
      <Dialog
        open={policyModalOpen}
        onOpenChange={(v) => {
          setPolicyModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setPolicyModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Create Wallet Policy</DialogTitle>
            <DialogDescription>
              Define per-transaction and total allowance ceilings enforced on delegated session keys.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <Label className="mb-1.5">Policy Name</Label>
              <Input
                value={polName}
                onChange={(e) => {
                  setPolName(e.target.value);
                  setModalErr(null);
                }}
                placeholder="e.g. Daily Spend Guardrail"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5">Max per tx (GNOT)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={polPerTx}
                  onChange={(e) => {
                    setPolPerTx(e.target.value);
                    setModalErr(null);
                  }}
                  placeholder="1.0"
                />
              </div>
              <div>
                <Label className="mb-1.5">Total allowance (GNOT)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={polTotal}
                  onChange={(e) => {
                    setPolTotal(e.target.value);
                    setModalErr(null);
                  }}
                  placeholder="5.0"
                />
              </div>
            </div>
            <div>
              <Label className="mb-1.5">Default Baseline</Label>
              <Select value={polDefaultAction} onValueChange={(v) => setPolDefaultAction(v as "deny" | "allow")}>
                <SelectTrigger aria-label="Default policy action">
                  <SelectValue>{polDefaultAction === "deny" ? "DENY by default (Strict Allowlist)" : "ALLOW unless blocked"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deny">DENY by default (Strict Allowlist)</SelectItem>
                  <SelectItem value="allow">ALLOW unless blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5">Allowed Recipients (optional, comma-separated g1...)</Label>
              <Input
                value={polAllowedRecips}
                onChange={(e) => setPolAllowedRecips(e.target.value)}
                placeholder="g1..., g1..."
                className="font-mono text-[12px]"
              />
            </div>
            <div>
              <Label className="mb-1.5">Blocked Recipients (optional, comma-separated g1...)</Label>
              <Input
                value={polBlockedRecips}
                onChange={(e) => setPolBlockedRecips(e.target.value)}
                placeholder="g1..."
                className="font-mono text-[12px]"
              />
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busyAction === "create_policy"} onClick={() => setPolicyModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busyAction === "create_policy"}
              onClick={async () => {
                if (!app) return;
                const cleanName = polName.trim();
                const maxTx = Number(polPerTx);
                const allow = Number(polTotal);
                if (cleanName.length < 2) {
                  setModalErr("Enter a policy name (at least 2 characters).");
                  return;
                }
                if (!Number.isFinite(maxTx) || maxTx <= 0) {
                  setModalErr("Max per transaction must be greater than 0 GNOT.");
                  return;
                }
                if (!Number.isFinite(allow) || allow < maxTx) {
                  setModalErr("Total allowance must be greater than or equal to Max per transaction.");
                  return;
                }
                setModalErr(null);
                setBusyAction("create_policy");
                showToast("loading", `Saving policy "${cleanName}"...`);
                try {
                  const allowedList = polAllowedRecips.split(",").map((s) => s.trim()).filter(Boolean);
                  const blockedList = polBlockedRecips.split(",").map((s) => s.trim()).filter(Boolean);
                  const nextPol = {
                    id: randId("pol"),
                    name: cleanName,
                    maxPerTx: maxTx,
                    allowance: allow,
                    active: true,
                    defaultAction: polDefaultAction,
                    allowedRecipients: allowedList,
                    blockedRecipients: blockedList,
                  };
                  if (cloudUserId && app.dbId) {
                    await createWorkspacePolicy(app.dbId, nextPol);
                  }
                  patchApp({ policies: [nextPol, ...app.policies] }, undefined, {
                    action: "policy.created",
                    detail: `${cleanName} (max ${maxTx}, cap ${allow} GNOT)`,
                  });
                  setPolName("");
                  setPolPerTx("");
                  setPolTotal("");
                  setPolAllowedRecips("");
                  setPolBlockedRecips("");
                  setPolicyModalOpen(false);
                  showToast("success", `Policy "${cleanName}" created (Max ${maxTx} / Cap ${allow} GNOT).`);
                } catch (err) {
                  const readable = formatReadableError(err, "Failed to save wallet policy.");
                  setModalErr(readable);
                  showToast("error", readable);
                } finally {
                  setBusyAction(null);
                }
              }}
            >
              {busyAction === "create_policy" && <Loader2 className="h-4 w-4 animate-spin" />}
              {busyAction === "create_policy" ? "Saving..." : "Add Policy Rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Provision Agent Key */}
      <Dialog
        open={agentModalOpen}
        onOpenChange={(v) => {
          setAgentModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setAgentModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Provision Server / Agent Wallet</DialogTitle>
            <DialogDescription>
              Issue a scoped Ed25519 agent key bound to your active spending allowance.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <Label className="mb-1.5">Agent Name</Label>
              <Input
                value={agentName}
                onChange={(e) => {
                  setAgentName(e.target.value);
                  setModalErr(null);
                }}
                placeholder="e.g. treasury-bot-1"
              />
            </div>
            <div>
              <Label className="mb-1.5">Spend Allowance (GNOT)</Label>
              <Input
                type="number"
                step="0.5"
                value={agentCap}
                onChange={(e) => {
                  setAgentCap(e.target.value);
                  setModalErr(null);
                }}
                placeholder="5.0"
              />
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busyAction === "create_agent"} onClick={() => setAgentModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busyAction === "create_agent"}
              onClick={async () => {
                if (!app) return;
                const cleanName = agentName.trim();
                const capNum = Number(agentCap);
                if (cleanName.length < 2) {
                  setModalErr("Enter an agent name (at least 2 characters).");
                  return;
                }
                if (!Number.isFinite(capNum) || capNum <= 0) {
                  setModalErr("Spend allowance must be greater than 0 GNOT.");
                  return;
                }
                setModalErr(null);
                setBusyAction("create_agent");
                showToast("loading", `Provisioning agent key "${cleanName}"...`);
                try {
                  const keyId = randId("agt");
                  if (cloudUserId && app.dbId) {
                    await createWorkspaceAgentKey(app.dbId, keyId, cleanName, app.policies[0]?.id, capNum);
                  }
                  setAgentKeys((prev) => [{ id: keyId, name: cleanName, cap: capNum }, ...prev]);
                  setAgentMsg(`Provisioned "${cleanName}" (${keyId}) · Cap ${capNum} GNOT`);
                  setAgentName("");
                  setAgentCap("");
                  setAgentModalOpen(false);
                  showToast("success", `Agent key "${cleanName}" provisioned (${keyId}).`);
                } catch (err) {
                  const readable = formatReadableError(err, "Failed to provision agent key.");
                  setModalErr(readable);
                  showToast("error", readable);
                } finally {
                  setBusyAction(null);
                }
              }}
            >
              {busyAction === "create_agent" && <Loader2 className="h-4 w-4 animate-spin" />}
              {busyAction === "create_agent" ? "Provisioning..." : "Generate Scoped Agent Key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Export App Data (JSON / CSV) */}
      <Dialog
        open={exportModalOpen}
        onOpenChange={(v) => {
          setExportModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setExportModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Export App & Wallet Data</DialogTitle>
            <DialogDescription>
              Download all registered users, smart account public keys, policies, and audit trails for {app?.name || "your app"}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <Label className="mb-1.5">Export Format</Label>
              <Select value={exportFormat} onValueChange={(v) => setExportFormat(v as "json" | "csv")}>
                <SelectTrigger aria-label="Export format">
                  <SelectValue>{exportFormat === "json" ? "JSON (Full Bundle + Audit Log)" : "CSV (Users & Wallets Table)"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="json">JSON (Full Bundle + Audit Log)</SelectItem>
                  <SelectItem value="csv">CSV (Users & Wallets Table)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0e14] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#cbd5e1]">
              <div className="mb-1 text-[#94a3b8]">// Programmatic export via @lockr/sdk</div>
              {`const data = await lockr.client.exportAppUsers(${JSON.stringify(app?.accountIds || [])}, { format: "${exportFormat}" });`}
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busyAction === "export_app"}
              onClick={() => {
                if (!app) return;
                setBusyAction("export_app");
                showToast("loading", `Generating ${exportFormat.toUpperCase()} export for ${app.name}...`);
                try {
                  let content = "";
                  let mime = "application/json";
                  let ext = "json";
                  if (exportFormat === "csv") {
                    const headers = ["handle", "alg", "balanceGnot", "nonce", "signCount", "sessions", "guardians"];
                    const rows = appAccounts.map((u) =>
                      [
                        `${u.id}.gno`,
                        u.alg === -8 ? "Ed25519" : "P-256",
                        ((u.balanceUgnot ?? 0) / 1e6).toFixed(6),
                        u.nonce ?? 0,
                        u.lastSignCount ?? 0,
                        u.sessionCount ?? 0,
                        u.guardianCount ?? 0,
                      ].join(",")
                    );
                    content = [headers.join(","), ...rows].join("\n");
                    mime = "text/csv";
                    ext = "csv";
                  } else {
                    content = JSON.stringify(
                      {
                        schema: "lockr.app.export.v1",
                        exportedAt: new Date().toISOString(),
                        app: { id: app.id, name: app.name, plan: app.plan, policies: app.policies },
                        users: appAccounts,
                      },
                      null,
                      2
                    );
                  }
                  const blob = new Blob([content], { type: mime });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${app.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-lockr-export.${ext}`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setExportModalOpen(false);
                  showToast("success", `Exported ${appAccounts.length} user wallet(s) as ${ext.toUpperCase()}.`);
                } catch (err) {
                  const readable = formatReadableError(err, "Export failed.");
                  setModalErr(readable);
                  showToast("error", readable);
                } finally {
                  setBusyAction(null);
                }
              }}
            >
              {busyAction === "export_app" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download {exportFormat.toUpperCase()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Inspect & Export Single User */}
      <Dialog open={Boolean(inspectUser)} onOpenChange={(v) => !v && setInspectUser(null)}>
        <DialogContent onClose={() => setInspectUser(null)}>
          <DialogHeader>
            <DialogTitle>{inspectUser ? `${inspectUser.id}.gno` : "User Details"}</DialogTitle>
            <DialogDescription>
              Live on-chain state, total signature counter, and portable ownership export for this user.
            </DialogDescription>
          </DialogHeader>
          {inspectUser && (
            <div className="grid gap-3 text-[12.5px]">
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.08] bg-[#0c0e14] p-3.5 font-mono">
                <div>
                  <div className="text-[11px] text-[#94a3b8]">Balance</div>
                  <div className="font-semibold text-emerald-300">{((inspectUser.balanceUgnot ?? 0) / 1e6).toFixed(2)} GNOT</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8]">Total Signs</div>
                  <div className="font-semibold text-white">{inspectUser.lastSignCount ?? inspectUser.nonce ?? 0}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8]">Sessions</div>
                  <div className="font-semibold text-white">{inspectUser.sessionCount ?? 0}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#94a3b8]">Guardians</div>
                  <div className="font-semibold text-white">{inspectUser.guardianCount ?? 0}</div>
                </div>
              </div>
              {inspectUser.audit && inspectUser.audit.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0c0e14] p-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-[#94a3b8]">Recent On-Chain Activity</div>
                  {inspectUser.audit.slice(-5).reverse().map((ev, idx) => (
                    <div key={idx} className="flex items-center justify-between py-1 font-mono text-[11px]">
                      <span className="truncate text-white">{ev.action}</span>
                      <span className="text-[#64748b]">#{ev.height}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectUser(null)}>
              Close
            </Button>
            {inspectUser && (
              <Button
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ schema: "lockr.wallet.export.v1", exportedAt: new Date().toISOString(), account: inspectUser }, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${inspectUser.id}-wallet-export.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast("success", `Exported wallet bundle for ${inspectUser.id}.gno.`);
                }}
              >
                <Download className="h-4 w-4" />
                Export Wallet JSON
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Policy Dry-Run Simulator */}
      <Dialog
        open={simModalOpen}
        onOpenChange={(v) => {
          setSimModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setSimModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Simulate Policy Evaluation</DialogTitle>
            <DialogDescription>
              Dry-run a candidate transaction against all active guardrails for {app?.name || "this app"}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <Label className="mb-1.5">Recipient Address</Label>
              <Input
                value={simRecipient}
                onChange={(e) => setSimRecipient(e.target.value)}
                placeholder="g1..."
                className="font-mono text-[12.5px]"
              />
            </div>
            <div>
              <Label className="mb-1.5">Transfer Amount (GNOT)</Label>
              <Input
                type="number"
                step="0.05"
                value={simAmount}
                onChange={(e) => setSimAmount(e.target.value)}
                placeholder="0.5"
              />
            </div>
            {simResult && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-[12.5px] font-medium ${
                  simResult.allowed
                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
                    : "border-red-500/35 bg-red-500/12 text-red-200"
                }`}
              >
                {simResult.allowed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                <span>{simResult.reason}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSimModalOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                if (!app) return;
                const amt = Number(simAmount);
                const to = simRecipient.trim();
                if (!/^g1[a-z0-9]{38}$/.test(to)) {
                  setSimResult({ allowed: false, reason: "DENIED: Enter a valid recipient address (g1...)." });
                  return;
                }
                if (!Number.isFinite(amt) || amt <= 0) {
                  setSimResult({ allowed: false, reason: "DENIED: Amount must be greater than 0 GNOT." });
                  return;
                }
                const activePols = app.policies.filter((p) => p.active);
                if (!activePols.length) {
                  setSimResult({ allowed: true, reason: "ALLOWED: No active policies restrict this transaction." });
                  return;
                }
                for (const p of activePols) {
                  if (p.blockedRecipients?.includes(to)) {
                    setSimResult({ allowed: false, reason: `DENIED by "${p.name}": Recipient is on the denylist.` });
                    return;
                  }
                  if (p.allowedRecipients?.length && !p.allowedRecipients.includes(to)) {
                    setSimResult({ allowed: false, reason: `DENIED by "${p.name}": Recipient is not in the allowlist.` });
                    return;
                  }
                  if (amt > p.maxPerTx) {
                    setSimResult({ allowed: false, reason: `DENIED by "${p.name}": ${amt} GNOT exceeds maxPerTx (${p.maxPerTx} GNOT).` });
                    return;
                  }
                  if (amt > p.allowance) {
                    setSimResult({ allowed: false, reason: `DENIED by "${p.name}": ${amt} GNOT exceeds total allowance (${p.allowance} GNOT).` });
                    return;
                  }
                }
                setSimResult({
                  allowed: true,
                  reason: `ALLOWED: Passed all ${activePols.length} active policy guardrail(s).`,
                });
              }}
            >
              <Play className="h-4 w-4" />
              Run Dry-Run
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Add Allowed Origin */}
      <Dialog
        open={originModalOpen}
        onOpenChange={(v) => {
          setOriginModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setOriginModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Add Allowed Origin</DialogTitle>
            <DialogDescription>
              Only listed origins will be permitted to initialize Passkey flows for {app?.name || "this app"}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label className="mb-1.5">Origin URL</Label>
              <Input
                value={originInput}
                onChange={(e) => {
                  setOriginInput(e.target.value);
                  setModalErr(null);
                }}
                placeholder="https://app.yourdomain.com"
                className="font-mono text-[12.5px]"
              />
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOriginModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!app) return;
                let parsed: URL;
                try {
                  parsed = new URL(originInput.trim());
                } catch {
                  setModalErr("Enter a valid origin URL (e.g. https://app.example.com or http://localhost:5173).");
                  return;
                }
                const origin = parsed.origin;
                const existing = app.allowedOrigins || [];
                if (existing.includes(origin)) {
                  setModalErr("This origin is already in the allowlist.");
                  return;
                }
                patchApp(
                  { allowedOrigins: [...existing, origin] },
                  `Added allowed origin ${origin}.`,
                  { action: "origin.added", detail: origin }
                );
                setOriginInput("");
                setOriginModalOpen(false);
              }}
            >
              Add Origin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Add Webhook Endpoint */}
      <Dialog
        open={webhookModalOpen}
        onOpenChange={(v) => {
          setWebhookModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setWebhookModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Add Webhook Endpoint</DialogTitle>
            <DialogDescription>
              Receive real-time HMAC-SHA256 signed HTTP POST payloads for wallet and session lifecycle events.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <Label className="mb-1.5">Destination URL</Label>
              <Input
                value={webhookUrlInput}
                onChange={(e) => {
                  setWebhookUrlInput(e.target.value);
                  setModalErr(null);
                }}
                placeholder="https://api.yourdomain.com/webhooks/lockr"
                className="font-mono text-[12.5px]"
              />
            </div>
            <div>
              <Label className="mb-2">Subscribed Events</Label>
              <div className="grid grid-cols-2 gap-2">
                {WEBHOOK_EVENTS.map((ev) => {
                  const checked = webhookEvents.includes(ev);
                  return (
                    <div key={ev} className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0c0e14] px-2.5 py-2">
                      <span className="font-mono text-[11px] text-[#cbd5e1]">{ev}</span>
                      <Switch
                        checked={checked}
                        onCheckedChange={(on) =>
                          setWebhookEvents((prev) => (on ? [...prev, ev] : prev.filter((x) => x !== ev)))
                        }
                        aria-label={ev}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWebhookModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!app) return;
                try {
                  const u = new URL(webhookUrlInput.trim());
                  if (u.protocol !== "https:" && !(u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"))) {
                    throw new Error("invalid");
                  }
                } catch {
                  setModalErr("Webhook URL must be a valid https:// URL (or http://localhost for local testing).");
                  return;
                }
                if (!webhookEvents.length) {
                  setModalErr("Select at least one webhook event.");
                  return;
                }
                const nextWh = {
                  id: randId("wh"),
                  url: webhookUrlInput.trim(),
                  secret: `whsec_${randId("k")}`,
                  events: [...webhookEvents],
                  active: true,
                };
                patchApp(
                  { webhooks: [nextWh, ...(app.webhooks || [])] },
                  `Webhook endpoint registered (${nextWh.id}).`,
                  { action: "webhook.created", detail: nextWh.url }
                );
                setWebhookUrlInput("");
                setWebhookModalOpen(false);
              }}
            >
              Create Webhook
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Configure Daily Gas Cap */}
      <Dialog
        open={gasCapModalOpen}
        onOpenChange={(v) => {
          setGasCapModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setGasCapModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Configure Daily Gas Cap</DialogTitle>
            <DialogDescription>
              Maximum GNOT sponsored per day by the paymaster for {app?.name || "this app"}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label className="mb-1.5">Daily Cap (GNOT)</Label>
              <Input
                type="number"
                step="1"
                value={gasCapInput}
                onChange={(e) => {
                  setGasCapInput(e.target.value);
                  setModalErr(null);
                }}
                placeholder="10"
              />
            </div>
            {modalErr && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{modalErr}</span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGasCapModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!app) return;
                const val = Number(gasCapInput);
                if (!Number.isFinite(val) || val <= 0) {
                  setModalErr("Daily gas cap must be greater than 0 GNOT.");
                  return;
                }
                patchApp(
                  {
                    gasPolicy: {
                      enabled: app.gasPolicy?.enabled ?? true,
                      mode: app.gasPolicy?.mode || "app_pays",
                      dailyCapGnot: val,
                    },
                  },
                  `Updated daily gas sponsorship cap to ${val.toFixed(2)} GNOT.`,
                  { action: "gas.updated", detail: `dailyCap=${val} GNOT` }
                );
                setGasCapModalOpen(false);
              }}
            >
              Save Cap
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Rotate API Secret */}
      <Dialog
        open={rotateModalOpen}
        onOpenChange={(v) => {
          setRotateModalOpen(v);
          setModalErr(null);
        }}
      >
        <DialogContent onClose={() => setRotateModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>Rotate App Secret</DialogTitle>
            <DialogDescription>
              Rotating your server secret immediately invalidates the previous secret for {app?.name || "this app"}.
            </DialogDescription>
          </DialogHeader>
          {modalErr && (
            <div role="alert" className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{modalErr}</span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busyAction === "rotate_secret"} onClick={() => setRotateModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busyAction === "rotate_secret"} onClick={handleRotateSecret}>
              {busyAction === "rotate_secret" && <Loader2 className="h-4 w-4 animate-spin" />}
              {busyAction === "rotate_secret" ? "Rotating..." : "Confirm Rotation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
