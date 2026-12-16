const BROADCAST_TX_COMMIT = "broadcast_tx_commit";
let gnoClientMod = null;
async function loadGnoClient() {
  if (!gnoClientMod) {
    gnoClientMod = await import("./_gno-client.mjs");
  }
  return gnoClientMod;
}

const CHAIN_ID = process.env.LOCKR_CHAIN_ID || "gnoland-1";
const RPC_URL = process.env.LOCKR_RPC_URL || "https://rpc.gno.land:443";
const NAMESPACE = process.env.LOCKR_NAMESPACE || "g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x";
const VAULT_PATH = process.env.LOCKR_VAULT_PATH || `gno.land/r/${NAMESPACE}/lockr/v4/vault`;
const TOKEN_PATH = process.env.LOCKR_TOKEN_PATH || `gno.land/r/${NAMESPACE}/lockr/v2/lkr_token`;
const rawGnowebBase = (
  process.env.LOCKR_GNOWEB_BASE ||
  (CHAIN_ID === "gnoland-1"
    ? `https://gno.land/r/${NAMESPACE}/lockr/v4/vault`
    : `https://onyx.testnets.gno.land/r/${NAMESPACE}/lockr/v3/vault`)
).replace(/\/+$/, "");
const GNOWEB_BASE = rawGnowebBase.includes("/r/")
  ? rawGnowebBase
  : `${rawGnowebBase}/${VAULT_PATH.replace(/^gno\.land\//, "")}`;
const SPONSOR_UGNOT = Math.max(0, Number(process.env.LOCKR_SPONSOR_UGNOT ?? "500000") || 0);
const DAILY_CREATE_LIMIT = Math.max(1, Number(process.env.LOCKR_DAILY_CREATE_LIMIT ?? "50") || 50);
const RATE_LIMIT_PER_MIN = Math.max(
  1,
  Number(process.env.LOCKR_RATE_LIMIT_PER_MIN ?? (CHAIN_ID === "dev" ? "60" : "12")) || 12
);

// In-memory per-IP rate limiter + daily create cap for mainnet gas protection
const ipHits = new Map();
const dailyCreates = { day: "", count: 0 };

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function checkRateLimit(req) {
  const ip =
    String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "anon")
      .split(",")[0]
      .trim();
  const now = Date.now();
  const list = (ipHits.get(ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= RATE_LIMIT_PER_MIN) return false;
  list.push(now);
  ipHits.set(ip, list);
  return true;
}

async function queryVaultAccount(accountId) {
  try {
    const expr = `${VAULT_PATH}.GetAccountJSON(${JSON.stringify(accountId)})`;
    const hex = "0x" + Buffer.from(expr, "utf8").toString("hex");
    const r = await fetch(`${RPC_URL}/abci_query?path=%22vm/qeval%22&data=${hex}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const b64 = j?.result?.response?.ResponseBase?.Data || "";
    if (!b64) return null;
    const raw = Buffer.from(b64, "base64").toString("utf8").trim();
    const m = raw.match(/^\(([\s\S]*)\s+string\)$/);
    const str = m ? JSON.parse(m[1]) : raw;
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function checkAndIncrementDailyCreate() {
  const day = todayKey();
  if (dailyCreates.day !== day) {
    dailyCreates.day = day;
    dailyCreates.count = 0;
  }
  if (dailyCreates.count >= DAILY_CREATE_LIMIT) return false;
  dailyCreates.count += 1;
  return true;
}

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

async function getRelayerWallet() {
  const hex = (process.env.LOCKR_RELAYER_PRIVKEY || "").trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  const { GnoJSONRPCProvider, GnoWallet } = await loadGnoClient();
  const privBytes = Uint8Array.from(Buffer.from(hex, "hex"));
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const wallet = await GnoWallet.fromPrivateKey(privBytes, { addressPrefix: "g" });
  wallet.connect(provider);
  return wallet;
}

function extractTxError(res) {
  const cErr = res?.check_tx?.ResponseBase?.Error;
  const dErr = res?.deliver_tx?.ResponseBase?.Error;
  if (!cErr && !dErr) return null;
  const log = res?.deliver_tx?.ResponseBase?.Log || res?.check_tx?.ResponseBase?.Log || "";
  return log || JSON.stringify(dErr || cErr);
}

function hasWebAuthnFields(body) {
  const authDataHex = String(body.authDataHex || "").trim();
  const clientDataJSON = String(body.clientDataJSON || "");
  const sigHex = String(body.sigHex || "").trim();
  if (!/^(0x)?[0-9a-fA-F]{74,}$/.test(authDataHex)) return null;
  if (!clientDataJSON.includes("webauthn.get")) return null;
  if (!/^(0x)?[0-9a-fA-F]{64,}$/.test(sigHex)) return null;
  return { authDataHex: authDataHex.replace(/^0x/i, ""), clientDataJSON, sigHex: sigHex.replace(/^0x/i, "") };
}

function isValidGnoAddr(s) {
  return /^g1[a-z0-9]{38}$/.test(String(s || "").trim());
}

async function broadcastCall(wallet, fn, args, { sendUgnot = 0, gasWanted = 900_000_000n, maxSpendUgnot = 5_000_000 } = {}) {
  const funds = sendUgnot > 0 ? new Map([["ugnot", sendUgnot]]) : undefined;
  const txRes = await wallet.callMethod(
    VAULT_PATH,
    fn,
    args,
    BROADCAST_TX_COMMIT,
    funds,
    new Map([["ugnot", maxSpendUgnot]]),
    { gas_wanted: gasWanted, gas_fee: "1000000ugnot" }
  );
  const txErr = extractTxError(txRes);
  if (txErr) return { error: txErr };
  return {
    txHash: txRes?.hash,
    height: txRes?.height,
    gasUsed: txRes?.deliver_tx?.GasUsed,
  };
}

function setCors(req, res) {
  const origin = String(req.headers?.origin || "");
  if (
    origin &&
    (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      /^https:\/\/[a-z0-9.-]+\.vercel\.app$/i.test(origin) ||
      /^https:\/\/([a-z0-9-]+\.)?aethereal\.top$/i.test(origin))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  }
}

async function resolveAuthoritativeAppConfig(clientConfig) {
  if (!clientConfig) return null;
  const appId = String(clientConfig.appId || "").trim();
  const dbUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const dbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (appId && dbUrl && dbKey) {
    try {
      const res = await fetch(
        `${dbUrl}/rest/v1/signet_apps?id=eq.${encodeURIComponent(appId)}&select=id,allowed_origins,gas_policy`,
        {
          headers: { apikey: dbKey, Authorization: `Bearer ${dbKey}` },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows[0]) {
          const row = rows[0];
          return {
            appId: row.id,
            gasEnabled: row.gas_policy?.enabled ?? clientConfig.gasEnabled ?? true,
            allowedOrigins: Array.isArray(row.allowed_origins)
              ? row.allowed_origins
              : clientConfig.allowedOrigins || [],
          };
        }
      }
    } catch {
      // Fall back to client config if DB is unreachable or migration columns are not yet applied
    }
  }
  return clientConfig;
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  const configured = /^[0-9a-fA-F]{64}$/.test(
    (process.env.LOCKR_RELAYER_PRIVKEY || "").trim().replace(/^0x/i, "")
  );

  if (req.method === "GET") {
    return json(res, 200, {
      configured,
      chainId: CHAIN_ID,
      rpcUrl: RPC_URL,
      vaultPath: VAULT_PATH,
      tokenPath: TOKEN_PATH,
      gnowebUrl: GNOWEB_BASE,
      sponsorUgnot: SPONSOR_UGNOT,
      dailyCreateLimit: DAILY_CREATE_LIMIT,
    });
  }

  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  if (!configured) {
    return json(res, 503, { error: "Gasless relayer is not configured on this deployment." });
  }

  if (!checkRateLimit(req)) {
    return json(res, 429, { error: "Rate limit exceeded. Please wait a minute and retry." });
  }

  try {
    const body = await readBody(req);
    const action = String(body.action || "");
    const accountId = String(body.accountId || "").trim().toLowerCase();
    const rawAppConfig = body.appConfig && typeof body.appConfig === "object" ? body.appConfig : null;
    const appConfig = await resolveAuthoritativeAppConfig(rawAppConfig);

    if (appConfig) {
      if (appConfig.gasEnabled === false) {
        return json(res, 403, { error: "Gas sponsorship is disabled for this app in Lockr Console." });
      }
      if (Array.isArray(appConfig.allowedOrigins) && appConfig.allowedOrigins.length > 0) {
        const reqOrigin = String(req.headers?.origin || body.origin || "").trim();
        if (reqOrigin && !appConfig.allowedOrigins.includes(reqOrigin)) {
          return json(res, 403, {
            error: `Origin "${reqOrigin}" is not permitted by this app's Allowed Origins allowlist.`,
          });
        }
      }
    }
    if (!/^[a-z0-9_-]{3,32}$/.test(accountId)) {
      return json(res, 400, { error: "accountId must be 3-32 lowercase alphanumeric/hyphen/underscore chars." });
    }

    if (action === "create_account") {
      const rpId = String(body.rpId || "").trim();
      const origin = String(body.origin || "").trim();
      const pubKeyHex = String(body.pubKeyHex || "").trim().replace(/^0x/i, "");
      if (!rpId || !origin || !/^([0-9a-fA-F]{66}|[0-9a-fA-F]{130})$/.test(pubKeyHex)) {
        return json(res, 400, { error: "Invalid rpId, origin, or P-256 public key hex." });
      }
      if (!checkAndIncrementDailyCreate()) {
        return json(res, 429, { error: "Daily sponsored account creation limit reached." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const existingAcct = await queryVaultAccount(accountId);
      if (existingAcct) {
        return json(res, 400, { error: `account already exists: ${accountId}` });
      }

      const createOut = await broadcastCall(
        wallet,
        "CreateAccount",
        [accountId, rpId, origin, "-7", pubKeyHex, "true"],
        { sendUgnot: SPONSOR_UGNOT, maxSpendUgnot: 10_000_000 }
      );
      if (createOut.error) return json(res, 400, { error: createOut.error });

      let lkrTxHash = null;
      if (process.env.LOCKR_DISABLE_LKR_FAUCET !== "true") {
        try {
          const lkrOut = await broadcastCall(wallet, "FaucetLKRToAccount", [accountId, "100000000"], {
            gasWanted: 50_000_000n,
          });
          if (!lkrOut.error) lkrTxHash = lkrOut.txHash || null;
        } catch {
          // non-fatal if secondary faucet fails
        }
      }

      return json(res, 200, {
        ok: true,
        action,
        accountId,
        ...createOut,
        lkrTxHash,
        gnowebUrl: `${GNOWEB_BASE}:${accountId}`,
      });
    }

    if (action === "transfer_gnot" || action === "transfer_lkr") {
      const to = String(body.to || "").trim();
      const amount = String(body.amount || "").trim();
      const memo = String(body.memo || "lockr-gasless").slice(0, 64);
      const wa = hasWebAuthnFields(body);
      if (!isValidGnoAddr(to) || !/^\d+$/.test(amount) || Number(amount) <= 0 || !wa) {
        return json(res, 400, { error: "Missing or invalid signed transfer fields." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      if (action === "transfer_gnot") {
        const acct = await queryVaultAccount(accountId);
        if (acct && Number(amount) > Number(acct.balanceUgnot || 0)) {
          return json(res, 400, { error: "insufficient balance for transfer" });
        }
      }

      const fn = action === "transfer_lkr" ? "ExecuteLKRTransfer" : "ExecuteTransfer";
      const out = await broadcastCall(wallet, fn, [
        accountId,
        to,
        amount,
        memo,
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "batch_transfer") {
      const recipientsCSV = String(body.recipientsCSV || "").trim();
      const amountsCSV = String(body.amountsCSV || "").trim();
      const memo = String(body.memo || "lockr-batch").slice(0, 64);
      const wa = hasWebAuthnFields(body);
      const recips = recipientsCSV.split(",").map((s) => s.trim()).filter(Boolean);
      const amts = amountsCSV.split(",").map((s) => s.trim()).filter(Boolean);
      if (
        !recips.length ||
        recips.length > 10 ||
        recips.length !== amts.length ||
        !recips.every(isValidGnoAddr) ||
        !amts.every((a) => /^\d+$/.test(a) && Number(a) > 0) ||
        !wa
      ) {
        return json(res, 400, { error: "Invalid batch transfer recipients, amounts, or WebAuthn signature." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const out = await broadcastCall(wallet, "ExecuteBatchTransfer", [
        accountId,
        recips.join(","),
        amts.join(","),
        memo,
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "add_session") {
      const keyId = String(body.keyId || "").trim().toLowerCase();
      const edPubHex = String(body.edPubHex || "").trim().replace(/^0x/i, "");
      const maxPerTx = String(body.maxPerTx || "").trim();
      const allowance = String(body.allowance || "").trim();
      const expiryHeight = String(body.expiryHeight || "").trim();
      const wa = hasWebAuthnFields(body);
      if (
        !/^[a-z0-9_-]{3,32}$/.test(keyId) ||
        !/^[0-9a-fA-F]{64}$/.test(edPubHex) ||
        !/^\d+$/.test(maxPerTx) ||
        !/^\d+$/.test(allowance) ||
        !/^\d+$/.test(expiryHeight) ||
        !wa
      ) {
        return json(res, 400, { error: "Invalid AddSessionKey parameters or WebAuthn signature." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const out = await broadcastCall(wallet, "AddSessionKey", [
        accountId,
        keyId,
        edPubHex,
        maxPerTx,
        allowance,
        expiryHeight,
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "session_transfer") {
      const keyId = String(body.keyId || "").trim().toLowerCase();
      const to = String(body.to || "").trim();
      const amount = String(body.amount || "").trim();
      const memo = String(body.memo || "session-tx").slice(0, 64);
      const edSigHex = String(body.edSigHex || "").trim().replace(/^0x/i, "");
      if (
        !/^[a-z0-9_-]{3,32}$/.test(keyId) ||
        !isValidGnoAddr(to) ||
        !/^\d+$/.test(amount) ||
        Number(amount) <= 0 ||
        !/^[0-9a-fA-F]{128}$/.test(edSigHex)
      ) {
        return json(res, 400, { error: "Invalid Ed25519 session transfer parameters." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const acct = await queryVaultAccount(accountId);
      if (acct && Array.isArray(acct.sessions)) {
        const sk = acct.sessions.find((s) => s.keyId === keyId && !s.revoked);
        if (sk) {
          if (Number(amount) > Number(sk.maxPerTx || 0)) {
            return json(res, 400, { error: "amount exceeds max per transaction for session key" });
          }
          if (Number(sk.spent || 0) + Number(amount) > Number(sk.allowance || 0)) {
            return json(res, 400, { error: "amount exceeds remaining session allowance" });
          }
        }
      }

      const out = await broadcastCall(
        wallet,
        "ExecuteSessionTransfer",
        [accountId, keyId, to, amount, memo, edSigHex],
        { gasWanted: 50_000_000n }
      );
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "revoke_session") {
      const keyId = String(body.keyId || "").trim().toLowerCase();
      const wa = hasWebAuthnFields(body);
      if (!/^[a-z0-9_-]{3,32}$/.test(keyId) || !wa) {
        return json(res, 400, { error: "Invalid RevokeSessionKey parameters or WebAuthn signature." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const out = await broadcastCall(wallet, "RevokeSessionKey", [
        accountId,
        keyId,
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "configure_guardians") {
      const guardiansCSV = String(body.guardiansCSV || "").trim();
      const list = guardiansCSV.split(",").map((s) => s.trim()).filter(Boolean);
      const wa = hasWebAuthnFields(body);
      if (list.length < 2 || list.length > 5 || !list.every(isValidGnoAddr) || new Set(list).size !== list.length || !wa) {
        return json(res, 400, { error: "Provide 2 to 5 unique valid g1... guardian addresses." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const out = await broadcastCall(wallet, "ConfigureGuardians", [
        accountId,
        list.join(","),
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    if (action === "authorize_action") {
      const actionScope = String(body.actionScope || "").trim();
      const payloadHex = String(body.payloadHex || "").trim();
      const wa = hasWebAuthnFields(body);
      if (!actionScope || actionScope.length > 64 || !payloadHex || payloadHex.length > 128 || !wa) {
        return json(res, 400, { error: "Invalid AuthorizeAction scope, payload, or WebAuthn signature." });
      }
      const wallet = await getRelayerWallet();
      if (!wallet) return json(res, 503, { error: "Relayer wallet unavailable." });

      const out = await broadcastCall(wallet, "AuthorizeAction", [
        accountId,
        actionScope,
        payloadHex,
        wa.authDataHex,
        wa.clientDataJSON,
        wa.sigHex,
      ]);
      if (out.error) return json(res, 400, { error: out.error });
      return json(res, 200, { ok: true, action, accountId, ...out, gnowebUrl: `${GNOWEB_BASE}:${accountId}` });
    }

    return json(res, 400, { error: `Unsupported relay action: ${action}` });
  } catch (err) {
    return json(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
}
