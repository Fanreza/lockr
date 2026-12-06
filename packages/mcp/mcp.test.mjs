import test from "node:test";
import assert from "node:assert/strict";
import { handleRpcMessage, TOOLS } from "./server.mjs";

test("Signet MCP exposes 5 tools and queries live onyx-1 vault", async () => {
  const list = await handleRpcMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(list.result.tools.length, TOOLS.length);
  assert.equal(list.result.tools.length, 5);

  const res = await handleRpcMessage({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "signet_get_account", arguments: { accountId: "alice" } },
  });
  const acct = JSON.parse(res.result.content[0].text);
  assert.equal(acct.id, "alice");
  assert.equal(acct.alg, -7);
});
