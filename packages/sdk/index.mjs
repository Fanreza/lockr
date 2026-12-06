export const DEFAULT_CONFIG = {
  rpcUrl: "https://rpc.latest.testnets.gno.land:443",
  chainId: "onyx-1",
  vaultPath: "gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/vault",
  gnowebUrl: "https://onyx.testnets.gno.land",
};

function toHex(str) {
  return Buffer.from(str, "utf8").toString("hex");
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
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

/**
 * Extracts the 65-byte uncompressed SEC1 NIST P-256 public key (0x04 || X || Y)
 * from a browser WebAuthn `response.getPublicKey()` SPKI DER buffer.
 */
export function extractP256PublicKeyFromSPKI(spkiInput) {
  const bytes = spkiInput instanceof Uint8Array ? spkiInput : new Uint8Array(spkiInput);
  if (bytes.length < 65) {
    throw new Error("SPKI buffer too short for uncompressed NIST P-256 key");
  }
  const tail = bytes.slice(bytes.length - 65);
  if (tail[0] !== 0x04) {
    throw new Error("SPKI key does not end with 0x04 uncompressed SEC1 point");
  }
  return bytesToHex(tail);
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

export class SignetClient {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async abciQuery(path, dataStr) {
    const url = `${this.config.rpcUrl}/abci_query?path="${encodeURIComponent(path)}"&data=0x${toHex(dataStr)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const payload = await res.json();
    const resp = payload?.result?.response;
    if (!resp || resp.ResponseBase?.Error) {
      throw new Error(resp?.ResponseBase?.Log || "GnoVM ABCI query error");
    }
    const b64 = resp.ResponseBase?.Data || resp.Value || "";
    return b64 ? Buffer.from(b64, "base64").toString("utf8") : "";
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
}
