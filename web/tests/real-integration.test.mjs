import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import * as ed from "@noble/ed25519";

const API_BASE = process.env.LOCKR_URL || "http://localhost:5173";
const RPC_BASE = process.env.LOCKR_RPC_URL || "http://127.0.0.1:26657";
const GNOWEB_BASE = process.env.LOCKR_GNOWEB_URL || "http://127.0.0.1:8888";
const VAULT = "gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault";
const BOB = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
const CAROL = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

async function qeval(expr) {
  const hex = "0x" + Buffer.from(`${VAULT}.${expr}`).toString("hex");
  const r = await fetch(`${RPC_BASE}/abci_query?path=%22vm/qeval%22&data=${hex}`);
  assert.equal(r.ok, true, `RPC HTTP ${r.status}`);
  const j = await r.json();
  const b64 = j?.result?.response?.ResponseBase?.Data || "";
  if (!b64) throw new Error(j?.result?.response?.ResponseBase?.Log || "Empty qeval");
  return Buffer.from(b64, "base64").toString("utf8").trim();
}

async function qevalString(expr) {
  const raw = await qeval(expr);
  const m = raw.match(/^\(([\s\S]*)\s+string\)$/);
  return m ? JSON.parse(m[1]) : raw;
}

async function qevalInt(expr) {
  const raw = await qeval(expr);
  const m = raw.match(/^\((-?\d+)\s+int64\)$/);
  return m ? Number(m[1]) : Number(raw);
}

async function postRelay(payload) {
  const r = await fetch(`${API_BASE}/api/relay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok || !data?.ok) {
    throw new Error(`Relay HTTP ${r.status}: ${data?.error || JSON.stringify(data)}`);
  }
  return data;
}

let signCount = 1;
function signWebAuthnP256(privateKey, challengeHex) {
  const rpHash = crypto.createHash("sha256").update("localhost").digest();
  const flags = Buffer.from([0x05]); // UP | UV
  const cnt = Buffer.alloc(4);
  cnt.writeUInt32BE(signCount++, 0);
  const authData = Buffer.concat([rpHash, flags, cnt]);

  const challengeB64Url = Buffer.from(challengeHex, "hex").toString("base64url");
  const clientDataJSON = JSON.stringify({
    type: "webauthn.get",
    challenge: challengeB64Url,
    origin: API_BASE,
    crossOrigin: false,
  });
  const clientDataHash = crypto.createHash("sha256").update(clientDataJSON).digest();
  const signedPayload = Buffer.concat([authData, clientDataHash]);
  const sigDer = crypto.sign("sha256", signedPayload, { key: privateKey, dsaEncoding: "der" });
  return {
    authDataHex: authData.toString("hex"),
    clientDataJSON,
    sigHex: sigDer.toString("hex"),
  };
}

test("Real Unmocked Integration: Full 9-Action Local Gno.land Blockchain Lifecycle", { timeout: 120_000 }, async () => {
  const rGet = await fetch(`${API_BASE}/api/relay`);
  assert.equal(rGet.status, 200);
  const cfg = await rGet.json();
  assert.equal(cfg.configured, true, "Relayer must be configured");

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pubKeyHex = publicKey.export({ type: "spki", format: "der" }).subarray(26).toString("hex");
  const handle = "int_" + Date.now().toString(36).slice(-5);

  // 1. CreateAccount (+ 0.50 GNOT + 100 LKR)
  const createRes = await postRelay({
    action: "create_account",
    accountId: handle,
    rpId: "localhost",
    origin: API_BASE,
    pubKeyHex,
  });
  assert.ok(createRes.txHash);
  const acct0 = JSON.parse(await qevalString(`GetAccountJSON("${handle}")`));
  assert.equal(acct0.balanceUgnot, 500000);
  assert.equal(await qevalInt(`GetLKRBalance("${handle}")`), 100000000);
  const height = Number(createRes.height || 10);

  // 2. ExecuteTransfer (GNOT)
  const chTransfer = await qevalString(`ComputeTransferChallengeHex("${handle}","${BOB}",100000,"int-gnot")`);
  const txGnot = await postRelay({
    action: "transfer_gnot",
    accountId: handle,
    to: BOB,
    amount: "100000",
    memo: "int-gnot",
    ...signWebAuthnP256(privateKey, chTransfer),
  });
  assert.ok(txGnot.txHash);

  // 3. ExecuteLKRTransfer (GRC20)
  const chLkr = await qevalString(`ComputeLKRTransferChallengeHex("${handle}","${BOB}",25000000,"int-lkr")`);
  const txLkr = await postRelay({
    action: "transfer_lkr",
    accountId: handle,
    to: BOB,
    amount: "25000000",
    memo: "int-lkr",
    ...signWebAuthnP256(privateKey, chLkr),
  });
  assert.ok(txLkr.txHash);
  assert.equal(await qevalInt(`GetLKRBalance("${handle}")`), 75000000);

  // 4. ExecuteBatchTransfer (2 recipients atomic)
  const chBatch = await qevalString(`ComputeBatchTransferChallengeHex("${handle}","${BOB},${CAROL}","25000,25000","int-batch")`);
  const txBatch = await postRelay({
    action: "batch_transfer",
    accountId: handle,
    recipientsCSV: `${BOB},${CAROL}`,
    amountsCSV: "25000,25000",
    memo: "int-batch",
    ...signWebAuthnP256(privateKey, chBatch),
  });
  assert.ok(txBatch.txHash);

  // 5. AddSessionKey (Ed25519)
  const edPriv = crypto.randomBytes(32);
  const edPubHex = Buffer.from(await ed.getPublicKeyAsync(edPriv)).toString("hex");
  const expiryHeight = height + 5000;
  const chAddSess = await qevalString(`ComputeSessionAddChallengeHex("${handle}","bot1","${edPubHex}",100000,200000,${expiryHeight})`);
  const txAddSess = await postRelay({
    action: "add_session",
    accountId: handle,
    keyId: "bot1",
    edPubHex,
    maxPerTx: "100000",
    allowance: "200000",
    expiryHeight: String(expiryHeight),
    ...signWebAuthnP256(privateKey, chAddSess),
  });
  assert.ok(txAddSess.txHash);

  // 6. ExecuteSessionTransfer (1-click Ed25519, zero Passkey)
  const sessMsg = await qevalString(`ComputeSessionTransferMessage("${handle}","bot1","${BOB}",50000,"int-sess")`);
  const edSigHex = Buffer.from(await ed.signAsync(Buffer.from(sessMsg, "utf8"), edPriv)).toString("hex");
  const txSess = await postRelay({
    action: "session_transfer",
    accountId: handle,
    keyId: "bot1",
    to: BOB,
    amount: "50000",
    memo: "int-sess",
    edSigHex,
  });
  assert.ok(txSess.txHash);

  // 7. RevokeSessionKey
  const chRevoke = await qevalString(`ComputeSessionRevokeChallengeHex("${handle}","bot1")`);
  const txRevoke = await postRelay({
    action: "revoke_session",
    accountId: handle,
    keyId: "bot1",
    ...signWebAuthnP256(privateKey, chRevoke),
  });
  assert.ok(txRevoke.txHash);

  // 8. ConfigureGuardians (2-of-2)
  const chGuard = await qevalString(`ComputeGuardiansChallengeHex("${handle}","${BOB},${CAROL}")`);
  const txGuard = await postRelay({
    action: "configure_guardians",
    accountId: handle,
    guardiansCSV: `${BOB},${CAROL}`,
    ...signWebAuthnP256(privateKey, chGuard),
  });
  assert.ok(txGuard.txHash);

  // 9. AuthorizeAction (Cross-realm)
  const callerAddr = "g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x";
  const payloadHex = Buffer.from("prop42:yes", "utf8").toString("hex");
  const chAct = await qevalString(`ComputeActionChallengeHex("${handle}","${callerAddr}","dao.vote","${payloadHex}")`);
  const txAct = await postRelay({
    action: "authorize_action",
    accountId: handle,
    actionScope: "dao.vote",
    payloadHex,
    ...signWebAuthnP256(privateKey, chAct),
  });
  assert.ok(txAct.txHash);

  // 10. Verify local gnoweb renders the newly created smart account
  const gnowebRes = await fetch(`${GNOWEB_BASE}/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault:${handle}`);
  assert.equal(gnowebRes.status, 200);
  const gnowebHtml = await gnowebRes.text();
  assert.ok(gnowebHtml.includes(handle), "Gnoweb explorer page must render created handle");
});

test("Real Unmocked Integration: Live Cloud Database Auth & Access Control", async () => {
  // 1. Live DB configured check
  const rStatus = await fetch(`${API_BASE}/api/auth`);
  assert.equal(rStatus.status, 200);
  const st = await rStatus.json();
  assert.equal(st.configured, true, "Live database auth must be configured");

  // 2. Unauthenticated /api/console must be rejected with HTTP 401
  const rConsole = await fetch(`${API_BASE}/api/console`);
  assert.equal(rConsole.status, 401);

  // 3. Invalid credentials signin must be rejected by real DB Auth (400/401)
  const rBadLogin = await fetch(`${API_BASE}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "signin",
      email: "nonexistent.lockr.qa@example.com",
      password: "WrongPassword123!",
    }),
  });
  assert.ok(rBadLogin.status === 400 || rBadLogin.status === 401, `Expected 400/401, got ${rBadLogin.status}`);

  // 4. Real signup request reaches live database Auth cleanly (200 or 429 rate-limit)
  const rSignup = await fetch(`${API_BASE}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "signup",
      email: `lockr.int.${Date.now()}@gmail.com`,
      password: "LockrRealTestPassword123!",
    }),
  });
  assert.ok(rSignup.status === 200 || rSignup.status === 429, `Expected 200 or 429 from live DB Auth, got ${rSignup.status}`);
});

test("Real Unmocked Integration: Live /api/webhook-test HMAC-SHA256 Delivery", async () => {
  let gotSig = "";
  let gotTs = "";
  let gotBody = "";
  const srv = http.createServer((req, res) => {
    gotSig = String(req.headers["x-lockr-signature"] || "");
    gotTs = String(req.headers["x-lockr-timestamp"] || "");
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      gotBody = Buffer.concat(chunks).toString("utf8");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();

  try {
    const secret = "whsec_int_live_secret";
    const r = await fetch(`${API_BASE}/api/webhook-test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: `http://127.0.0.1:${port}/hook`,
        secret,
        event: "tx.executed",
        appId: "lk_live_int01",
      }),
    });
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.equal(data.ok, true);
    assert.equal(data.status, 200);
    const expected = "sha256=" + crypto.createHmac("sha256", secret).update(`${gotTs}.${gotBody}`).digest("hex");
    assert.equal(gotSig, expected);
  } finally {
    srv.close();
  }
});
