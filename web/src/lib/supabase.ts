import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ConsoleApp, ConsoleStore, PolicyRule } from "@/lib/store";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isCloudConfigured = Boolean(
  url && anonKey && !url.includes("your-project-ref") && !anonKey.includes("your-anon")
);

export const cloudClient: SupabaseClient | null = isCloudConfigured
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateSecureSecret(): { raw: string; prefix: string } {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const body = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const raw = `sig_sec_${body}`;
  return { raw, prefix: `${raw.slice(0, 14)}...${raw.slice(-4)}` };
}

export async function fetchCloudStore(userId: string): Promise<ConsoleStore | null> {
  if (!cloudClient) return null;

  const { data: appRows, error } = await cloudClient
    .from("signet_apps")
    .select("id, app_id, secret_prefix, name, brand_color, plan, login_methods, auto_wallet")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true });

  if (error || !appRows?.length) return null;

  const { data: polRows } = await cloudClient
    .from("signet_policies")
    .select("app_uuid, policy_id, name, max_per_tx_ugnot, allowance_ugnot, active")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });

  const apps: ConsoleApp[] = appRows.map((row) => {
    const policies: PolicyRule[] = (polRows || [])
      .filter((p) => p.app_uuid === row.id)
      .map((p) => ({
        id: p.policy_id,
        name: p.name,
        maxPerTx: Number(p.max_per_tx_ugnot) / 1e6,
        allowance: Number(p.allowance_ugnot) / 1e6,
        active: Boolean(p.active),
      }));

    return {
      dbId: row.id,
      id: row.app_id,
      secret: row.secret_prefix,
      name: row.name,
      color: row.brand_color,
      plan: row.plan,
      methods: row.login_methods || { passkey: true, email: true, wallet: true },
      autoWallet: Boolean(row.auto_wallet),
      policies,
    };
  });

  return { activeAppId: apps[0].id, apps };
}

export async function createCloudApp(
  userId: string,
  app: ConsoleApp,
  rawSecret: string
): Promise<{ dbId: string } | null> {
  if (!cloudClient) return null;
  const secretHash = await sha256Hex(rawSecret);
  const { data, error } = await cloudClient
    .from("signet_apps")
    .insert({
      owner_id: userId,
      app_id: app.id,
      secret_prefix: `${rawSecret.slice(0, 14)}...${rawSecret.slice(-4)}`,
      secret_hash: secretHash,
      name: app.name,
      brand_color: app.color,
      plan: app.plan,
      login_methods: app.methods,
      auto_wallet: app.autoWallet,
    })
    .select("id")
    .single();

  if (error || !data) return null;

  await cloudClient.from("signet_audit_logs").insert({
    app_uuid: data.id,
    owner_id: userId,
    action: "app.created",
    metadata: { app_id: app.id, name: app.name },
  });

  return { dbId: data.id };
}

export async function rotateCloudAppSecret(
  userId: string,
  dbId: string
): Promise<{ raw: string; prefix: string } | null> {
  const next = generateSecureSecret();
  if (!cloudClient) return next;

  const secretHash = await sha256Hex(next.raw);
  const { error } = await cloudClient
    .from("signet_apps")
    .update({ secret_prefix: next.prefix, secret_hash: secretHash })
    .eq("id", dbId)
    .eq("owner_id", userId);

  if (error) return null;

  await cloudClient.from("signet_audit_logs").insert({
    app_uuid: dbId,
    owner_id: userId,
    action: "secret.rotated",
    metadata: { prefix: next.prefix },
  });

  return next;
}

export async function updateCloudApp(userId: string, app: ConsoleApp): Promise<void> {
  if (!cloudClient || !app.dbId) return;
  await cloudClient
    .from("signet_apps")
    .update({
      name: app.name,
      brand_color: app.color,
      plan: app.plan,
      login_methods: app.methods,
      auto_wallet: app.autoWallet,
    })
    .eq("id", app.dbId)
    .eq("owner_id", userId);
}

export async function createCloudPolicy(
  userId: string,
  appDbId: string,
  policy: PolicyRule
): Promise<void> {
  if (!cloudClient || !appDbId) return;
  await cloudClient.from("signet_policies").insert({
    app_uuid: appDbId,
    owner_id: userId,
    policy_id: policy.id,
    name: policy.name,
    max_per_tx_ugnot: Math.round(policy.maxPerTx * 1e6),
    allowance_ugnot: Math.round(policy.allowance * 1e6),
    active: policy.active,
  });
  await cloudClient.from("signet_audit_logs").insert({
    app_uuid: appDbId,
    owner_id: userId,
    action: "policy.created",
    metadata: { policy_id: policy.id, name: policy.name },
  });
}

export async function toggleCloudPolicy(
  userId: string,
  policyId: string,
  active: boolean
): Promise<void> {
  if (!cloudClient) return;
  await cloudClient
    .from("signet_policies")
    .update({ active })
    .eq("policy_id", policyId)
    .eq("owner_id", userId);
}

export async function createCloudAgentKey(
  userId: string,
  appDbId: string,
  keyId: string,
  name: string,
  policyId: string | undefined,
  allowanceGnot: number
): Promise<void> {
  if (!cloudClient || !appDbId) return;
  await cloudClient.from("signet_agent_keys").insert({
    app_uuid: appDbId,
    owner_id: userId,
    key_id: keyId,
    name,
    policy_id: policyId || null,
    allowance_ugnot: Math.round(allowanceGnot * 1e6),
    status: "active",
  });
  await cloudClient.from("signet_audit_logs").insert({
    app_uuid: appDbId,
    owner_id: userId,
    action: "agent_key.created",
    metadata: { key_id: keyId, name },
  });
}
