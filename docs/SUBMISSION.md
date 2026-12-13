# Lockr: Product & Submission Overview

## Summary
Lockr is a pure-Gno **Passkey Smart Account** and **Account Abstraction** infrastructure protocol for Gno.land (`onyx-1` and `gnoland-1`). Users create and control non-custodial Smart Accounts directly with Apple TouchID, FaceID, Windows Hello, Android Keystore, or YubiKey hardware authenticators using pure-Gno **NIST P-256 (`secp256r1`)** and **Ed25519** W3C WebAuthn verification, with zero browser extensions or seed phrases.

## Key Capabilities
1. **Pure-Gno NIST P-256 Split-Comb (`p/lockr/v2/p256`):** Compact 30-point Split-Comb + Montgomery batch inversion drops single P-256 WebAuthn verification from ~2.57B gas to ~431M-442M gas (**5.96x speedup**), verified against 104+ official NIST CAVP and Google Wycheproof test vectors.
2. **O(log N) AVL Vault & GRC20 Custody (`p/lockr/v3/avl`, `r/lockr/v3/vault`):** Deterministic self-balancing AVL trees for accounts, registration sequence, and GRC20 `LKR` token custody (`r/lockr/v2/lkr_token`).
3. **4-Second Gasless Passkey Relayer (`/api/relay`):** Serverless paymaster sponsoring `CreateAccount`, `ExecuteTransfer` (GNOT), `ExecuteLKRTransfer` (GRC20), `ExecuteBatchTransfer`, `AddSessionKey`, `ExecuteSessionTransfer`, `RevokeSessionKey`, `ConfigureGuardians`, and `AuthorizeAction`.
4. **Scoped Ed25519 Session Keys & 2-of-N Guardian Recovery:** ~8M-gas zero-prompt session transfers bounded by `MaxPerTx`, `Allowance`, and `ExpiryHeight`, plus timelocked 2-of-N social recovery that auto-revokes active sessions.
5. **Universal Cross-Realm `AuthorizeAction`:** Any third-party Gno realm (`r/lockr/examples/passkey_gate`) can verify a user's hardware Passkey signature bound to `cur.Previous().PkgPath()` in a single line.
6. **Developer & AI Tooling:** Developer Console (`Acme App` workspace, Policy Engine, API credentials), `@lockr/sdk`, `@lockr/cli`, and 7-tool `@lockr/mcp` server.

## Media Assets
- **Banner (`1600x900`):** `docs/lockr-banner.png`
- **Thumbnail (`1280x720`):** `docs/lockr-thumbnail.png`
- **Demo Script:** `docs/DEMO_SCRIPT.md`

## Deployed Paths (`g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x`)
- `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/p256` (active on `onyx-1`)
- `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/webauthn` (active on `onyx-1`)
- `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/lkr_token` (active on `onyx-1`)
- `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/vault` (active on `onyx-1`)
- `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/examples/passkey_gate` (active on `onyx-1`)
- `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/avl` (v3 package)
- `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault` (v3 AVL vault)

## Mainnet Switching (`gnoland-1`)
- Run `node scripts/deploy.mjs --network gnoland-1`
- Set `LOCKR_CHAIN_ID=gnoland-1`, `LOCKR_RPC_URL=https://rpc.gno.land:443`, `VITE_GNO_CHAIN_ID=gnoland-1`, `VITE_GNO_RPC=https://rpc.gno.land`, `VITE_GNOWEB_URL=https://gno.land`
