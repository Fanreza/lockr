import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import webhookHandler from "../api/webhook-test.mjs";

test("webhook-test rejects non-POST and invalid non-HTTPS URLs cleanly", async () => {
  const mkRes = () => {
    const out = { statusCode: 200, headers: {}, body: "" };
    return {
      get statusCode() { return out.statusCode; },
      set statusCode(v) { out.statusCode = v; },
      setHeader(k, v) { out.headers[k.toLowerCase()] = v; },
      end(chunk) { out.body = String(chunk || ""); },
      out,
    };
  };

  const rGet = mkRes();
  await webhookHandler({ method: "GET" }, rGet);
  assert.equal(rGet.out.statusCode, 405);

  const rBad = mkRes();
  await webhookHandler(
    { method: "POST", body: { url: "http://evil.example.com/hook", secret: "whsec_123" } },
    rBad
  );
  assert.equal(rBad.out.statusCode, 400);
  assert.match(rBad.out.body, /HTTPS/i);
});

test("webhook-test delivers real HTTP POST with valid HMAC-SHA256 signature", async () => {
  let receivedHeaders = null;
  let receivedBody = "";

  const server = http.createServer((req, res) => {
    receivedHeaders = req.headers;
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      receivedBody = Buffer.concat(chunks).toString("utf8");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ received: true }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const secret = "whsec_unit_verified_999";
    const out = { statusCode: 200, body: "" };
    const res = {
      set statusCode(v) { out.statusCode = v; },
      setHeader() {},
      end(chunk) { out.body = String(chunk || ""); },
    };

    await webhookHandler(
      {
        method: "POST",
        body: {
          url: `http://127.0.0.1:${port}/lockr-hook`,
          secret,
          event: "wallet.created",
          appId: "lk_live_unit01",
        },
      },
      res
    );

    assert.equal(out.statusCode, 200);
    const parsed = JSON.parse(out.body);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.status, 200);
    assert.ok(receivedHeaders["x-lockr-timestamp"]);
    assert.ok(receivedHeaders["x-lockr-signature"]);

    // Cryptographically verify HMAC-SHA256
    const expectedSig =
      "sha256=" +
      crypto
        .createHmac("sha256", secret)
        .update(`${receivedHeaders["x-lockr-timestamp"]}.${receivedBody}`)
        .digest("hex");
    assert.equal(receivedHeaders["x-lockr-signature"], expectedSig);
  } finally {
    server.close();
  }
});
