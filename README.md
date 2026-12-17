# Lockr

![Lockr Banner](./docs/lockr-banner.png)

**Pure-Gno NIST P-256 (`secp256r1`) & Ed25519 W3C WebAuthn Passkey Smart Accounts on Gno.land.**

Lockr turns Apple TouchID, FaceID, Windows Hello, Android Keystore, and YubiKey into native non-custodial Gno.land Smart Accounts with `O(log N)` AVL state, GNOT and GRC20 custody, atomic batch transfers, scoped Ed25519 session keys, timelocked 2-of-N guardian recovery, universal cross-realm `AuthorizeAction`, and a 4-second gasless relayer.

## Live Links

- **Mainnet Deployment (`gnoland-1`, 5/5 GPAS Passed):** [`https://gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v4/vault`](https://gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v4/vault) (`gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v4/vault`, Block `#2326891`)
- **Production App (Mainnet `gnoland-1`):** [https://lockr.aethereal.top/](https://lockr.aethereal.top/)
- **Interactive 2-Column Playground:** [https://lockr.aethereal.top/demo](https://lockr.aethereal.top/demo)
- **Developer Console:** [https://lockr.aethereal.top/dashboard](https://lockr.aethereal.top/dashboard)
- **Documentation (14 Guides):** [https://lockr.aethereal.top/docs](https://lockr.aethereal.top/docs)
- **Testnet Vault (`onyx-1` `v3`):** [`gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault`](https://onyx.testnets.gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault) (Block `#1858267`)

## Product Preview

| Passkey Smart Account | Scoped Ed25519 Sessions | 2-of-N Social Recovery | Developer Console |
| :---: | :---: | :---: | :---: |
| ![Smart Account](./web/public/docs/workbench-create.png) | ![Session Keys](./web/public/docs/workbench-sessions.png) | ![Guardians](./web/public/docs/workbench-guardians.png) | ![Console](./web/public/docs/console.png) |

---

## Architecture

- **`gno/p/lockr/v2/p256`**: Pure-Gno NIST P-256 (`secp256r1`) ECDSA verification using a 30-point Split-Comb + Montgomery batch inversion (**431M gas**, **5.96x faster** than naive Jacobian multiplication), tested against 104+ NIST CAVP & Google Wycheproof vectors.
- **`gno/p/lockr/v2/webauthn`**: W3C WebAuthn / FIDO2 `authenticatorData` + `clientDataJSON` parser with strict `rpIdHash`, `origin`, `crossOrigin: false`, `UP`/`UV` flags, and monotonic `signCount` anti-cloning.
- **`gno/p/lockr/v3/avl`**: Deterministic zero-dependency self-balancing `O(log N)` AVL tree.
- **`gno/r/lockr/v2/lkr_token`**: Standard GRC20 token (`LKR`, 6 decimals) with `Faucet` for live Passkey token transfers.
- **`gno/r/lockr/v3/vault`**: AVL-backed Passkey Smart Account vault supporting `CreateAccount`, `ExecuteTransfer`, `ExecuteLKRTransfer`, `ExecuteBatchTransfer`, `AddSessionKey`, `ExecuteSessionTransfer`, `RevokeSessionKey`, **trustless on-chain Policy Engine (`SetAccountPolicy`, `CheckTransferPolicy`, `GetAccountPolicyJSON` enforcing `MaxPerTxUgnot`, `Allowlist`, `Denylist`, emergency `Paused`, and chain-aware `17280`-block Mainnet `RecoveryDelayBlocks`)**, `ConfigureGuardians`, `ApproveRecovery`, `ExecuteRecovery`, `ExecuteTransferWithRelayerFee`, and universal cross-realm `AuthorizeAction`.
- **`web/`**: React 19 + Tailwind v4 + `@noble/ed25519` 2-Column Interactive Playground, multi-app Developer Console, 14-page Docs portal, multi-RPC failover, and serverless 9-action gasless relayer (`web/api/relay.mjs`).
- **`packages/sdk`, `packages/cli` & `packages/mcp`**: Zero-dependency `@lockr/sdk`, `@lockr/cli`, and 7-tool `@lockr/mcp` stdio server.

## Hybrid Gas & Security Model (Mainnet-Ready)

| Operation | Cryptographic Primitive | Measured Gas | Why It Works on Mainnet |
| :--- | :--- | :---: | :--- |
| **Root / High-Value / Policy / Recovery** | Hardware Passkey (NIST P-256 Split-Comb + Montgomery inversion) | `~431M gas` (**5.96x** vs naive Jacobian) | Used only for account activation, policy updates, guardian setup, and high-value root actions. 100% hardware-backed, zero centralized OAuth dependency. |
| **Daily dApp & AI Agent Transactions** | Delegated Ed25519 Session Key (`ExecuteSessionTransfer`) | **`~8M gas`** (**50x cheaper**) | Zero biometric prompts, bounded on-chain by `MaxPerTx`, `Allowance`, `ExpiryHeight`, and owner's `SetAccountPolicy` guardrails. |
| **Emergency & Recovery Protection** | On-Chain Policy Engine + Timelocked 2-of-N Guardians | `O(log N)` AVL | `SetAccountPolicy` enforces `MaxPerTx`, allowlist, denylist, and instant `Paused` freeze on-chain; `gnoland-1` defaults to `17280`-block (~24h) recovery timelock. |

---

## Verification

```bash
# Pure-Gno test suites & lint (AVL, Vault v3/v2, P-256 NIST/Wycheproof vectors, WebAuthn, LKR token)
cd gno
gno test -v ./p/lockr/... ./r/lockr/...
gno lint ./p/lockr/v2/... ./p/lockr/v3/... ./r/lockr/v2/... ./r/lockr/v3/... ./r/lockr/examples/...

# SDK, MCP & CLI test suites (7/7 SDK, 1/1 MCP, 2/2 CLI)
cd ..
node --test packages/sdk/sdk.test.mjs
node --test packages/mcp/mcp.test.mjs
node --test packages/cli/cli.test.mjs

# Relayer API unit tests (4/4), production build, & Playwright CTAP2 Passkey E2E (22/22)
cd web
node --test tests/relay.test.mjs
npm run build
node e2e/lockr.e2e.mjs
```

---

## Deployment (`onyx-1` / `gnoland-1`)

```bash
# Deploy v3 AVL + Vault to onyx-1
node scripts/deploy.mjs --network onyx-1 --only-v3

# Deploy full stack to gnoland-1 Mainnet
node scripts/deploy.mjs --network gnoland-1
```

See [docs/ADR.md](docs/ADR.md), [docs/INTEGRATION.md](docs/INTEGRATION.md), [docs/SUBMISSION.md](docs/SUBMISSION.md), and [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).
