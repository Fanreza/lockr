import { spawnSync } from "node:child_process";

const GNOKEY = "C:\\Users\\rezar\\go\\bin\\gnokey.exe";
const VAULT = "gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/vault";
const RPC = "https://rpc.latest.testnets.gno.land:443";

function callVault(fn, args, gasWanted = "600000000") {
  console.log(`\n=== ${fn} ===`);
  const res = spawnSync(
    GNOKEY,
    [
      "maketx",
      "call",
      "-insecure-password-stdin",
      "-pkgpath",
      VAULT,
      "-func",
      fn,
      "-gas-fee",
      "5000000ugnot",
      "-gas-wanted",
      gasWanted,
      "-broadcast",
      "-chainid",
      "onyx-1",
      "-remote",
      RPC,
      ...args.map((a) => `-args=${a}`),
      "user-onyx",
    ],
    { input: "byline-onyx-local\n", encoding: "utf8" }
  );
  if (res.stdout) console.log(res.stdout);
  if (res.stderr) console.error(res.stderr);
  if (res.status !== 0) process.exit(res.status ?? 1);
}

// Live NIST P-256 WebAuthn Passkey Transfer on onyx-1!
callVault("ExecuteTransfer", [
  "alice",
  "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c",
  "1000000",
  "coffee",
  "a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
  JSON.stringify({
    type: "webauthn.get",
    challenge: "p3q4WOH1JcJxLIxTyn5GD54WHhVRclZMRvLK36dmGn8",
    origin: "https://signet.gno.land",
    crossOrigin: false,
  }),
  "304402205294ac880a5bf731ac32a3fd1c63d5a1c823b0ee5ec5a8c191f232f620324e96022057df850ab8f6906295a6fd41ad8a3bdb4281ced68a76b643946337075502582e",
]);
