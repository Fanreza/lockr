export const DEFAULT_CONFIG = {
  rpcUrl: process.env.LOCKR_RPC_URL || "https://gnoland-testnet-rpc.itrocket.net",
  chainId: process.env.LOCKR_CHAIN_ID || "onyx-1",
  vaultPath:
    process.env.LOCKR_VAULT_PATH ||
    "gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault",
  gnowebUrl: process.env.LOCKR_GNOWEB_URL || "https://onyx.testnets.gno.land",
};

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function strToHex(str) {
  return bytesToHex(utf8Encoder.encode(str));
}

function base64ToUtf8(b64) {
  if (!b64) return "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return utf8Decoder.decode(bytes);
}

function unquote(raw) {
  const t = raw.trim();
  const m = t.match(/^\(([\s\S]*)\s+string\)$/);
  const inner = m ? m[1].trim() : t;
  if (inner.startsWith('"') && inner.endsWith('"')) {
    try {
      return JSON.parse(inner);
    } catch {
      return inner.slice(1, -1);
    }
  }
  return inner;
}

const P256_SPKI_PREFIX_HEX = "3059301306072a8648ce3d020106082a8648ce3d03010703420004";

/**
 * Extracts the 65-byte uncompressed SEC1 NIST P-256 public key (0x04 || X || Y)
 * from a browser WebAuthn `response.getPublicKey()` SPKI DER buffer (91 bytes)
 * or raw 65-byte uncompressed SEC1 buffer.
 */
export function extractP256PublicKeyFromSPKI(spkiInput) {
  const bytes = spkiInput instanceof Uint8Array ? spkiInput : new Uint8Array(spkiInput);
  if (bytes.length === 91) {
    const prefixHex = bytesToHex(bytes.slice(0, 27));
    if (prefixHex !== P256_SPKI_PREFIX_HEX) {
      throw new Error("Invalid NIST P-256 SPKI DER header (expected id-ecPublicKey / prime256v1 OID)");
    }
    return bytesToHex(bytes.slice(26));
  }
  if (bytes.length === 65 && bytes[0] === 0x04) {
    return bytesToHex(bytes);
  }
  throw new Error("Expected 91-byte P-256 SPKI DER or 65-byte uncompressed SEC1 key");
}

/**
 * Builds an Adena wallet `/vm.m_call` message ready for `window.adena.DoContract(...)`.
 */
export function buildAdenaContractMessage({
  caller,
  func,
  args = [],
  send = "",
  vaultPath = DEFAULT_CONFIG.vaultPath,
}) {
  return {
    type: "/vm.m_call",
    value: {
      caller,
      send,
      pkg_path: vaultPath,
      func,
      args: args.map((a) => String(a)),
    },
  };
}

/**
 * Builds a reproducible `gnokey maketx call` CLI argument array for relayers.
 */
export function buildGnokeyCallArgs({
  func,
  args = [],
  send = "",
  gasWanted = "900000000",
  gasFee = "1000000ugnot",
  keyName = "relayer",
  config = DEFAULT_CONFIG,
}) {
  const out = [
    "maketx",
    "call",
    "-pkgpath",
    config.vaultPath,
    "-func",
    func,
  ];
  for (const a of args) {
    out.push(`-args=${String(a)}`);
  }
  if (send) {
    out.push("-send", send);
  }
  out.push(
    "-gas-fee",
    gasFee,
    "-gas-wanted",
    String(gasWanted),
    "-broadcast",
    "-chainid",
    config.chainId || DEFAULT_CONFIG.chainId,
    "-remote",
    config.rpcUrl || DEFAULT_CONFIG.rpcUrl,
    keyName
  );
  return out;
}

/**
 * Shell-quotes a gnokey CLI argument array safely (handles JSON quotes and spaces).
 */
export function formatShellCommand(bin, args) {
  return [
    bin,
    ...args.map((a) => (/^[a-zA-Z0-9_./:=+-]+$/.test(a) ? a : `'${String(a).replace(/'/g, `'\\''`)}'`)),
  ].join(" ");
}

export class LockrClient {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async abciQuery(path, dataStr) {
    const url = `${this.config.rpcUrl}/abci_query?path="${encodeURIComponent(path)}"&data=0x${strToHex(dataStr)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const payload = await res.json();
    const resp = payload?.result?.response;
    if (!resp || resp.ResponseBase?.Error) {
      throw new Error(resp?.ResponseBase?.Log || "GnoVM ABCI query error");
    }
    const b64 = resp.ResponseBase?.Data || resp.Value || "";
    return base64ToUtf8(b64);
  }

  async qeval(expr) {
    return unquote(await this.abciQuery("vm/qeval", `${this.config.vaultPath}.${expr}`));
  }

  async getDomainPrefix() {
    return this.qeval("GetDomainPrefix()");
  }

  async getStats() {
    return JSON.parse(await this.qeval("GetStatsJSON()"));
  }

  async listAccounts() {
    return JSON.parse(await this.qeval("ListAccountsJSON()"));
  }

  async listAccountsPaginated(offset = 0, limit = 50) {
    return JSON.parse(await this.qeval(`ListAccountsPaginatedJSON(${Number(offset)},${Number(limit)})`));
  }

  async getAccount(accountId) {
    return JSON.parse(await this.qeval(`GetAccountJSON(${JSON.stringify(accountId)})`));
  }

  async computeTransferChallenge(accountId, toAddr, amountUgnot, memo = "") {
    return this.qeval(
      `ComputeTransferChallengeHex(${JSON.stringify(accountId)},${JSON.stringify(toAddr)},${Number(amountUgnot)},${JSON.stringify(memo)})`
    );
  }

  async computeBatchTransferChallenge(accountId, recipientsCSV, amountsCSV, memo = "") {
    return this.qeval(
      `ComputeBatchTransferChallengeHex(${JSON.stringify(accountId)},${JSON.stringify(recipientsCSV)},${JSON.stringify(amountsCSV)},${JSON.stringify(memo)})`
    );
  }

  async computeSessionAddChallenge(accountId, keyId, edPubHex, maxPerTx, allowance, expiryHeight) {
    return this.qeval(
      `ComputeSessionAddChallengeHex(${JSON.stringify(accountId)},${JSON.stringify(keyId)},${JSON.stringify(edPubHex)},${Number(maxPerTx)},${Number(allowance)},${Number(expiryHeight)})`
    );
  }

  async computeSessionRevokeChallenge(accountId, keyId) {
    return this.qeval(
      `ComputeSessionRevokeChallengeHex(${JSON.stringify(accountId)},${JSON.stringify(keyId)})`
    );
  }

  async computeGuardiansChallenge(accountId, guardiansCSV) {
    return this.qeval(
      `ComputeGuardiansChallengeHex(${JSON.stringify(accountId)},${JSON.stringify(guardiansCSV)})`
    );
  }

  async computeCancelRecoveryChallenge(accountId) {
    return this.qeval(`ComputeCancelRecoveryChallengeHex(${JSON.stringify(accountId)})`);
  }

  async renderVault(path = "") {
    return this.abciQuery("vm/qrender", `${this.config.vaultPath}:${path}`);
  }

  /**
   * Exports a verifiable wallet ownership & recovery bundle for a Smart Account.
   */
  async exportWallet(accountId, { format = "json" } = {}) {
    const acct = await this.getAccount(accountId);
    if (!acct) throw new Error(`Smart account "${accountId}" not found on-chain.`);
    const bundle = {
      schema: "lockr.wallet.export.v1",
      exportedAt: new Date().toISOString(),
      chainId: this.config.chainId,
      vaultPath: this.config.vaultPath,
      account: acct,
    };
    if (format === "csv") {
      const headers = ["id", "alg", "pubKeyHex", "balanceUgnot", "nonce", "lastSignCount", "guardianCount", "sessionCount"];
      const row = [
        acct.id,
        acct.alg,
        acct.pubKeyHex || "",
        acct.balanceUgnot ?? 0,
        acct.nonce ?? 0,
        acct.lastSignCount ?? 0,
        acct.guardianCount ?? 0,
        acct.sessionCount ?? 0,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
      return `${headers.join(",")}\n${row}`;
    }
    return bundle;
  }

  /**
   * Exports all Smart Accounts belonging to an app in JSON or CSV format.
   */
  async exportAppUsers(accountIds = [], { format = "json" } = {}) {
    const accounts = [];
    for (const id of accountIds) {
      const acct = await this.getAccount(id);
      if (acct) accounts.push(acct);
    }
    if (format === "csv") {
      const headers = ["id", "alg", "pubKeyHex", "balanceUgnot", "nonce", "lastSignCount", "guardianCount", "sessionCount"];
      const rows = accounts.map((a) =>
        [a.id, a.alg, a.pubKeyHex || "", a.balanceUgnot ?? 0, a.nonce ?? 0, a.lastSignCount ?? 0, a.guardianCount ?? 0, a.sessionCount ?? 0]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      );
      return [headers.join(","), ...rows].join("\n");
    }
    return {
      schema: "lockr.app.export.v1",
      exportedAt: new Date().toISOString(),
      chainId: this.config.chainId,
      vaultPath: this.config.vaultPath,
      count: accounts.length,
      accounts,
    };
  }
}

export function createPolicy(policy = {}) {
  const id = String(policy.id || `pol_${Math.random().toString(36).slice(2, 10)}`);
  return {
    id,
    name: String(policy.name || "Default Policy"),
    maxPerTxUgnot: Number(policy.maxPerTxUgnot ?? 5_000_000),
    maxSessionAllowanceUgnot: Number(policy.maxSessionAllowanceUgnot ?? 25_000_000),
    allowedRecipients: Array.isArray(policy.allowedRecipients) ? [...policy.allowedRecipients] : [],
    expiresAtHeight: Number(policy.expiresAtHeight ?? 0),
    requireBiometric: policy.requireBiometric !== false,
  };
}

export function evaluatePolicy(policy, action = {}) {
  if (!policy) return { allowed: true };
  const amount = Number(action.amountUgnot ?? 0);
  const spent = Number(action.spentSoFarUgnot ?? 0);
  const currentHeight = Number(action.currentHeight ?? 0);
  const to = String(action.to || "");

  if (policy.maxPerTxUgnot > 0 && amount > policy.maxPerTxUgnot) {
    return { allowed: false, reason: `Amount ${amount} exceeds maxPerTxUgnot (${policy.maxPerTxUgnot})` };
  }
  if (policy.maxSessionAllowanceUgnot > 0 && spent + amount > policy.maxSessionAllowanceUgnot) {
    return { allowed: false, reason: `Cumulative spend exceeds maxSessionAllowanceUgnot (${policy.maxSessionAllowanceUgnot})` };
  }
  if (policy.allowedRecipients?.length > 0 && to && !policy.allowedRecipients.includes(to)) {
    return { allowed: false, reason: `Recipient ${to} is not in policy allowlist` };
  }
  if (policy.expiresAtHeight > 0 && currentHeight > policy.expiresAtHeight) {
    return { allowed: false, reason: `Policy expired at height ${policy.expiresAtHeight}` };
  }
  return { allowed: true };
}

export class LockrApp {
  constructor(options = {}) {
    if (!options.appId) throw new Error("LockrApp requires an appId (e.g. lk_live_...)");
    this.appId = String(options.appId);
    this.loginMethods = options.loginMethods || ["passkey", "email", "wallet"];
    this.embeddedWallets = options.embeddedWallets || { createOnLogin: "users-without-wallets" };
    this.client = new LockrClient(options.config);
    this.policies = new Map();
    (options.policies || []).forEach((p) => {
      const pol = createPolicy(p);
      this.policies.set(pol.id, pol);
    });
    this._listeners = new Set();
    this._state = {
      ready: true,
      authenticated: false,
      user: null,
      wallets: [],
    };
  }

  getState() {
    return {
      appId: this.appId,
      loginMethods: this.loginMethods,
      embeddedWallets: this.embeddedWallets,
      ...this._state,
    };
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emit() {
    const snap = this.getState();
    this._listeners.forEach((fn) => fn(snap));
  }

  attachPolicy(policy) {
    const pol = createPolicy(policy);
    this.policies.set(pol.id, pol);
    return pol;
  }

  checkPolicy(policyId, action) {
    return evaluatePolicy(this.policies.get(policyId), action);
  }

  async loginWithHandle(handle) {
    const account = await this.client.getAccount(handle);
    const wallet = {
      walletClientType: "lockr",
      handle,
      balanceUgnot: account?.balanceUgnot ?? 0,
      hasGuardians: (account?.guardianCount ?? 0) > 0,
      sessionCount: account?.sessionCount ?? 0,
    };
    this._state = {
      ready: true,
      authenticated: true,
      user: { id: `did:lockr:${handle}`, handle, linkedAccounts: ["passkey"] },
      wallets: [wallet],
    };
    this._emit();
    return this.getState();
  }

  logout() {
    this._state = { ready: true, authenticated: false, user: null, wallets: [] };
    this._emit();
  }

  async registerPasskey({ handle, rpName = "Lockr App", rpId } = {}) {
    if (typeof navigator === "undefined" || !navigator.credentials?.create) {
      throw new Error("WebAuthn is only available in browser contexts");
    }
    const cleanHandle = String(handle || "").trim();
    if (!cleanHandle) throw new Error("handle is required");
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: rpName, id: rpId || (typeof location !== "undefined" ? location.hostname : "localhost") },
        user: { id: new TextEncoder().encode(cleanHandle), name: cleanHandle, displayName: cleanHandle },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
        timeout: 60000,
      },
    });
    const pubKeyHex = extractP256PublicKeyFromSPKI(cred.response.getPublicKey());
    const credentialIdHex = Array.from(new Uint8Array(cred.rawId))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return { handle: cleanHandle, credentialIdHex, pubKeyHex };
  }

  async prepareTransfer({ handle, to, amountUgnot, memo = "", policyId } = {}) {
    if (policyId) {
      const check = this.checkPolicy(policyId, { to, amountUgnot });
      if (!check.allowed) throw new Error(`Policy blocked transfer: ${check.reason}`);
    }
    const challengeHex = await this.client.computeTransferChallenge(handle, to, amountUgnot, memo);
    return { handle, to, amountUgnot, memo, challengeHex };
  }

  async prepareBatchTransfer({ handle, recipients, amountsUgnot, memo = "" } = {}) {
    const recipientsCSV = Array.isArray(recipients) ? recipients.join(",") : String(recipients || "");
    const amountsCSV = Array.isArray(amountsUgnot) ? amountsUgnot.join(",") : String(amountsUgnot || "");
    const challengeHex = await this.client.computeBatchTransferChallenge(handle, recipientsCSV, amountsCSV, memo);
    return { handle, recipientsCSV, amountsCSV, memo, challengeHex };
  }

  async prepareGuardiansUpdate({ handle, guardians } = {}) {
    const guardiansCSV = Array.isArray(guardians) ? guardians.join(",") : String(guardians || "");
    const challengeHex = await this.client.computeGuardiansChallenge(handle, guardiansCSV);
    return { handle, guardiansCSV, challengeHex };
  }
}

export async function signWebhookPayload(payload, secret) {
  const enc = new TextEncoder();
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyWebhookSignature(payload, signatureHex, secret) {
  const expected = await signWebhookPayload(payload, secret);
  const actual = String(signatureHex || "").toLowerCase();
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  return diff === 0;
}

export class LockrServerClient {
  constructor(options = {}) {
    if (!options.appId || !options.appSecret) {
      throw new Error("LockrServerClient requires appId and appSecret");
    }
    this.appId = String(options.appId);
    this.appSecret = String(options.appSecret);
    this.client = new LockrClient(options.config);
    this.policies = new Map();
  }

  attachPolicy(policy) {
    const pol = createPolicy(policy);
    this.policies.set(pol.id, pol);
    return pol;
  }

  async getWallet(handle) {
    return this.client.getAccount(handle);
  }

  async listWallets(offset = 0, limit = 20) {
    return this.client.listAccountsPaginated(offset, limit);
  }

  async prepareAgentSession({ accountId, keyId, edPubHex, policyId, expiryHeight }) {
    const pol = this.policies.get(policyId) || createPolicy();
    const challengeHex = await this.client.computeSessionAddChallenge(
      accountId,
      keyId,
      edPubHex,
      pol.maxPerTxUgnot,
      pol.maxSessionAllowanceUgnot,
      expiryHeight
    );
    return { appId: this.appId, accountId, keyId, policy: pol, challengeHex };
  }

  async prepareRevokeSession({ accountId, keyId }) {
    const challengeHex = await this.client.computeSessionRevokeChallenge(accountId, keyId);
    return { appId: this.appId, accountId, keyId, challengeHex };
  }

  async verifyWebhook(payload, signatureHex) {
    return verifyWebhookSignature(payload, signatureHex, this.appSecret);
  }
}
