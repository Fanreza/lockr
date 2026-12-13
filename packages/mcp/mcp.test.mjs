import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { startMockAbciServer } from "../sdk/test-mock-rpc.mjs";

let mockServer = null;
let handleRpcMessage;
let TOOLS;

before(async () => {
  if (!process.env.LOCKR_RPC_URL) {
    mockServer = await startMockAbciServer();
    process.env.LOCKR_RPC_URL = mockServer.url;
  }
  const mod = await import("./server.mjs");
  handleRpcMessage = mod.handleRpcMessage;
  TOOLS = mod.TOOLS;
});

after(async () => {
  if (mockServer) {
    await mockServer.close();
  }
});

test("Lockr v3 MCP server supports initialize, all 7 tools, and error handling", async () => {
  assert.equal(TOOLS.length, 7);

  const initRes = await handleRpcMessage({ id: 0, method: "initialize" });
  assert.equal(initRes.result.serverInfo.name, "lockr-mcp");

  const listRes = await handleRpcMessage({ id: 1, method: "tools/list" });
  assert.equal(listRes.result.tools.length, 7);

  const statsRes = await handleRpcMessage({
    id: 2,
    method: "tools/call",
    params: { name: "lockr_get_stats", arguments: {} },
  });
  const stats = JSON.parse(statsRes.result.content[0].text);
  assert.ok(stats.accounts >= 2);

  const domRes = await handleRpcMessage({
    id: 3,
    method: "tools/call",
    params: { name: "lockr_get_domain_prefix", arguments: {} },
  });
  const dom = JSON.parse(domRes.result.content[0].text);
  assert.ok(dom.domainPrefix.startsWith("lockr:v3:"));

  const acctsRes = await handleRpcMessage({
    id: 4,
    method: "tools/call",
    params: { name: "lockr_list_accounts", arguments: {} },
  });
  const accts = JSON.parse(acctsRes.result.content[0].text);
  assert.ok(Array.isArray(accts) && accts.length >= 2);

  const aliceRes = await handleRpcMessage({
    id: 5,
    method: "tools/call",
    params: { name: "lockr_get_account", arguments: { accountId: "alice" } },
  });
  const alice = JSON.parse(aliceRes.result.content[0].text);
  assert.equal(alice.id, "alice");
  assert.equal(alice.alg, -7);

  const chRes = await handleRpcMessage({
    id: 6,
    method: "tools/call",
    params: {
      name: "lockr_compute_challenge",
      arguments: {
        accountId: "alice",
        toAddr: "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c",
        amountUgnot: 250000,
        memo: "mcp-test",
      },
    },
  });
  const ch = JSON.parse(chRes.result.content[0].text);
  assert.match(ch.challengeHex, /^[0-9a-f]{64}$/);

  const txRes = await handleRpcMessage({
    id: 7,
    method: "tools/call",
    params: {
      name: "lockr_build_relayer_tx",
      arguments: { func: "ExecuteTransfer", args: ["alice", '{"type":"webauthn.get"}'] },
    },
  });
  const tx = JSON.parse(txRes.result.content[0].text);
  assert.ok(tx.command.includes("ExecuteTransfer") && tx.command.includes("'"));

  const renderRes = await handleRpcMessage({
    id: 8,
    method: "tools/call",
    params: { name: "lockr_render_vault", arguments: { path: "alice" } },
  });
  const rendered = JSON.parse(renderRes.result.content[0].text);
  assert.ok(rendered.markdown.includes("Lockr Smart Account"));

  const errRes = await handleRpcMessage({ id: 9, method: "unknown/method" });
  assert.equal(errRes.error.code, -32601);
});
