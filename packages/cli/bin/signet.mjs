#!/usr/bin/env node
import { SignetClient } from "../../sdk/index.mjs";

const client = new SignetClient();
const args = process.argv.slice(2);
const cmd = args[0];

async function main() {
  if (!cmd || cmd === "-h" || cmd === "--help") {
    console.log(`Signet CLI v1 (Native WebAuthn P-256 Smart Accounts on Gno.land onyx-1)

Usage:
  signet stats
  signet accounts
  signet account <id>
  signet challenge <id> <toAddr> <amountUgnot> [memo]
`);
    return;
  }
  if (cmd === "stats") {
    console.log(JSON.stringify(await client.getStats(), null, 2));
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
    const ch = await client.computeTransferChallenge(args[1], args[2], Number(args[3]), args[4] || "");
    console.log(ch);
    return;
  }
  console.error("Unknown command:", cmd);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error("Signet CLI error:", err.message);
  process.exitCode = 1;
});
