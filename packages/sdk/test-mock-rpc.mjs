import http from "node:http";

const SAMPLE_CHALLENGE = "a".repeat(64);
const ALICE_ACCOUNT = {
  id: "alice",
  alg: -7,
  rpId: "lockr.app",
  balanceUgnot: 3_500_000,
  nonce: 2,
  lastSignCount: 2,
  guardianCount: 0,
  guardians: [],
  sessionCount: 0,
  sessions: [],
  audit: [
    { action: "AccountCreated", detail: "Passkey registered", height: 100 },
    { action: "Transfer", detail: "Sent 0.5 GNOT", height: 105 },
  ],
};

const CAROL_ACCOUNT = {
  id: "carol",
  alg: -7,
  rpId: "lockr.app",
  balanceUgnot: 5_000_000,
  nonce: 4,
  lastSignCount: 4,
  guardianCount: 2,
  guardians: ["g1guardian1000000000000000000000000000001", "g1guardian2000000000000000000000000000002"],
  sessionCount: 1,
  sessions: [
    {
      keyId: "agent-01",
      maxPerTx: 500_000,
      allowance: 2_000_000,
      spent: 250_000,
      expiryHeight: 9_999_999,
      nonce: 1,
      revoked: false,
    },
  ],
  audit: [
    { action: "GuardiansConfigured", detail: "2-of-2 recovery enabled", height: 110 },
    { action: "SessionTransfer", detail: "0.25 GNOT via agent-01", height: 115 },
  ],
};

function wrapGnoString(val) {
  const str = typeof val === "string" ? val : JSON.stringify(val);
  const gnoLit = `(${JSON.stringify(str)} string)`;
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      response: {
        ResponseBase: {
          Data: Buffer.from(gnoLit, "utf8").toString("base64"),
        },
      },
    },
  };
}

export async function startMockAbciServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    if (!reqUrl.pathname.endsWith("/abci_query")) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const queryPath = decodeURIComponent((reqUrl.searchParams.get("path") || "").replace(/^"|"$/g, ""));
    const hexParam = (reqUrl.searchParams.get("data") || "").replace(/^0x/i, "");
    const exprStr = Buffer.from(hexParam, "hex").toString("utf8");

    if (queryPath === "vm/qrender") {
      const md = "# Lockr Smart Account: alice\n\n- Balance: `3.5 GNOT`\n- Nonce: `2`";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: {
            response: {
              ResponseBase: {
                Data: Buffer.from(md, "utf8").toString("base64"),
              },
            },
          },
        })
      );
      return;
    }

    const fnMatch = exprStr.match(/\.([A-Za-z0-9_]+)\(([\s\S]*)\)/);
    const fnName = fnMatch ? fnMatch[1] : "";
    const argsStr = fnMatch ? fnMatch[2] : "";

    let result = {};
    if (fnName === "GetDomainPrefix") {
      result = "lockr:v3:onyx-1:g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x";
    } else if (fnName === "GetStatsJSON") {
      result = { accounts: 2, transactions: 4, totalVolumeUgnot: 2_500_000 };
    } else if (fnName === "ListAccountsJSON") {
      result = [ALICE_ACCOUNT, CAROL_ACCOUNT];
    } else if (fnName === "ListAccountsPaginatedJSON") {
      result = [ALICE_ACCOUNT];
    } else if (fnName === "GetAccountJSON") {
      result = argsStr.includes("carol") ? CAROL_ACCOUNT : ALICE_ACCOUNT;
    } else if (fnName.startsWith("Compute")) {
      result = SAMPLE_CHALLENGE;
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(wrapGnoString(result)));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
