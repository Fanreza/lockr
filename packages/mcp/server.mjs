#!/usr/bin/env node
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { SignetClient, buildGnokeyCallArgs, formatShellCommand } from "../sdk/index.mjs";

const client = new SignetClient();

export const TOOLS = [
  {
    name: "signet_get_stats",
    description: "Fetch live Signet v4 Passkey Smart Account protocol stats from Gno.land onyx-1.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "signet_get_domain_prefix",
    description: "Fetch the active chain-ID + realm-path domain separation prefix for Signet v4 challenges.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "signet_list_accounts",
    description: "List registered WebAuthn (NIST P-256 & Ed25519) Passkey Smart Accounts on onyx-1.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "signet_get_account",
    description: "Inspect a Passkey Smart Account's curve, balance, nonce, signCount, guardians, sessions, and audit log.",
    inputSchema: {
      type: "object",
      properties: { accountId: { type: "string" } },
      required: ["accountId"],
    },
  },
  {
    name: "signet_compute_challenge",
    description: "Compute the deterministic domain-separated 32-byte SHA-256 WebAuthn challenge for a Passkey transfer.",
    inputSchema: {
      type: "object",
      properties: {
        accountId: { type: "string" },
        toAddr: { type: "string" },
        amountUgnot: { type: "number" },
        memo: { type: "string" },
      },
      required: ["accountId", "toAddr", "amountUgnot"],
    },
  },
  {
    name: "signet_build_relayer_tx",
    description: "Build a ready-to-broadcast gnokey relayer command for any Signet v4 vault function.",
    inputSchema: {
      type: "object",
      properties: {
        func: { type: "string" },
        args: { type: "array", items: { type: "string" } },
        send: { type: "string" },
        keyName: { type: "string" },
      },
      required: ["func"],
    },
  },
  {
    name: "signet_render_vault",
    description: "Fetch native gnoweb Markdown rendering of Signet v4 vault or a specific Passkey account.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
    },
  },
];

export async function handleRpcMessage(msg) {
  const { id, method, params } = msg;
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "signet-mcp", version: "4.0.0" },
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call") {
    const { name, arguments: a = {} } = params || {};
    let data;
    if (name === "signet_get_stats") data = await client.getStats();
    else if (name === "signet_get_domain_prefix") data = { domainPrefix: await client.getDomainPrefix() };
    else if (name === "signet_list_accounts") data = await client.listAccounts();
    else if (name === "signet_get_account") data = await client.getAccount(a.accountId);
    else if (name === "signet_compute_challenge")
      data = { challengeHex: await client.computeTransferChallenge(a.accountId, a.toAddr, a.amountUgnot, a.memo || "") };
    else if (name === "signet_build_relayer_tx") {
      const cliArgs = buildGnokeyCallArgs({
        func: a.func,
        args: a.args || [],
        send: a.send || "",
        keyName: a.keyName || "relayer",
      });
      data = { command: formatShellCommand("gnokey", cliArgs), args: cliArgs };
    } else if (name === "signet_render_vault") data = { markdown: await client.renderVault(a.path || "") };
    else throw new Error(`Unknown tool: ${name}`);

    return {
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] },
    };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", async (line) => {
    if (!line.trim()) return;
    let reqId = null;
    try {
      const req = JSON.parse(line);
      if (req.id === undefined) return;
      reqId = req.id;
      const res = await handleRpcMessage(req);
      process.stdout.write(JSON.stringify(res) + "\n");
    } catch (err) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: reqId, error: { code: -32603, message: err.message } }) + "\n"
      );
    }
  });
}
