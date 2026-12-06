export interface PolicyRule {
  id: string;
  name: string;
  maxPerTx: number;
  allowance: number;
  active: boolean;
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
}

export interface ConsoleStore {
  activeAppId: string;
  apps: ConsoleApp[];
}

export const STORAGE_KEY = "signet_console_v1";

export const randId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;

export function loadConsoleStore(): ConsoleStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ConsoleStore;
      if (parsed?.apps?.length) return parsed;
    }
  } catch {
    // ignore storage parse error
  }
  return {
    activeAppId: "sig_live_acme01",
    apps: [
      {
        id: "sig_live_acme01",
        secret: "sig_sec_9f2a8b14c7e1",
        name: "Acme App",
        color: "#0c0d10",
        plan: "developer",
        methods: { passkey: true, email: true, wallet: true },
        autoWallet: true,
        policies: [
          { id: "pol_game_1", name: "1-Click Game Session", maxPerTx: 0.5, allowance: 5.0, active: true },
          { id: "pol_agent_1", name: "AI Agent Guardrail", maxPerTx: 1.0, allowance: 10.0, active: true },
        ],
      },
    ],
  };
}

export function saveConsoleStore(store: ConsoleStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota error
  }
}

export function getActiveApp(store: ConsoleStore): ConsoleApp {
  return store.apps.find((a) => a.id === store.activeAppId) || store.apps[0];
}

// Live RPC client for the interactive Demo Wallet App
const RPC = "https://rpc.latest.testnets.gno.land";
export const VAULT_PATH = "gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v4/vault";

const enc = new TextEncoder();
const dec = new TextDecoder();

export const toHex = (buf: ArrayBuffer | Uint8Array): string =>
  Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

export async function qeval<T = unknown>(expr: string): Promise<T> {
  const dataHex = "0x" + toHex(enc.encode(`${VAULT_PATH}.${expr}`));
  const res = await fetch(`${RPC}/abci_query?path=%22vm/qeval%22&data=${dataHex}`);
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const j = await res.json();
  const b64: string = j?.result?.response?.ResponseBase?.Data || "";
  if (!b64) throw new Error("Empty response");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const raw = dec.decode(bytes).trim();
  const m = raw.match(/^\((".*")\s+string\)$/s);
  return JSON.parse(m ? JSON.parse(m[1]) : raw) as T;
}

export interface LiveAccount {
  id: string;
  balanceUgnot: number;
  guardianCount?: number;
  guardians?: string[];
  audit?: Array<{ action: string; detail: string; height: number }>;
  history?: Array<{ action: string; detail: string; block: number }>;
}
