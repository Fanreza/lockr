import test from "node:test";
import assert from "node:assert/strict";
import { handleRpcMessage, TOOLS } from "./server.mjs";

test("Signet v2 MCP server exposes 7 tools and queries live onyx-1 state", async () => {
  assert.equal(TOOLS.length, 7);

  const listRes = await handleRpcMessage({ id: 1, method: "tools/list" });
  assert.equal(listRes.result.tools.length, 7);

  const statsRes = await handleRpcMessage({
    id: 2,
    method: "tools/call",
    params: { name: "signet_get_stats", arguments: {} },
  });
  const stats = JSON.parse(statsRes.result.content[0].text);
  assert.ok(stats.accounts >= 2);

  const domRes = await handleRpcMessage({
    id: 3,
    method: "tools/call",
    params: { name: "signet_get_domain_prefix", arguments: {} },
  });
  const dom = JSON.parse(domRes.result.content[0].text);
  assert.ok(dom.domainPrefix.startsWith("signet:v2:onyx-1:"));

  const txRes = await handleRpcMessage({
    id: 4,
    method: "tools/call",
    params: { name: "signet_build_relayer_tx", arguments: { func: "ExecuteTransfer", args: ["alice"] } },
  });
  const tx = JSON.parse(txRes.result.content[0].text);
  assert.ok(tx.command.includes("ExecuteTransfer"));
});
