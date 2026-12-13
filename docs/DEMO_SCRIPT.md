# Lockr Demo Shotlist & ElevenLabs v4 Voiceover Script

## 1. Multi-Actor Live Action Flow (Slow Pace, Zero Landing Page Fluff)

1. **Developer Console (`/dashboard` — App Builder):** Create app workspace, configure Policy Engine (`MaxPerTx`, `Allowance`), generate Agent Key & inspect SDK quick-install snippet.
2. **Passkey Creation (`/demo` `Create` tab — End User):** Enter handle (`alice`), trigger WebAuthn CTAP2 TouchID/Windows Hello, broadcast `CreateAccount` via gasless relayer, inspect 65-byte uncompressed P-256 public key and live `O(log N)` AVL state.
3. **Gasless GNOT & GRC20 Transfer (`/demo` `Send` tab — End User):** Sign hardware P-256 DER assertion to execute `ExecuteTransfer` (GNOT) and `ExecuteLKRTransfer` (GRC20 `LKR`), watch balance and monotonic `signCount` update live.
4. **Atomic Batch Transfer (`/demo` `Batch` tab — End User):** Send GNOT to 2 recipients simultaneously in a single `ExecuteBatchTransfer` Passkey signature.
5. **Scoped Ed25519 Session Keys (`/demo` `Sessions` tab — User & AI Agent):** Authorize an Ed25519 session key bounded by `MaxPerTx`, `Allowance`, and `ExpiryHeight`, execute a zero-prompt ~8M-gas `ExecuteSessionTransfer`, then revoke it on-chain.
6. **2-of-N Social Recovery & Cross-Realm Gate (`/demo` `Guardians` tab — Guardians & 3rd-Party Realm):** Configure 2-of-N guardians, demonstrate timelocked `ApproveRecovery` / `ExecuteRecovery` (which auto-revokes sessions), and verify cross-realm `AuthorizeAction` (`passkey_gate`).
7. **CLI, SDK & 7-Tool MCP (`@lockr/sdk`, `@lockr/cli`, `@lockr/mcp`):** Query live stats, account JSON, and domain-separated SHA-256 challenges directly from terminal/AI agent.

---

## 2. ElevenLabs v4 Voiceover Script (English, Ready to Paste)

```text
[calm, slowly] Lockr brings hardware Passkey Smart Accounts natively to Gno dot land... with zero seed phrases, zero browser extensions, and zero gas required for onboarding. [pause]

[measured] Starting in the Lockr Developer Console... builders configure app workspaces, enforce Policy Engine spend caps, rotate server secrets, and copy drop-in SDK credentials in seconds. [pause]

Inside the live Passkey Workbench, users pick a handle and register with Touch ID, Face ID, or Windows Hello. [short pause] Lockr extracts the 65-byte NIST P-256 public key and sponsors Create Account through a four-second gasless relayer. [short pause] Every signature is verified purely on-chain using a compact Split-Comb implementation at 431 million gas... nearly six times faster than naive Jacobian multiplication. [pause]

[confident] From the Send tab, a single hardware biometric prompt signs both native GNOT transfers and GRC 20 token transfers... updating the monotonic sign count and on-chain audit log in real time. [short pause] Need to pay multiple recipients at once? The Batch tab settles atomic multi-recipient transfers with a single Passkey assertion. [pause]

[steady] For high-frequency apps and AI agents, the Sessions tab delegates scoped Ed25519 session keys bounded by max per transaction, total allowance, and expiry block height. [short pause] Agents execute zero-prompt transfers at around eight million gas, and owners can revoke any session key instantly on-chain. [pause]

[warm, measured] On the Guardians tab, users configure two-of-N social recovery guardians with a safety timelock that automatically revokes active sessions during recovery... and any third-party Gno realm can verify hardware Passkey approvals in one line via Authorize Action. [pause]

[calm, concluding] Paired with the zero-dependency Lockr SDK, CLI, and seven-tool MCP server... Lockr delivers complete Smart Account infrastructure on Gno dot land.
```
