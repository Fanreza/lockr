export interface PolicyRule {
  id: string;
  name: string;
  maxPerTx: number;
  allowance: number;
  active: boolean;
  defaultAction?: "deny" | "allow";
  allowedRecipients?: string[];
  blockedRecipients?: string[];
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  secret: string;
  events: string[];
  active: boolean;
  lastStatus?: string;
}

export interface GasPolicyConfig {
  enabled: boolean;
  mode: "app_pays" | "user_pays";
  dailyCapGnot: number;
}

export interface ConsoleAuditEvent {
  id: string;
  time: string;
  action: string;
  detail: string;
  actor: string;
}

export interface ConsoleApp {
  dbId?: string;
  id: string;
  secret: string;
  name: string;
  color: string;
  plan: "developer" | "core" | "scale";
  methods: {
    passkey: boolean;
    email: boolean;
    wallet: boolean;
  };
  autoWallet: boolean;
  policies: PolicyRule[];
  accountIds?: string[];
  allowedOrigins?: string[];
  webhooks?: WebhookEndpoint[];
  gasPolicy?: GasPolicyConfig;
  auditLogs?: ConsoleAuditEvent[];
}

export interface ConsoleStore {
  activeAppId: string;
  apps: ConsoleApp[];
}

export const STORAGE_KEY = "lockr_console_v1";

export const randId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;

export function loadConsoleStore(): ConsoleStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ConsoleStore;
      if (parsed && Array.isArray(parsed.apps)) return parsed;
    }
  } catch {
    // ignore storage parse error
  }
  return {
    activeAppId: "",
    apps: [],
  };
}

export function saveConsoleStore(store: ConsoleStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota error
  }
}

export function getActiveApp(store: ConsoleStore): ConsoleApp | null {
  if (!store.apps.length) return null;
  return store.apps.find((a) => a.id === store.activeAppId) || store.apps[0];
}

// Env-driven RPC client for Lockr on Gno.land (gnoland-1 Mainnet default)
export const RPC =
  (import.meta.env.VITE_GNO_RPC as string | undefined) || "https://rpc.gno.land:443";
export const CHAIN_ID =
  (import.meta.env.VITE_GNO_CHAIN_ID as string | undefined) || "gnoland-1";
export const VAULT_PATH =
  (import.meta.env.VITE_VAULT_PATH as string | undefined) ||
  "gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v4/vault";
const rawGnoweb = (
  (import.meta.env.VITE_GNOWEB_URL as string | undefined) || "https://gno.land"
).replace(/\/+$/, "");
export const GNOWEB_VAULT_URL = rawGnoweb.includes("/r/")
  ? rawGnoweb
  : `${rawGnoweb}/${VAULT_PATH.replace(/^gno\.land\//, "")}`;

function getRpcCandidates(): string[] {
  const base = RPC.replace(/\/+$/, "");
  if (
    base.includes("127.0.0.1") ||
    base.includes("localhost") ||
    (base.includes("rpc.gno.land") && !base.includes("testnets"))
  ) {
    return [base];
  }
  return Array.from(
    new Set([
      base,
      "https://rpc.onyx.testnets.gno.land",
      "https://gnoland-testnet-rpc.itrocket.net",
      "https://gno.rpc.testnet.cumulo.me",
    ])
  );
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export const toHex = (buf: ArrayBuffer | Uint8Array): string =>
  Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

export async function fetchChainHeight(): Promise<number> {
  for (const rpc of getRpcCandidates()) {
    try {
      const res = await fetch(`${rpc}/status`, { signal: AbortSignal.timeout(8_000) });
      if (!res.ok) continue;
      const j = await res.json();
      const h = Number(j?.result?.sync_info?.latest_block_height || 0);
      if (Number.isFinite(h) && h > 0) return h;
    } catch {
      // try next RPC
    }
  }
  return 1000;
}

export async function qevalRaw(expr: string): Promise<string> {
  const dataHex = "0x" + toHex(enc.encode(`${VAULT_PATH}.${expr}`));
  let lastErr: unknown = null;
  for (const rpc of getRpcCandidates()) {
    try {
      const res = await fetch(`${rpc}/abci_query?path=%22vm/qeval%22&data=${dataHex}`, {
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        lastErr = new Error(`RPC HTTP ${res.status}`);
        continue;
      }
      const j = await res.json();
      const resp = j?.result?.response;
      if (resp?.ResponseBase?.Error) {
        throw new Error(resp?.ResponseBase?.Log || "Realm query failed");
      }
      const b64: string = resp?.ResponseBase?.Data || "";
      if (!b64) throw new Error("Empty response");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return dec.decode(bytes).trim();
    } catch (err) {
      if (err instanceof Error && (err.message.includes("Realm query failed") || err.message.includes("Empty response"))) {
        throw err;
      }
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("All Gno RPC endpoints failed");
}

export async function qeval<T = unknown>(expr: string): Promise<T> {
  const raw = await qevalRaw(expr);
  const m = raw.match(/^\((".*")\s+string\)$/s);
  return JSON.parse(m ? JSON.parse(m[1]) : raw) as T;
}

export async function qevalInt64(expr: string): Promise<number> {
  const raw = await qevalRaw(expr);
  const m = raw.match(/^\((-?\d+)\s+int64\)$/);
  return m ? Number(m[1]) : 0;
}

export async function qevalString(expr: string): Promise<string> {
  const raw = await qevalRaw(expr);
  const m = raw.match(/^\((".*")\s+string\)$/s);
  return m ? JSON.parse(m[1]) : raw;
}

export interface LiveStats {
  accounts: number;
  transactions: number;
  totalVolumeUgnot: number;
}

export interface LiveSession {
  keyId: string;
  maxPerTx: number;
  allowance: number;
  spent: number;
  expiryHeight: number;
  nonce: number;
  revoked: boolean;
}

export interface LiveAccount {
  id: string;
  alg?: number;
  rpId?: string;
  balanceUgnot: number;
  nonce?: number;
  lastSignCount?: number;
  guardianCount?: number;
  guardians?: string[];
  sessionCount?: number;
  sessions?: LiveSession[];
  audit?: Array<{ action: string; detail: string; height: number; signer?: string }>;
  history?: Array<{ action: string; detail: string; block: number }>;
}
