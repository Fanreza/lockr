export const DEFAULT_CONFIG = {
  rpcUrl: "https://rpc.latest.testnets.gno.land:443",
  vaultPath: "gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/vault",
  gnowebUrl: "https://onyx.testnets.gno.land",
};

function toHex(str) {
  return Buffer.from(str, "utf8").toString("hex");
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

  async renderVault(path = "") {
    return this.abciQuery("vm/qrender", `${this.config.vaultPath}:${path}`);
  }
}
