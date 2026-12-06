import test from "node:test";
import assert from "node:assert/strict";
import {
  SignetClient,
  extractP256PublicKeyFromSPKI,
  buildAdenaContractMessage,
  buildGnokeyCallArgs,
} from "./index.mjs";

const client = new SignetClient();

test("getDomainPrefix returns onyx-1 v3 domain separation prefix", async () => {
  const dom = await client.getDomainPrefix();
  assert.ok(dom.startsWith("signet:v3:onyx-1:"), `unexpected domain prefix: ${dom}`);
});

test("getStats returns live Signet v2 protocol metrics from onyx-1", async () => {
  const stats = await client.getStats();
  assert.ok(stats.accounts >= 2);
  assert.ok(stats.transactions >= 3);
  assert.ok(stats.totalVolumeUgnot > 0);
});

test("getAccount returns Alice P-256 Passkey Smart Account with resilient assertions", async () => {
  const acct = await client.getAccount("alice");
  assert.equal(acct.id, "alice");
  assert.equal(acct.alg, -7);
  assert.ok(acct.balanceUgnot > 0);
  assert.ok(acct.nonce >= 1);
  assert.ok(acct.lastSignCount >= 1);
  assert.ok(acct.guardianCount >= 2);
  assert.ok(acct.sessionCount >= 1);
  assert.ok(Array.isArray(acct.audit) && acct.audit.length >= 4);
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

test("listAccountsPaginated returns bounded accounts from onyx-1", async () => {
  const page = await client.listAccountsPaginated(0, 1);
  assert.equal(page.length, 1);
  assert.ok(page[0].id.length >= 3);
});

test("extractP256PublicKeyFromSPKI and tx builders work cleanly", () => {
  const fakeSpki = new Uint8Array(91);
  fakeSpki[91 - 65] = 0x04;
  fakeSpki[90] = 0xab;
  const hex = extractP256PublicKeyFromSPKI(fakeSpki);
  assert.equal(hex.length, 130);
  assert.ok(hex.startsWith("04") && hex.endsWith("ab"));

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
