import type { ConsoleApp, ConsoleStore, PolicyRule } from "@/lib/store";

export interface AuthState {
  configured: boolean;
  user: { id: string; email: string } | null;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function getAuthSession(): Promise<AuthState> {
  try {
    const r = await apiJson<AuthState>("/api/auth", { method: "GET" });
    return r.ok ? r.data : { configured: false, user: null };
  } catch {
    return { configured: false, user: null };
  }
}

export async function signUpEmail(email: string, password: string) {
  return apiJson<{ user?: { id: string; email: string } | null; message?: string; error?: string }>(
    "/api/auth",
    { method: "POST", body: JSON.stringify({ action: "signup", email, password }) }
  );
}

export async function signInEmail(email: string, password: string) {
  return apiJson<{ user?: { id: string; email: string } | null; error?: string }>("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "signin", email, password }),
  });
}

export async function signOutApi() {
  return apiJson<{ ok: boolean }>("/api/auth", {
    method: "POST",
    body: JSON.stringify({ action: "signout" }),
  });
}

export async function fetchWorkspace(): Promise<ConsoleStore | null> {
  const r = await apiJson<{ apps?: ConsoleApp[] }>("/api/console", { method: "GET" });
  if (!r.ok || !r.data.apps?.length) return null;
  return { activeAppId: r.data.apps[0].id, apps: r.data.apps };
}

export async function createWorkspaceApp(app: ConsoleApp) {
  const r = await apiJson<{ dbId?: string; secretRaw?: string; secretPrefix?: string; error?: string }>(
    "/api/console",
    {
      method: "POST",
      body: JSON.stringify({
        op: "create_app",
        appId: app.id,
        name: app.name,
        color: app.color,
        plan: app.plan,
        methods: app.methods,
        autoWallet: app.autoWallet,
      }),
    }
  );
  return r.ok ? r.data : null;
}

export async function updateWorkspaceApp(app: ConsoleApp) {
  if (!app.dbId) return;
  await apiJson("/api/console", {
    method: "POST",
    body: JSON.stringify({
      op: "update_app",
      dbId: app.dbId,
      name: app.name,
      color: app.color,
      plan: app.plan,
      methods: app.methods,
      autoWallet: app.autoWallet,
      allowedOrigins: app.allowedOrigins || [],
      webhooks: app.webhooks || [],
      gasPolicy: app.gasPolicy,
      accountIds: app.accountIds || [],
    }),
  });
}

export async function rotateWorkspaceSecret(dbId: string) {
  const r = await apiJson<{ secretRaw?: string; secretPrefix?: string }>("/api/console", {
    method: "POST",
    body: JSON.stringify({ op: "rotate_secret", dbId }),
  });
  return r.ok && r.data.secretRaw && r.data.secretPrefix
    ? { raw: r.data.secretRaw, prefix: r.data.secretPrefix }
    : null;
}

export async function createWorkspacePolicy(dbId: string, policy: PolicyRule) {
  await apiJson("/api/console", {
    method: "POST",
    body: JSON.stringify({ op: "create_policy", dbId, policy }),
  });
}

export async function toggleWorkspacePolicy(policyId: string, active: boolean) {
  await apiJson("/api/console", {
    method: "POST",
    body: JSON.stringify({ op: "toggle_policy", policyId, active }),
  });
}

export async function createWorkspaceAgentKey(
  dbId: string,
  keyId: string,
  name: string,
  policyId: string | undefined,
  allowance: number
) {
  await apiJson("/api/console", {
    method: "POST",
    body: JSON.stringify({ op: "create_agent_key", dbId, keyId, name, policyId, allowance }),
  });
}

export function generateLocalSecret(): { raw: string; prefix: string } {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const body = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const raw = `lk_sk_${body}`;
  return { raw, prefix: `${raw.slice(0, 14)}...${raw.slice(-4)}` };
}
