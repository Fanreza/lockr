import fs from "node:fs";
import crypto from "node:crypto";
import { GnoJSONRPCProvider, GnoWallet } from "../web/node_modules/@gnolang/gno-js-client/dist/index.mjs";
import { TransactionEndpoint } from "../web/node_modules/@gnolang/tm2-js-client/dist/index.mjs";

const args = process.argv.slice(2);
const netIdx = args.indexOf("--network");
const network = netIdx >= 0 && args[netIdx + 1] ? args[netIdx + 1] : "onyx-1";
const RPC_URL = network === "gnoland-1" ? "https://rpc.gno.land:443" : "https://rpc.onyx.testnets.gno.land:443";
const GNOWEB_BASE = network === "gnoland-1" ? "https://gno.land" : "https://onyx.testnets.gno.land";
const NAMESPACE = process.env.LOCKR_NAMESPACE || "g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x";
const VAULT_PATH = `gno.land/r/${NAMESPACE}/lockr/v3/vault`;
const DOMAIN = `lockr:v3:${network}:${VAULT_PATH}:`;

const RPID = "lockr.gno.land";
const ORIGIN = "https://lockr.gno.land";
const BOB = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
const CHARLIE = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest();
}

function signES256(privKey, challengeBuf, signCount) {
  const ad = Buffer.alloc(37);
  sha256(Buffer.from(RPID)).copy(ad, 0);
  ad[32] = 0x05;
  ad.writeUInt32BE(signCount, 33);
  const cd = JSON.stringify({
    type: "webauthn.get",
    challenge: challengeBuf.toString("base64url"),
    origin: ORIGIN,
    crossOrigin: false,
  });
  const sig = crypto.sign("sha256", Buffer.concat([ad, sha256(Buffer.from(cd))]), privKey).toString("hex");
  return { ad: ad.toString("hex"), cd, sig };
}

function signEd(privKey, challengeBuf, signCount) {
  const ad = Buffer.alloc(37);
  sha256(Buffer.from(RPID)).copy(ad, 0);
  ad[32] = 0x05;
  ad.writeUInt32BE(signCount, 33);
  const cd = JSON.stringify({
    type: "webauthn.get",
    challenge: challengeBuf.toString("base64url"),
    origin: ORIGIN,
    crossOrigin: false,
  });
  const sig = crypto.sign(null, Buffer.concat([ad, sha256(Buffer.from(cd))]), privKey).toString("hex");
  return { ad: ad.toString("hex"), cd, sig };
}

async function call(wallet, fn, callArgs, { sendUgnot = 0, gasWanted = 900_000_000n } = {}) {
  const funds = sendUgnot > 0 ? new Map([["ugnot", sendUgnot]]) : undefined;
  const res = await wallet.callMethod(
    VAULT_PATH,
    fn,
    callArgs,
    TransactionEndpoint.BROADCAST_TX_COMMIT,
    funds,
    new Map([["ugnot", 10_000_000]]),
    { gas_wanted: gasWanted, gas_fee: "1000000ugnot" }
  );
  const err = res?.check_tx?.ResponseBase?.Error || res?.deliver_tx?.ResponseBase?.Error;
  if (err) throw new Error(`${fn}(${callArgs[0]}) failed: ${JSON.stringify(err)}`);
  console.log(`  TX OK ${fn}(${callArgs[0]}) | height=${res?.height} | gas=${res?.deliver_tx?.GasUsed} | hash=${res?.hash}`);
  return res;
}

async function main() {
  const hex = (process.env.LOCKR_PRIVKEY || fs.readFileSync("D:\\gno 2 pkey.txt", "utf8")).trim().replace(/^0x/i, "");
  const privBytes = Uint8Array.from(Buffer.from(hex, "hex"));
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const wallet = await GnoWallet.fromPrivateKey(privBytes, { addressPrefix: "g" });
  wallet.connect(provider);
  const relayerAddr = await wallet.getAddress();

  const ec = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const ecSpki = ec.publicKey.export({ type: "spki", format: "der" });
  const ecPubHex = ecSpki.subarray(ecSpki.length - 65).toString("hex");

  const edCarol = crypto.generateKeyPairSync("ed25519");
  const edCarolHex = edCarol.publicKey.export({ type: "spki", format: "der" }).subarray(12).toString("hex");
  const edSess = crypto.generateKeyPairSync("ed25519");
  const edSessHex = edSess.publicKey.export({ type: "spki", format: "der" }).subarray(12).toString("hex");

  console.log(`=== EXECUTING 11 LIVE LOCKR V3 PROOFS ON ${network} ===`);

  // 1. CreateAccount (alice, ES256, 5 GNOT)
  await call(wallet, "CreateAccount", ["alice", RPID, ORIGIN, "-7", ecPubHex, "true"], { sendUgnot: 5_000_000 });

  // 2. ExecuteTransfer (alice -> BOB, 0.5 GNOT, nonce 0)
  const ch2 = sha256(Buffer.from(`${DOMAIN}transfer:alice:0:${BOB}:500000:welcome`));
  const s2 = signES256(ec.privateKey, ch2, 1);
  await call(wallet, "ExecuteTransfer", ["alice", BOB, "500000", "welcome", s2.ad, s2.cd, s2.sig]);

  // 3. ExecuteBatchTransfer (alice -> BOB + CHARLIE, nonce 1)
  const ch3 = sha256(Buffer.from(`${DOMAIN}batch_transfer:alice:1:${BOB},${CHARLIE}:150000,150000:batch`));
  const s3 = signES256(ec.privateKey, ch3, 2);
  await call(wallet, "ExecuteBatchTransfer", ["alice", `${BOB},${CHARLIE}`, "150000,150000", "batch", s3.ad, s3.cd, s3.sig]);

  // 4. FaucetLKRToAccount (100 LKR -> alice)
  await call(wallet, "FaucetLKRToAccount", ["alice", "100000000"], { gasWanted: 50_000_000n });

  // 5. ExecuteLKRTransfer (alice -> BOB, 25 LKR, nonce 2)
  const ch5 = sha256(Buffer.from(`${DOMAIN}grc20_transfer:alice:2:LKR:${BOB}:25000000:lkr-pay`));
  const s5 = signES256(ec.privateKey, ch5, 3);
  await call(wallet, "ExecuteLKRTransfer", ["alice", BOB, "25000000", "lkr-pay", s5.ad, s5.cd, s5.sig]);

  // 6. ExecuteTransferWithRelayerFee (EIP-4337 Paymaster, nonce 3)
  const ch6 = sha256(Buffer.from(`${DOMAIN}relayed_transfer:alice:3:${BOB}:200000:50000:gasless`));
  const s6 = signES256(ec.privateKey, ch6, 4);
  await call(wallet, "ExecuteTransferWithRelayerFee", ["alice", BOB, "200000", "50000", "gasless", s6.ad, s6.cd, s6.sig]);

  // 7. AuthorizeAction (cross-realm style ES256 hook, nonce 4)
  const ch7 = sha256(Buffer.from(`${DOMAIN}action:alice:4:${relayerAddr}:dao.vote:prop1:yes`));
  const s7 = signES256(ec.privateKey, ch7, 5);
  await call(wallet, "AuthorizeAction", ["alice", "dao.vote", "prop1:yes", s7.ad, s7.cd, s7.sig]);

  // 8. CreateAccount (carol, Ed25519, 1 GNOT)
  await call(wallet, "CreateAccount", ["carol", RPID, ORIGIN, "-8", edCarolHex, "true"], { sendUgnot: 1_000_000, gasWanted: 50_000_000n });

  // 9. AddSessionKey (carol, bot1, nonce 0)
  const ch9 = sha256(Buffer.from(`${DOMAIN}add_session:carol:0:bot1:${edSessHex}:200000:500000:99999999`));
  const s9 = signEd(edCarol.privateKey, ch9, 1);
  await call(wallet, "AddSessionKey", ["carol", "bot1", edSessHex, "200000", "500000", "99999999", s9.ad, s9.cd, s9.sig], { gasWanted: 50_000_000n });

  // 10. ExecuteSessionTransfer (carol, bot1, skNonce 0)
  const sMsg = `${DOMAIN}session_transfer:carol:bot1:0:${BOB}:100000:bot-tx`;
  const sSig = crypto.sign(null, Buffer.from(sMsg), edSess.privateKey).toString("hex");
  await call(wallet, "ExecuteSessionTransfer", ["carol", "bot1", BOB, "100000", "bot-tx", sSig], { gasWanted: 50_000_000n });

  // 11. ConfigureGuardians (carol, nonce 1)
  const ch11 = sha256(Buffer.from(`${DOMAIN}guardians:carol:1:${BOB},${CHARLIE}`));
  const s11 = signEd(edCarol.privateKey, ch11, 2);
  await call(wallet, "ConfigureGuardians", ["carol", `${BOB},${CHARLIE}`, s11.ad, s11.cd, s11.sig], { gasWanted: 50_000_000n });

  const gnowebRes = await fetch(`${GNOWEB_BASE}/r/${NAMESPACE}/lockr/v3/vault`);
  console.log(`\nGNOWEB ${GNOWEB_BASE}/r/${NAMESPACE}/lockr/v3/vault -> HTTP ${gnowebRes.status}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
