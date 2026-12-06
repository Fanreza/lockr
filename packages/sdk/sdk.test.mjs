import test from "node:test";
import assert from "node:assert/strict";
import { SignetClient } from "./index.mjs";

const client = new SignetClient();

test("live onyx-1 GetStatsJSON returns verified Signet Passkey stats", async () => {
  const stats = await client.getStats();
  assert.ok(stats.accounts >= 1, "expected at least 1 live Passkey account");
  assert.ok(stats.transactions >= 1, "expected at least 1 live ES256 Passkey tx");
});

test("live onyx-1 GetAccountJSON('alice') returns ES256 P-256 Passkey account", async () => {
  const acct = await client.getAccount("alice");
  assert.equal(acct.id, "alice");
  assert.equal(acct.alg, -7);
  assert.ok(acct.nonce >= 1, "expected nonce >= 1 after live P-256 transfer");
  assert.equal(acct.balanceUgnot, 4000000);
});

test("live onyx-1 ComputeTransferChallengeHex returns 64-char SHA-256 hex", async () => {
  const ch = await client.computeTransferChallenge(
    "alice",
    "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c",
    500000,
    "test"
  );
  assert.equal(ch.length, 64);
});
