# Signet — Native WebAuthn (`P-256 / secp256r1`) Passkey Smart Accounts on Gno.land

**Signet brings RIP-7212-class hardware Passkey authentication (Apple TouchID/FaceID, Windows Hello, Android Keystore, YubiKey) natively to Gno.land (`onyx-1`) with zero seed phrases and zero VM precompiles.**

Because GnoVM `v1.8.1` does not include `crypto/ecdsa`, `crypto/elliptic`, or `math/big`, Signet implements a complete pure-Gno **NIST P-256 (`secp256r1`)** verifier accelerated by Gno's native `crypto/modexp` precompile (quarter-square field multiplication, squaring-only `a=-3` Jacobian doubling, and 4-chunk Comb precomputation cutting 256 doublings down to 64), paired with a full **W3C WebAuthn / FIDO2** verifier (supporting both `ES256` P-256 and `EdDSA` Ed25519) and a **Passkey Smart Account Vault** with scoped Ed25519 session keys and 2-of-N guardian social recovery.

---

## Live `onyx-1` Testnet Deployments (All HTTP 200 Verified)

Namespace: `g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38`

| Module | Type | Live `gnoweb` URL | Block |
| :--- | :--- | :--- | :---: |
| **`p/signet/p256`** | Pure Crypto Package | https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/p256 | `1660412` |
| **`p/signet/webauthn`** | Pure FIDO2 Package | https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/webauthn | `1660414` |
| **`r/signet/vault`** | Smart Account Realm | https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/vault | `1660417` |

### Verified Live `onyx-1` Hardware P-256 Proof Transactions

| Action | Block | Gas Used | Tx Hash / Live Proof |
| :--- | :---: | :---: | :--- |
| **`CreateAccount("alice", alg=-7 ES256, 5 GNOT)`** | **`1660449`** | `342,837,320` | `i/BLB9kYfFtEKss/IzZtC7GIJzkGLKu6K+RoxSv6zTE=` (validates P-256 curve point & builds 4-chunk CombTable on-chain) |
| **`ExecuteTransfer("alice" -> bob, 1 GNOT, passkey:ES256)`** | **`1660465`** | `497,815,542` | `Xh3eQ0rirBIn3HBW/xnK9hvp8jVkcZp6+ARXjCOk4O8=` (**Live `PasskeyTransferExecuted` verified 100% by pure-Gno NIST P-256 WebAuthn on `onyx-1`!**) |

Inspect Alice's live Passkey Smart Account directly on `gnoweb`:
https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/vault:alice

---

## Architecture

```text
Pure Gno Cryptography & FIDO2 Packages (gno.land/p/.../signet/*)
  ├── p256      (NIST secp256r1 ECDSA via crypto/modexp quarter-square + 4-chunk Comb 64-doubling verifier)
  └── webauthn  (W3C WebAuthn authenticatorData, clientDataJSON, UP/UV flags, ES256 + Ed25519)
          │
          ▼
Passkey Smart Account Realm (gno.land/r/.../signet/vault)
  └── vault     (Gasless relayer-compatible Passkey transfers, scoped Ed25519 session keys, 2-of-N guardian recovery)
          │
          ▼
Ecosystem Distribution
  ├── web/           (Zero-dependency live browser WebAuthn TouchID / Windows Hello demo + onyx-1 vault explorer)
  ├── packages/sdk/  (@signet/sdk typed Gno RPC client)
  ├── packages/cli/  (@signet/cli stats, accounts, challenge generator)
  └── packages/mcp/  (@signet/mcp 5-tool Model Context Protocol server)
```

---

## Verification & Tests

```bash
# 1. Pure-Gno Cryptography, WebAuthn & Vault Tests (12/12 PASS, RFC 6979 + Wycheproof)
cd gno && gno test -v ./...

# 2. Live onyx-1 SDK & MCP Tests
node --test packages/sdk/sdk.test.mjs
node --test packages/mcp/mcp.test.mjs

# 3. Live CLI Inspection
node packages/cli/bin/signet.mjs stats
node packages/cli/bin/signet.mjs account alice
```

See [SECURITY.md](./SECURITY.md) for the full threat model and gas optimization benchmarks.
