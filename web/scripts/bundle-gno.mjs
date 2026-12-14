import { build } from "esbuild";

await build({
  stdin: {
    contents: 'export { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";',
    resolveDir: process.cwd(),
    loader: "js",
  },
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  minify: true,
  banner: {
    js: 'import { createRequire as __lockrReq } from "node:module"; const require = __lockrReq(import.meta.url);',
  },
  outfile: "api/_gno-client.mjs",
});
console.log("Bundled api/_gno-client.mjs cleanly for Node 20+ ESM.");
