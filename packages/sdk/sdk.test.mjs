import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { startMockAbciServer } from "./test-mock-rpc.mjs";

let mockServer = null;
let client;
let LockrApp, LockrServerClient, createPolicy, evaluatePolicy, signWebhookPayload, verifyWebhookSignature, extractP256PublicKeyFromSPKI, buildAdenaContractMessage, buildGnokeyCallArgs;

before(async () => {
  if (!process.env.LOCKR_RPC_URL) {
    mockServer = await startMockAbciServer();
    process.env.LOCKR_RPC_URL = mockServer.url;
  }
  const mod = await import("./index.mjs");
  client = new mod.LockrClient({ rpcUrl: process.env.LOCKR_RPC_URL });
  LockrApp = mod.LockrApp;
  LockrServerClient = mod.LockrServerClient;
  createPolicy = mod.createPolicy;
  evaluatePolicy = mod.evaluatePolicy;
  signWebhookPayload = mod.signWebhookPayload;
  verifyWebhookSignature = mod.verifyWebhookSignature;
  extractP256PublicKeyFromSPKI = mod.extractP256PublicKeyFromSPKI;
  buildAdenaContractMessage = mod.buildAdenaContractMessage;
  buildGnokeyCallArgs = mod.buildGnokeyCallArgs;
});

after(async () => {
  if (mockServer) {
    await mockServer.close();
  }
});

test("getDomainPrefix returns v3 domain separation prefix", async () => {
  const dom = await client.getDomainPrefix();
  assert.ok(dom.startsWith("lockr:v3:"), `unexpected domain prefix: ${dom}`);
});

test("getStats returns valid Lockr v3 protocol metrics", async () => {
  const stats = await client.getStats();
  assert.ok(stats.accounts >= 2);
  assert.ok(stats.transactions >= 3);
  assert.ok(stats.totalVolumeUgnot > 0);
});

test("getAccount returns Alice (ES256) and Carol (guardians + sessions + recovery)", async () => {
  const alice = await client.getAccount("alice");
  assert.equal(alice.id, "alice");
  assert.equal(alice.alg, -7);
  assert.ok(alice.balanceUgnot > 0);
  assert.ok(alice.nonce >= 2);
  assert.ok(alice.lastSignCount >= 2);

  const carol = await client.getAccount("carol");
  assert.equal(carol.id, "carol");
  assert.ok(carol.guardianCount >= 2);
  assert.ok(carol.sessionCount >= 1);
  assert.ok(
    Array.isArray(carol.audit) &&
      carol.audit.some((e) => e.action === "GuardiansConfigured") &&
      carol.audit.some((e) => e.action === "SessionTransfer")
  );
});

test("computeTransferChallenge returns 32-byte domain-separated SHA-256 hex", async () => {
  const ch = await client.computeTransferChallenge(
    "alice",
    "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c",
    500000,
    "sdk-test"
  );
  assert.match(ch, /^[0-9a-f]{64}$/);
});

test("listAccountsPaginated returns bounded accounts", async () => {
  const page = await client.listAccountsPaginated(0, 1);
  assert.equal(page.length, 1);
  assert.ok(page[0].id.length >= 3);
});

test("extractP256PublicKeyFromSPKI validates P-256 SPKI OID header and tx builders work cleanly", () => {
  const prefix = Buffer.from("3059301306072a8648ce3d020106082a8648ce3d03010703420004", "hex");
  const fakeSpki = new Uint8Array(91);
  fakeSpki.set(prefix, 0);
  fakeSpki[90] = 0xab;
  const hex = extractP256PublicKeyFromSPKI(fakeSpki);
  assert.equal(hex.length, 130);
  assert.ok(hex.startsWith("04") && hex.endsWith("ab"));
  assert.throws(() => extractP256PublicKeyFromSPKI(new Uint8Array(91)), /Invalid NIST P-256 SPKI DER header/);

  const msg = buildAdenaContractMessage({
    caller: "g1test",
    func: "ExecuteTransfer",
    args: ["alice", "g1bob", 1000000, "coffee", "ad", "{}", "sig"],
  });
  assert.equal(msg.type, "/vm.m_call");
  assert.equal(msg.value.func, "ExecuteTransfer");
  assert.equal(msg.value.args[2], "1000000");

  const cli = buildGnokeyCallArgs({ func: "CreateAccount", args: ["bob"], send: "1000000ugnot" });
  assert.ok(cli.includes("-send") && cli.includes("1000000ugnot"));
});

test("LockrApp, PolicyEngine, and LockrServerClient enforce guardrails and manage embedded wallets", async () => {
  const pol = createPolicy({
    id: "pol_agent_cap",
    name: "Agent Spend Cap",
    maxPerTxUgnot: 1_000_000,
    maxSessionAllowanceUgnot: 3_000_000,
    allowedRecipients: ["g1allowed"],
  });
  assert.equal(evaluatePolicy(pol, { to: "g1allowed", amountUgnot: 500_000 }).allowed, true);
  assert.equal(evaluatePolicy(pol, { to: "g1allowed", amountUgnot: 2_000_000 }).allowed, false);
  assert.equal(evaluatePolicy(pol, { to: "g1blocked", amountUgnot: 100_000 }).allowed, false);

  const app = new LockrApp({ appId: "lk_live_testapp", policies: [pol] });
  const state = await app.loginWithHandle("alice");
  assert.equal(state.authenticated, true);
  assert.equal(state.wallets[0].handle, "alice");
  assert.equal(app.checkPolicy("pol_agent_cap", { to: "g1allowed", amountUgnot: 500_000 }).allowed, true);
  app.logout();
  assert.equal(app.getState().authenticated, false);

  const srv = new LockrServerClient({ appId: "lk_live_testapp", appSecret: "sec_test_123" });
  srv.attachPolicy(pol);
  const w = await srv.getWallet("alice");
  assert.equal(w.id, "alice");

  await assert.rejects(
    () => app.prepareTransfer({ handle: "alice", to: "g1blocked", amountUgnot: 100_000, policyId: "pol_agent_cap" }),
    /Policy blocked transfer/
  );
  const txPrep = await app.prepareTransfer({
    handle: "alice",
    to: "g1allowed",
    amountUgnot: 500_000,
    policyId: "pol_agent_cap",
  });
  assert.match(txPrep.challengeHex, /^[0-9a-f]{64}$/);

  const payload = { event: "wallet.created", handle: "alice" };
  const sig = await signWebhookPayload(payload, "sec_test_123");
  assert.equal(await srv.verifyWebhook(payload, sig), true);
  assert.equal(await verifyWebhookSignature(payload, "00".repeat(32), "sec_test_123"), false);
});
