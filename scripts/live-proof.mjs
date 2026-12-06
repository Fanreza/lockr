#!/usr/bin/env node
/**
 * Signet v4 live deployment & end-to-end cryptographic proof runner for Gno.land (onyx-1).
 *
 * Environment variables (never commit secrets):
 *   GNOKEY_BIN       Path to gnokey binary (default: "gnokey" on PATH)
 *   GNOKEY_ACCOUNT   Local gnokey key name (default: "user-onyx")
 *   GNOKEY_PASSWORD  Local gnokey keystore passphrase (required)
 *   GNO_CHAIN_ID     Target chain ID (default: "onyx-1")
 *   GNO_RPC          Target RPC endpoint (default: "https://rpc.latest.testnets.gno.land")
 */
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const GNOKEY = process.env.GNOKEY_BIN || "gnokey";
const KEY_NAME = process.env.GNOKEY_ACCOUNT || "user-onyx";
const PASSWORD = process.env.GNOKEY_PASSWORD || "";
const CHAIN_ID = process.env.GNO_CHAIN_ID || "onyx-1";
const RPC = process.env.GNO_RPC || "https://rpc.latest.testnets.gno.land";
const NAMESPACE = process.env.SIGNET_NAMESPACE || "g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38";

const P256_PATH = `gno.land/p/${NAMESPACE}/signet/v3/p256`;
const WEBAUTHN_PATH = `gno.land/p/${NAMESPACE}/signet/v3/webauthn`;
const VAULT_PATH = `gno.land/r/${NAMESPACE}/signet/v4/vault`;
const DOMAIN = `signet:v4:${CHAIN_ID}:${VAULT_PATH}:`;

const BOB = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
const CHARLIE = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
const RPID = "signet.gno.land";
const ORIGIN = "https://signet.gno.land";

if (!PASSWORD) {
  console.error("Error: GNOKEY_PASSWORD environment variable is required.");
  process.exit(1);
}

function runGnokey(args) {
  const res = spawnSync(GNOKEY, args, {
    input: PASSWORD + "\n",
    encoding: "utf8",
  });
  const out = (res.stdout || "") + (res.stderr || "");
  if (res.status !== 0) {
    throw new Error(`gnokey failed (exit ${res.status}):\n${out}`);
  }
  return out;
}

function addPkg(dirRel, pkgPath) {
  console.log(`\n>>> Deploying ${pkgPath} ...`);
  const out = runGnokey([
    "maketx", "addpkg",
    "-pkgpath", pkgPath,
    "-pkgdir", path.join(ROOT, dirRel),
    "-gas-fee", "1000000ugnot",
    "-gas-wanted", "80000000",
    "-broadcast",
    "-chainid", CHAIN_ID,
    "-remote", RPC,
    "-insecure-password-stdin",
    KEY_NAME,
  ]);
  console.log(out.trim());
}

function callVault(funcName, args, { send = "", gasWanted = "900000000" } = {}) {
  console.log(`\n>>> ${funcName}(${args[0] || ""}) ...`);
  const cliArgs = [
    "maketx", "call",
    "-pkgpath", VAULT_PATH,
    "-func", funcName,
  ];
  for (const a of args) {
    cliArgs.push(`-args=${a}`);
  }
  if (send) {
    cliArgs.push("-send", send);
  }
  cliArgs.push(
    "-gas-fee", "1000000ugnot",
    "-gas-wanted", gasWanted,
    "-broadcast",
    "-chainid", CHAIN_ID,
    "-remote", RPC,
    "-insecure-password-stdin",
    KEY_NAME,
  );
  const out = runGnokey(cliArgs);
  console.log(out.trim());
  return out;
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest();
}

function makeAuthData(rpId, flags, signCount) {
  const b = Buffer.alloc(37);
  sha256(Buffer.from(rpId)).copy(b, 0);
  b[32] = flags;
  b.writeUInt32BE(signCount, 33);
  return b;
}

function signES256(privKey, challengeBuf, signCount) {
  const ad = makeAuthData(RPID, 0x05, signCount);
  const cd = JSON.stringify({
    type: "webauthn.get",
    challenge: challengeBuf.toString("base64url"),
    origin: ORIGIN,
    crossOrigin: false,
  });
  const msg = Buffer.concat([ad, sha256(Buffer.from(cd))]);
  const sig = crypto.sign("sha256", msg, privKey);
  return { adHex: ad.toString("hex"), cd, sigHex: sig.toString("hex") };
}

function signEd25519Assertion(privKey, challengeBuf, signCount) {
  const ad = makeAuthData(RPID, 0x05, signCount);
  const cd = JSON.stringify({
    type: "webauthn.get",
    challenge: challengeBuf.toString("base64url"),
    origin: ORIGIN,
    crossOrigin: false,
  });
  const msg = Buffer.concat([ad, sha256(Buffer.from(cd))]);
  const sig = crypto.sign(null, msg, privKey);
  return { adHex: ad.toString("hex"), cd, sigHex: sig.toString("hex") };
}

const mode = process.argv[2] || "--prove";

if (mode === "--deploy") {
  addPkg("gno/p/signet/p256", P256_PATH);
  addPkg("gno/p/signet/webauthn", WEBAUTHN_PATH);
  addPkg("gno/r/signet/vault", VAULT_PATH);
  console.log("\nAll 3 Signet v4 packages deployed cleanly!");
} else if (mode === "--deploy-vault") {
  addPkg("gno/r/signet/vault", VAULT_PATH);
  console.log("\nSignet v4 vault deployed cleanly!");
} else {
  const ec = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const ecSpki = ec.publicKey.export({ type: "spki", format: "der" });
  const ecPubHex = ecSpki.subarray(ecSpki.length - 65).toString("hex");

  const edPass = crypto.generateKeyPairSync("ed25519");
  const edPassSpki = edPass.publicKey.export({ type: "spki", format: "der" });
  const edPassHex = edPassSpki.subarray(edPassSpki.length - 32).toString("hex");

  const edSess = crypto.generateKeyPairSync("ed25519");
  const edSessSpki = edSess.publicKey.export({ type: "spki", format: "der" });
  const edSessHex = edSessSpki.subarray(edSessSpki.length - 32).toString("hex");

  // 1. Create ES256 account "alice" (5 GNOT)
  callVault("CreateAccount", ["alice", RPID, ORIGIN, "-7", ecPubHex, "true"], {
    send: "5000000ugnot",
    gasWanted: "900000000",
  });

  // 2. ExecuteTransfer (ES256 P-256, 1 GNOT -> Bob)
  const ch1 = sha256(Buffer.from(`${DOMAIN}transfer:alice:0:${BOB}:1000000:coffee`));
  const s1 = signES256(ec.privateKey, ch1, 1);
  callVault("ExecuteTransfer", ["alice", BOB, "1000000", "coffee", s1.adHex, s1.cd, s1.sigHex], {
    gasWanted: "900000000",
  });

  // 3. ExecuteBatchTransfer (ES256 P-256, 0.2 + 0.3 GNOT -> Bob & Charlie in 1 tap)
  const ch2 = sha256(Buffer.from(`${DOMAIN}batch_transfer:alice:1:${BOB},${CHARLIE}:200000,300000:split`));
  const s2 = signES256(ec.privateKey, ch2, 2);
  callVault("ExecuteBatchTransfer", ["alice", `${BOB},${CHARLIE}`, "200000,300000", "split", s2.adHex, s2.cd, s2.sigHex], {
    gasWanted: "900000000",
  });

  // 4. AddSessionKey + ExecuteSessionTransfer + RevokeSessionKey
  const ch3 = sha256(Buffer.from(`${DOMAIN}add_session:alice:2:agent1:${edSessHex}:500000:1000000:99999999`));
  const s3 = signES256(ec.privateKey, ch3, 3);
  callVault("AddSessionKey", ["alice", "agent1", edSessHex, "500000", "1000000", "99999999", s3.adHex, s3.cd, s3.sigHex], {
    gasWanted: "900000000",
  });

  const sessMsg = `${DOMAIN}session_transfer:alice:agent1:0:${BOB}:250000:api`;
  const sessSig = crypto.sign(null, Buffer.from(sessMsg), edSess.privateKey).toString("hex");
  callVault("ExecuteSessionTransfer", ["alice", "agent1", BOB, "250000", "api", sessSig], {
    gasWanted: "50000000",
  });

  const ch4 = sha256(Buffer.from(`${DOMAIN}revoke_session:alice:3:agent1`));
  const s4 = signES256(ec.privateKey, ch4, 4);
  callVault("RevokeSessionKey", ["alice", "agent1", s4.adHex, s4.cd, s4.sigHex], {
    gasWanted: "900000000",
  });

  // 5. ConfigureGuardians (with deployer as Guardian 1 + Bob as Guardian 2) -> ApproveRecovery (1/2 vote) -> CancelRecovery
  const guardiansCSV = `${NAMESPACE},${BOB}`;
  const ch5 = sha256(Buffer.from(`${DOMAIN}guardians:alice:4:${guardiansCSV}`));
  const s5 = signES256(ec.privateKey, ch5, 5);
  callVault("ConfigureGuardians", ["alice", guardiansCSV, s5.adHex, s5.cd, s5.sigHex], {
    gasWanted: "900000000",
  });

  callVault("ApproveRecovery", ["alice", "-8", edPassHex], {
    gasWanted: "50000000",
  });

  const ch6 = sha256(Buffer.from(`${DOMAIN}cancel_recovery:alice:5`));
  const s6 = signES256(ec.privateKey, ch6, 6);
  callVault("CancelRecovery", ["alice", s6.adHex, s6.cd, s6.sigHex], {
    gasWanted: "900000000",
  });

  // 6. Create & Execute EdDSA (Ed25519) Passkey Account "eduser"
  callVault("CreateAccount", ["eduser", RPID, ORIGIN, "-8", edPassHex, "true"], {
    send: "1000000ugnot",
    gasWanted: "50000000",
  });
  const chEd = sha256(Buffer.from(`${DOMAIN}transfer:eduser:0:${BOB}:250000:ed-passkey`));
  const sEd = signEd25519Assertion(edPass.privateKey, chEd, 1);
  callVault("ExecuteTransfer", ["eduser", BOB, "250000", "ed-passkey", sEd.adHex, sEd.cd, sEd.sigHex], {
    gasWanted: "50000000",
  });

  console.log("\nALL 11 LIVE ONYX-1 PROOFS EXECUTED SUCCESSFULLY!");
}
