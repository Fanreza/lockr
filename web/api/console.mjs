import {
  checkSameOrigin,
  dbRequest,
  generateSecureSecret,
  getAuthedUser,
  readJsonBody,
  sendJson,
  sha256Hex,
} from "./_lib.mjs";

export default async function handler(req, res) {
  const user = await getAuthedUser(req);
  if (!user) return sendJson(res, 401, { error: "Unauthorized" });

  if (req.method === "GET") {
    let appsRes = await dbRequest(
      user.token,
      `signet_apps?owner_id=eq.${user.id}&select=id,app_id,secret_prefix,name,brand_color,plan,login_methods,auto_wallet,allowed_origins,webhooks,gas_policy,account_ids&order=created_at.asc`
    );
    if (!appsRes.ok) {
      appsRes = await dbRequest(
        user.token,
        `signet_apps?owner_id=eq.${user.id}&select=id,app_id,secret_prefix,name,brand_color,plan,login_methods,auto_wallet&order=created_at.asc`
      );
    }
    if (!appsRes.ok) return sendJson(res, 502, { error: "Failed to load workspace" });

    const polRes = await dbRequest(
      user.token,
      `signet_policies?owner_id=eq.${user.id}&select=app_uuid,policy_id,name,max_per_tx_ugnot,allowance_ugnot,active&order=created_at.desc`
    );
    const polRows = polRes.ok && Array.isArray(polRes.data) ? polRes.data : [];

    const apps = (appsRes.data || []).map((row) => ({
      dbId: row.id,
      id: row.app_id,
      secret: row.secret_prefix,
      name: row.name,
      color: row.brand_color,
      plan: row.plan,
      methods: row.login_methods || { passkey: true, email: true, wallet: true },
      autoWallet: Boolean(row.auto_wallet),
      allowedOrigins: Array.isArray(row.allowed_origins) ? row.allowed_origins : [],
      webhooks: Array.isArray(row.webhooks) ? row.webhooks : [],
      gasPolicy: row.gas_policy || { enabled: true, mode: "app_pays", dailyCapGnot: 10 },
      accountIds: Array.isArray(row.account_ids) ? row.account_ids : [],
      policies: polRows
        .filter((p) => p.app_uuid === row.id)
        .map((p) => ({
          id: p.policy_id,
          name: p.name,
          maxPerTx: Number(p.max_per_tx_ugnot) / 1e6,
          allowance: Number(p.allowance_ugnot) / 1e6,
          active: Boolean(p.active),
        })),
    }));

    return sendJson(res, 200, { apps });
  }

  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!checkSameOrigin(req)) return sendJson(res, 403, { error: "Forbidden origin" });

  let body;
  try {
    body = await readJsonBody(req);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }

  const op = String(body.op || "");

  if (op === "create_app") {
    const sec = generateSecureSecret();
    const appId = String(body.appId || "");
    const name = String(body.name || "My App").slice(0, 80);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color || "")) ? body.color : "#0c0d10";
    const plan = ["developer", "core", "scale", "enterprise"].includes(body.plan) ? body.plan : "developer";

    const ins = await dbRequest(user.token, "signet_apps?select=id", {
      method: "POST",
      prefer: "return=representation",
      body: {
        owner_id: user.id,
        app_id: appId,
        secret_prefix: sec.prefix,
        secret_hash: sha256Hex(sec.raw),
        name,
        brand_color: color,
        plan,
        login_methods: body.methods || { passkey: true, email: true, wallet: true },
        auto_wallet: body.autoWallet !== false,
      },
    });
    if (!ins.ok || !ins.data?.[0]?.id) {
      return sendJson(res, 400, { error: "Could not create app" });
    }
    const dbId = ins.data[0].id;
    await dbRequest(user.token, "signet_audit_logs", {
      method: "POST",
      body: { app_uuid: dbId, owner_id: user.id, action: "app.created", metadata: { app_id: appId, name } },
    });
    return sendJson(res, 200, { dbId, secretRaw: sec.raw, secretPrefix: sec.prefix });
  }

  if (op === "update_app") {
    const dbId = String(body.dbId || "");
    if (!dbId) return sendJson(res, 400, { error: "Missing dbId" });
    const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color || "")) ? body.color : "#0c0d10";
    const plan = ["developer", "core", "scale", "enterprise"].includes(body.plan) ? body.plan : "developer";

    let upd = await dbRequest(user.token, `signet_apps?id=eq.${encodeURIComponent(dbId)}&owner_id=eq.${user.id}`, {
      method: "PATCH",
      body: {
        name: String(body.name || "App").slice(0, 80),
        brand_color: color,
        plan,
        login_methods: body.methods || { passkey: true, email: true, wallet: true },
        auto_wallet: Boolean(body.autoWallet),
        allowed_origins: Array.isArray(body.allowedOrigins) ? body.allowedOrigins : [],
        webhooks: Array.isArray(body.webhooks) ? body.webhooks : [],
        gas_policy: body.gasPolicy || { enabled: true, mode: "app_pays", dailyCapGnot: 10 },
        account_ids: Array.isArray(body.accountIds) ? body.accountIds : [],
      },
    });
    if (!upd.ok) {
      upd = await dbRequest(user.token, `signet_apps?id=eq.${encodeURIComponent(dbId)}&owner_id=eq.${user.id}`, {
        method: "PATCH",
        body: {
          name: String(body.name || "App").slice(0, 80),
          brand_color: color,
          plan,
          login_methods: body.methods || { passkey: true, email: true, wallet: true },
          auto_wallet: Boolean(body.autoWallet),
        },
      });
    }
    return sendJson(res, upd.ok ? 200 : 400, { ok: upd.ok });
  }

  if (op === "rotate_secret") {
    const dbId = String(body.dbId || "");
    if (!dbId) return sendJson(res, 400, { error: "Missing dbId" });
    const sec = generateSecureSecret();
    const upd = await dbRequest(user.token, `signet_apps?id=eq.${encodeURIComponent(dbId)}&owner_id=eq.${user.id}`, {
      method: "PATCH",
      body: { secret_prefix: sec.prefix, secret_hash: sha256Hex(sec.raw) },
    });
    if (!upd.ok) return sendJson(res, 400, { error: "Secret rotation failed" });
    await dbRequest(user.token, "signet_audit_logs", {
      method: "POST",
      body: { app_uuid: dbId, owner_id: user.id, action: "secret.rotated", metadata: { prefix: sec.prefix } },
    });
    return sendJson(res, 200, { secretRaw: sec.raw, secretPrefix: sec.prefix });
  }

  if (op === "create_policy") {
    const dbId = String(body.dbId || "");
    const p = body.policy || {};
    const ins = await dbRequest(user.token, "signet_policies", {
      method: "POST",
      body: {
        app_uuid: dbId,
        owner_id: user.id,
        policy_id: String(p.id || ""),
        name: String(p.name || "Policy").slice(0, 80),
        max_per_tx_ugnot: Math.max(0, Math.round(Number(p.maxPerTx || 0) * 1e6)),
        allowance_ugnot: Math.max(0, Math.round(Number(p.allowance || 0) * 1e6)),
        active: Boolean(p.active),
      },
    });
    if (ins.ok) {
      await dbRequest(user.token, "signet_audit_logs", {
        method: "POST",
        body: { app_uuid: dbId, owner_id: user.id, action: "policy.created", metadata: { policy_id: p.id } },
      });
    }
    return sendJson(res, ins.ok ? 200 : 400, { ok: ins.ok });
  }

  if (op === "toggle_policy") {
    const policyId = String(body.policyId || "");
    const upd = await dbRequest(
      user.token,
      `signet_policies?policy_id=eq.${encodeURIComponent(policyId)}&owner_id=eq.${user.id}`,
      { method: "PATCH", body: { active: Boolean(body.active) } }
    );
    return sendJson(res, upd.ok ? 200 : 400, { ok: upd.ok });
  }

  if (op === "create_agent_key") {
    const dbId = String(body.dbId || "");
    const ins = await dbRequest(user.token, "signet_agent_keys", {
      method: "POST",
      body: {
        app_uuid: dbId,
        owner_id: user.id,
        key_id: String(body.keyId || ""),
        name: String(body.name || "agent").slice(0, 80),
        policy_id: body.policyId || null,
        allowance_ugnot: Math.max(0, Math.round(Number(body.allowance || 0) * 1e6)),
        status: "active",
      },
    });
    if (ins.ok) {
      await dbRequest(user.token, "signet_audit_logs", {
        method: "POST",
        body: { app_uuid: dbId, owner_id: user.id, action: "agent_key.created", metadata: { key_id: body.keyId } },
      });
    }
    return sendJson(res, ins.ok ? 200 : 400, { ok: ins.ok });
  }

  return sendJson(res, 400, { error: "Unsupported operation" });
}
