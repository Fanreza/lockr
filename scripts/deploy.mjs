import fs from "node:fs";
import path from "node:path";
import { GnoJSONRPCProvider, GnoWallet } from "../web/node_modules/@gnolang/gno-js-client/dist/index.mjs";
import { TransactionEndpoint } from "../web/node_modules/@gnolang/tm2-js-client/dist/index.mjs";

const args = process.argv.slice(2);
const netIdx = args.indexOf("--network");
const network = netIdx >= 0 && args[netIdx + 1] ? args[netIdx + 1] : "onyx-1";
const onlyV3 = args.includes("--only-v3");

const NETWORKS = {
  local: {
    rpcUrl: "http://127.0.0.1:26657",
    gnowebUrl: "http://127.0.0.1:8888",
  },
  "onyx-1": {
    rpcUrl: "https://rpc.onyx.testnets.gno.land:443",
    gnowebUrl: "https://onyx.testnets.gno.land",
  },
  "gnoland-1": {
    rpcUrl: "https://rpc.gno.land:443",
    gnowebUrl: "https://gno.land",
  },
};

const cfg = NETWORKS[network];
if (!cfg) {
  console.error(`Unsupported network "${network}". Use "onyx-1" or "gnoland-1".`);
  process.exit(1);
}

const NAMESPACE = process.env.LOCKR_NAMESPACE || "g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x";
const BASE = path.resolve(import.meta.dirname, "../gno");

function loadPrivKeyHex() {
  const envHex = (process.env.LOCKR_PRIVKEY || "").trim().replace(/^0x/i, "");
  if (/^[0-9a-fA-F]{64}$/.test(envHex)) return envHex;
  const fallback = "D:\\gno 2 pkey.txt";
  if (fs.existsSync(fallback)) {
    const fileHex = fs.readFileSync(fallback, "utf8").trim().replace(/^0x/i, "");
    if (/^[0-9a-fA-F]{64}$/.test(fileHex)) return fileHex;
  }
  throw new Error("Missing LOCKR_PRIVKEY env var (64-char hex).");
}

function loadMemFiles(dir, rewriteMap = null) {
  return fs
    .readdirSync(dir)
    .filter((n) => (n.endsWith(".gno") || n === "gnomod.toml") && !n.endsWith("_test.gno"))
    .sort()
    .map((name) => {
      let body = fs.readFileSync(path.join(dir, name), "utf8");
      if (rewriteMap) {
        for (const [from, to] of rewriteMap) {
          body = body.split(from).join(to);
        }
      }
      return { name, body };
    });
}

async function deployPkg(wallet, name, pkgPath, dir, rewriteMap = null) {
  const files = loadMemFiles(dir, rewriteMap);
  for (const gasFee of ["200000ugnot", "1000000ugnot", "5000000ugnot"]) {
    const res = await wallet.deployPackage(
      { name, path: pkgPath, files },
      TransactionEndpoint.BROADCAST_TX_COMMIT,
      undefined,
      new Map([["ugnot", 35_000_000]]),
      { gas_wanted: 150_000_000n, gas_fee: gasFee }
    );
    const err = res?.check_tx?.ResponseBase?.Error || res?.deliver_tx?.ResponseBase?.Error;
    if (!err) {
      console.log(`  DEPLOY OK ${pkgPath} | fee=${gasFee} | height=${res?.height} | gas=${res?.deliver_tx?.GasUsed} | hash=${res?.hash}`);
      return;
    }
    const errStr = JSON.stringify(err);
    if (errStr.includes("already exists") || errStr.includes("PkgExistError")) {
      console.log(`  SKIP (already exists) ${pkgPath}`);
      return;
    }
    if (errStr.includes("InsufficientFee") || errStr.includes("min_gas_price") || errStr.includes("gas_fee")) {
      console.log(`  RETRY ${pkgPath} with higher fee (rejected ${gasFee})`);
      continue;
    }
    throw new Error(`Deploy ${pkgPath} failed: ${errStr}`);
  }
  throw new Error(`Deploy ${pkgPath} failed after fee retries`);
}

async function main() {
  const hex = loadPrivKeyHex();
  const privBytes = Uint8Array.from(Buffer.from(hex, "hex"));
  const provider = await GnoJSONRPCProvider.create(cfg.rpcUrl);
  const wallet = await GnoWallet.fromPrivateKey(privBytes, { addressPrefix: "g" });
  wallet.connect(provider);
  const addr = await wallet.getAddress();
  if (addr !== NAMESPACE) {
    throw new Error(`Wallet address mismatch: expected ${NAMESPACE}, got ${addr}`);
  }

  console.log(`=== DEPLOYING LOCKR TO ${network} (${cfg.rpcUrl}) as ${addr} ===`);
  if (args.includes("--v4")) {
    const rw = [
      [`/lockr/v2/p256`, `/lockr/v4/p256`],
      [`/lockr/v2/webauthn`, `/lockr/v4/webauthn`],
      [`/lockr/v3/vault`, `/lockr/v4/vault`],
    ];
    await deployPkg(wallet, "p256", `gno.land/p/${NAMESPACE}/lockr/v4/p256`, `${BASE}/p/lockr/v2/p256`, rw);
    await deployPkg(wallet, "webauthn", `gno.land/p/${NAMESPACE}/lockr/v4/webauthn`, `${BASE}/p/lockr/v2/webauthn`, rw);
    await deployPkg(wallet, "vault", `gno.land/r/${NAMESPACE}/lockr/v4/vault`, `${BASE}/r/lockr/v3/vault`, rw);
    console.log(`Done! Inspect at ${cfg.gnowebUrl}/r/${NAMESPACE}/lockr/v4/vault`);
    return;
  }
  if (!onlyV3) {
    await deployPkg(wallet, "p256", `gno.land/p/${NAMESPACE}/lockr/v2/p256`, `${BASE}/p/lockr/v2/p256`);
    await deployPkg(wallet, "webauthn", `gno.land/p/${NAMESPACE}/lockr/v2/webauthn`, `${BASE}/p/lockr/v2/webauthn`);
  }
  await deployPkg(wallet, "avl", `gno.land/p/${NAMESPACE}/lockr/v3/avl`, `${BASE}/p/lockr/v3/avl`);
  if (!onlyV3) {
    await deployPkg(wallet, "lkr_token", `gno.land/r/${NAMESPACE}/lockr/v2/lkr_token`, `${BASE}/r/lockr/v2/lkr_token`);
  }
  await deployPkg(wallet, "vault", `gno.land/r/${NAMESPACE}/lockr/v3/vault`, `${BASE}/r/lockr/v3/vault`);
  console.log(`Done! Inspect at ${cfg.gnowebUrl}/r/${NAMESPACE}/lockr/v3/vault`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
