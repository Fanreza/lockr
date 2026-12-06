import test from "node:test";
import assert from "node:assert/strict";
import { handleRpcMessage, TOOLS } from "./server.mjs";

test("Signet v3 MCP server supports initialize, all 7 tools, and error handling against live onyx-1", async () => {
  assert.equal(TOOLS.length, 7);

  // 1. initialize
  const initRes = await handleRpcMessage({ id: 0, method: "initialize" });
  assert.equal(initRes.result.serverInfo.name, "signet-mcp");

  // 2. tools/list
  const listRes = await handleRpcMessage({ id: 1, method: "tools/list" });
  assert.equal(listRes.result.tools.length, 7);

  // 3. signet_get_stats
  const statsRes = await handleRpcMessage({
    id: 2,
    method: "tools/call",
    params: { name: "signet_get_stats", arguments: {} },
  });
  const stats = JSON.parse(statsRes.result.content[0].text);
  assert.ok(stats.accounts >= 2);

  // 4. signet_get_domain_prefix
  const domRes = await handleRpcMessage({
    id: 3,
    method: "tools/call",
    params: { name: "signet_get_domain_prefix", arguments: {} },
  });
  const dom = JSON.parse(domRes.result.content[0].text);
  assert.ok(dom.domainPrefix.startsWith("signet:v3:onyx-1:"));

  // 5. signet_list_accounts
  const acctsRes = await handleRpcMessage({
    id: 4,
    method: "tools/call",
    params: { name: "signet_list_accounts", arguments: {} },
  });
  const accts = JSON.parse(acctsRes.result.content[0].text);
  assert.ok(Array.isArray(accts) && accts.length >= 2);

  // 6. signet_get_account
  const aliceRes = await handleRpcMessage({
    id: 5,
    method: "tools/call",
    params: { name: "signet_get_account", arguments: { accountId: "alice" } },
  });
  const alice = JSON.parse(aliceRes.result.content[0].text);
  assert.equal(alice.id, "alice");
  assert.equal(alice.alg, -7);

  // 7. signet_compute_challenge
  const chRes = await handleRpcMessage({
    id: 6,
    method: "tools/call",
    params: {
      name: "signet_compute_challenge",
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

  // 8. signet_build_relayer_tx (verify JSON shell quoting)
  const txRes = await handleRpcMessage({
    id: 7,
    method: "tools/call",
    params: {
      name: "signet_build_relayer_tx",
      arguments: { func: "ExecuteTransfer", args: ["alice", '{"type":"webauthn.get"}'] },
    },
  });
  const tx = JSON.parse(txRes.result.content[0].text);
  assert.ok(tx.command.includes("ExecuteTransfer") && tx.command.includes("'"));

  // 9. signet_render_vault
  const renderRes = await handleRpcMessage({
    id: 8,
    method: "tools/call",
    params: { name: "signet_render_vault", arguments: { path: "alice" } },
  });
  const rendered = JSON.parse(renderRes.result.content[0].text);
  assert.ok(rendered.markdown.includes("Signet Smart Account"));

  // 10. unknown method returns JSON-RPC -32601
  const errRes = await handleRpcMessage({ id: 9, method: "unknown/method" });
  assert.equal(errRes.error.code, -32601);
});
