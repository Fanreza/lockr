import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/relay.mjs";

function mockReqRes({ method = "GET", body = null, headers = {} } = {}) {
  const req = {
    method,
    headers: { "x-forwarded-for": "127.0.0.99", ...headers },
    body,
    socket: { remoteAddress: "127.0.0.99" },
  };
  let statusCode = 200;
  let rawBody = "";
  const resHeaders = {};
  const res = {
    set statusCode(v) { statusCode = v; },
    get statusCode() { return statusCode; },
    setHeader(k, v) { resHeaders[k] = v; },
    end(s) { rawBody = s; },
  };
  return { req, res, read: () => ({ status: statusCode, headers: resHeaders, json: JSON.parse(rawBody || "{}") }) };
}

test("GET /api/relay reports configured=false and v3/vault defaults when LOCKR_RELAYER_PRIVKEY is unset", async () => {
  const prev = process.env.LOCKR_RELAYER_PRIVKEY;
  delete process.env.LOCKR_RELAYER_PRIVKEY;
  const { req, res, read } = mockReqRes({ method: "GET" });
  await handler(req, res);
  const out = read();
  assert.equal(out.status, 200);
  assert.equal(out.json.configured, false);
  assert.equal(out.json.chainId, "onyx-1");
  assert.match(out.json.vaultPath, /lockr\/v3\/vault$/);
  assert.equal(out.json.sponsorUgnot, 500000);
  if (prev) process.env.LOCKR_RELAYER_PRIVKEY = prev;
});

test("PUT /api/relay returns 405 Method Not Allowed", async () => {
  const { req, res, read } = mockReqRes({ method: "PUT" });
  await handler(req, res);
  assert.equal(read().status, 405);
});

test("POST /api/relay returns 503 when relayer private key is not configured", async () => {
  const prev = process.env.LOCKR_RELAYER_PRIVKEY;
  delete process.env.LOCKR_RELAYER_PRIVKEY;
  const { req, res, read } = mockReqRes({ method: "POST", body: { action: "create_account", accountId: "alice" } });
  await handler(req, res);
  assert.equal(read().status, 503);
  if (prev) process.env.LOCKR_RELAYER_PRIVKEY = prev;
});

test("POST /api/relay enforces strict validation across all 9 vault actions (400)", async () => {
  const prev = process.env.LOCKR_RELAYER_PRIVKEY;
  process.env.LOCKR_RELAYER_PRIVKEY = "1".repeat(64);
  try {
    const cases = [
      { action: "create_account", accountId: "ab" },
      { action: "create_account", accountId: "validuser", rpId: "lockr.gno.land", origin: "https://lockr.gno.land", pubKeyHex: "deadbeef" },
      { action: "transfer_gnot", accountId: "validuser", to: "invalid", amount: "abc" },
      { action: "transfer_lkr", accountId: "validuser", to: "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c", amount: "0" },
      { action: "batch_transfer", accountId: "validuser", recipientsCSV: "bad", amountsCSV: "100" },
      { action: "add_session", accountId: "validuser", keyId: "bot1", edPubHex: "1234" },
      { action: "session_transfer", accountId: "validuser", keyId: "bot1", to: "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c", amount: "100", edSigHex: "short" },
      { action: "revoke_session", accountId: "validuser", keyId: "bot1" },
      { action: "configure_guardians", accountId: "validuser", guardiansCSV: "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c" },
      { action: "authorize_action", accountId: "validuser", actionScope: "", payloadHex: "" },
      { action: "drain_vault", accountId: "validuser" },
    ];
    for (let i = 0; i < cases.length; i++) {
      const m = mockReqRes({
        method: "POST",
        headers: { "x-forwarded-for": `10.0.0.${i + 1}` },
        body: cases[i],
      });
      await handler(m.req, m.res);
      assert.equal(m.read().status, 400, `expected 400 for case ${cases[i].action}`);
    }
  } finally {
    if (prev) process.env.LOCKR_RELAYER_PRIVKEY = prev;
    else delete process.env.LOCKR_RELAYER_PRIVKEY;
  }
});
