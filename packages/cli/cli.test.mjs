import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { startMockAbciServer } from "../sdk/test-mock-rpc.mjs";

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(import.meta.dirname, "bin/lockr.mjs");

let mockServer = null;
let rpcUrl = process.env.LOCKR_RPC_URL || "";

before(async () => {
  if (!rpcUrl) {
    mockServer = await startMockAbciServer();
    rpcUrl = mockServer.url;
  }
});

after(async () => {
  if (mockServer) {
    await mockServer.close();
  }
});

async function runCli(args) {
  const { stdout } = await execFileAsync(process.execPath, [CLI_PATH, ...args], {
    env: { ...process.env, LOCKR_RPC_URL: rpcUrl },
    encoding: "utf8",
  });
  return stdout;
}

test("lockr stats returns live metrics", async () => {
  const out = JSON.parse(await runCli(["stats"]));
  assert.ok(out.accounts >= 2);
  assert.ok(out.transactions >= 3);
});

test("lockr account alice returns Passkey Smart Account JSON", async () => {
  const out = JSON.parse(await runCli(["account", "alice"]));
  assert.equal(out.id, "alice");
  assert.equal(out.alg, -7);
});
