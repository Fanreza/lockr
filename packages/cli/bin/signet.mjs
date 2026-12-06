#!/usr/bin/env node
import { SignetClient, buildGnokeyCallArgs, formatShellCommand } from "../../sdk/index.mjs";

const client = new SignetClient();
const args = process.argv.slice(2);
const cmd = args[0];

async function main() {
  if (!cmd || cmd === "-h" || cmd === "--help") {
    console.log(`Signet CLI v4 (Native WebAuthn P-256 & Ed25519 Smart Accounts on Gno.land onyx-1)

Usage:
  signet stats
  signet domain
  signet accounts
  signet account <id>
  signet challenge <id> <toAddr> <amountUgnot> [memo]
  signet batch-challenge <id> <recipientsCSV> <amountsCSV> [memo]
  signet build-tx <func> [arg1 arg2 ...]
`);
    return;
  }
  if (cmd === "stats") {
    console.log(JSON.stringify(await client.getStats(), null, 2));
    return;
  }
  if (cmd === "domain") {
    console.log(await client.getDomainPrefix());
    return;
  }
  if (cmd === "accounts") {
    console.log(JSON.stringify(await client.listAccounts(), null, 2));
    return;
  }
  if (cmd === "account") {
    console.log(JSON.stringify(await client.getAccount(args[1] || "alice"), null, 2));
    return;
  }
  if (cmd === "challenge") {
    if (args.length < 4 || Number.isNaN(Number(args[3]))) {
      throw new Error("Usage: signet challenge <id> <toAddr> <amountUgnot> [memo]");
    }
    console.log(await client.computeTransferChallenge(args[1], args[2], Number(args[3]), args[4] || ""));
    return;
  }
  if (cmd === "batch-challenge") {
    if (args.length < 4) {
      throw new Error("Usage: signet batch-challenge <id> <recipientsCSV> <amountsCSV> [memo]");
    }
    console.log(await client.computeBatchTransferChallenge(args[1], args[2], args[3], args[4] || ""));
    return;
  }
  if (cmd === "build-tx") {
    if (args.length < 2) {
      throw new Error("Usage: signet build-tx <func> [arg1 arg2 ...]");
    }
    const cliArgs = buildGnokeyCallArgs({ func: args[1], args: args.slice(2) });
    console.log(formatShellCommand("gnokey", cliArgs));
    return;
  }
  console.error("Unknown command:", cmd);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error("Signet CLI error:", err.message);
  process.exitCode = 1;
});
