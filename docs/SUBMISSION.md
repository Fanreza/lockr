![Lockr Banner](https://raw.githubusercontent.com/Fanreza/lockr/main/docs/lockr-banner.png)

**Lockr** is non-custodial Passkey smart account and account abstraction infrastructure built natively in pure Gno for Gno.land.
Any application can onboard users with Apple TouchID, FaceID, Windows Hello, Android Keystore, or YubiKey hardware biometrics using pure-Gno **NIST P-256 (`secp256r1`)** and **Ed25519** W3C WebAuthn verification, with **zero browser extensions**, **zero seed phrases**, and **zero upfront gas**.

- **Web App:** https://lockr-kappa.vercel.app/
- **Live Passkey Demo (`onyx-1`):** https://lockr-kappa.vercel.app/demo
- **Developer Console:** https://lockr-kappa.vercel.app/dashboard
- **Documentation:** https://lockr-kappa.vercel.app/docs
- **Source Code:** https://github.com/Fanreza/lockr

## The Problem
Mainstream users and AI agents hit three structural barriers on Gno.land today:
1. **Onboarding drop-off:** New users must install a browser extension, back up a 12-word seed phrase, and acquire GNOT for gas before making a single on-chain action.
2. **All-or-nothing signing:** Standard EOA wallets have no programmable spend caps, recipient allowlists, scoped session keys, or social recovery when a device is lost.
3. **Missing developer primitives:** Teams have no turnkey console, policy engine, webhook pipeline, or gasless relayer to manage embedded wallets across isolated apps.

## How It Works
Lockr is architected as **3 pure reusable Gno packages** and **3 composable realms** paired with a serverless gasless relayer and developer console:
- **Pure Packages (`p/lockr/*`):**
  - `v2/p256`: Pure-Gno NIST P-256 (`secp256r1`) Split-Comb verification with Montgomery batch inversion, cutting single WebAuthn verification from ~2.57B gas to ~431M gas (**5.96x speedup**), verified against 104+ NIST CAVP and Google Wycheproof test vectors.
  - `v2/webauthn`: Full W3C WebAuthn `authenticatorData` + `clientDataJSON` parser enforcing strict `RP ID`, `Origin`, user verification flags, and domain-separated SHA-256 challenges.
  - `v3/avl`: Deterministic self-balancing `O(log N)` AVL tree for bounded account storage and paginated reads.
- **Composable Realms (`r/lockr/*`):**
  - `v3/vault`: Non-custodial Passkey Smart Account vault supporting native GNOT, GRC20 custody, atomic multi-recipient batch transfers, scoped Ed25519 session keys, 2-of-N social recovery guardians, and universal cross-realm `AuthorizeAction`.
  - `v2/lkr_token`: Standard GRC20 token integrated into vault custody and sponsored testnet onboarding.
  - `examples/passkey_gate`: Reference third-party realm proving single-line cross-realm Passkey authorization bound to `cur.Previous().PkgPath()`.

## Key Capabilities
- **Gasless Hardware Passkey Wallets:** One biometric tap creates a NIST P-256 smart account on-chain via `/api/relay` with origin binding, replay-protected nonces, and signCount tracking.
- **Native GNOT, GRC20 & Atomic Batch Transfers:** Send native GNOT, GRC20 `LKR`, or multi-recipient batch payouts in a single biometric signature with zero gas paid by the end user.
- **Scoped Ed25519 Session Keys:** Authorize ~8M-gas zero-prompt session keys bounded by `MaxPerTx`, `Allowance`, and `ExpiryHeight` for high-frequency apps and AI agents, with instant on-chain revocation.
- **2-of-N Social Recovery & Cross-Realm Auth:** Configure recovery guardians on-chain so a lost device never locks funds, verify `AuthorizeAction` across realms, sign arbitrary messages, and unlock Passkey-gated Wallet Export.
- **Developer Console & Policy Engine:** Multi-app isolated workspaces with rotatable secrets, live Policy Engine guardrails (allowlist, denylist, spend caps, Dry-Run Simulator), Allowed Origins enforcement, daily Gas Sponsorship caps, real HMAC-SHA256 Webhooks, chronological Audit Logs, and JSON/CSV export.
- **Documentation, SDK, CLI & MCP:** 14-page documentation portal with instant search, zero-dependency `@lockr/sdk`, `@lockr/cli`, and a 7-tool `@lockr/mcp` server.

## What's Next
- **Gno.land Mainnet (`gnoland-1`) Launch:** Deploy the full Lockr `v3` package and realm suite to `gnoland-1` and switch the production relayer and console to mainnet settlement with `LOCKR_SPONSOR_UGNOT=0`.
- **Multi-Device Passkey Sync & Key Rotation:** Allow smart account holders to attach secondary hardware keys (phone + laptop + YubiKey) and rotate compromised credentials without changing their handle.
- **Cross-App Paymaster Billing & Gas Credits:** Add on-chain GNOT paymaster vaults so developer teams can top up per-app gas sponsorship balances directly on-chain with automated low-balance webhooks.
- **Plug-and-Play React & Vue Wallet Kit:** Publish drop-in `<LockrProvider>` and `<PasskeyButton>` UI components so any Gno.land dApp integrates Passkey login and gasless transactions in under five minutes.
- **Expanded Agent & MCP Workflows:** Add automated session-key budget renewal policies and multi-sig approval hooks for autonomous AI agents operating on Gno.land.

## Tech Stack
- **Smart Contracts:** Pure Gno (`gnovm`), 3 pure packages (`p256`, `webauthn`, `avl`) and 3 realms (`v3/vault`, `lkr_token`, `passkey_gate`), 78 contract tests (104+ NIST/Wycheproof vectors)
- **Frontend & Serverless API:** React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui, Framer Motion, WebAuthn API, Vercel Serverless Functions (`/api/relay`, `/api/auth`, `/api/console`, `/api/webhook-test`)
- **Developer & AI Tooling:** `@lockr/sdk`, `@lockr/cli`, and 7-tool `@lockr/mcp` stdio server

## On-Chain Deployments (`onyx-1`)
- **Namespace:** `g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x`
- **v3 AVL Vault & Package (`onyx-1`):**
  - `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/avl` (Block `1858266`)
  - `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault` (Block `1858267`)
- **Base Pure Packages & Token (`onyx-1`):**
  - `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/p256`
  - `gno.land/p/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/webauthn`
  - `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/lkr_token`
  - `gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/examples/passkey_gate`
- **Live Explorer (`gnoweb`):**
  - https://onyx.testnets.gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v3/vault
