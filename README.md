# Signet v4: Native WebAuthn / Passkey Smart Accounts on Gno.land

**Pure-Gno NIST P-256 (`secp256r1`) & Ed25519 W3C WebAuthn / FIDO2 Smart Accounts, Atomic Batch Transfers, Scoped Revocable Session Keys, and Timelocked 2-of-N Guardian Recovery.**

Gno `v1.8.1` has no `math/big`, no `crypto/ecdsa`, no `crypto/elliptic`, and no `secp256r1` precompile. Signet implements RIP-7212 for Gno.land in pure Gno, accelerated by Gno's native `crypto/modexp` precompile (quarter-square field multiplication, 10-squaring `a = -3` Jacobian doubling, zero-call inline arithmetic, and 4-chunk Comb precomputation), bringing live hardware P-256 verification on `onyx-1` down from **2.57B gas** to **479.1M to 500.6M gas** (**5.14x to 5.37x faster, ~4.8% to 5.0% of `onyx-1`'s 10B block gas limit**).

---

## Verified Live Deployments & On-Chain Proofs (`onyx-1`)

All 3 Signet packages and **13 live end-to-end vault transactions** (including a real multi-wallet 2-of-2 timelocked `ApproveRecovery` -> `ExecuteRecovery` rotation) are deployed and verified on `onyx.testnets.gno.land`:

| Artifact / Proof | Live Link / Block | Gas Used | Tx Hash |
| :--- | :--- | :---: | :--- |
| **`p/signet/v3/p256`** | [Block 1661040](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/p256) | `47,508,231` | `LqqX94kL9v3kdfZcRcq3YzFlyyE6KtL49L/RC84bKKM=` |
| **`p/signet/v3/webauthn`** | [Block 1661041](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn) | `32,403,416` | `tpIwHNUw+k5/09Cw+6rBnvv/+jrA+kxwwYK4j+T3++Q=` |
| **`r/signet/v4/vault`** | [Block 1661163](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v4/vault) | `73,247,254` | `m+r4exWOO3JyW4634MXuC2ZC/89e+yEZFfy5zOPXcJI=` |
| **`CreateAccount` (`alice`, ES256 -7, 5 GNOT)** | [Block 1661182](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v4/vault:alice) | `342,686,080` | `3HhjOcq7UurzDuN3BFtjdite62SiXo1yLqS6xAzk1Io=` |
| **`ExecuteTransfer` (`alice`, ES256 P-256)** | Block `1661183` | `500,614,138` | `nJHcXPozelS+fxXop9DLCG0uzrRBkYolWGWH/a9jISw=` |
| **`ExecuteBatchTransfer` (2 recipients, 1 P-256 tap)** | Block `1661184` | **`479,092,835`** | `dAkuY+z8GV7A8GMbK6ySn4wOt6kbpBaSXemjkYQQ3MI=` |
| **`CreateAccount` (`carol`, ES256 -7, 2 GNOT)** | [Block 1661206](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v4/vault:carol) | `342,789,522` | `YYbzfER3CkK5EsD8q7Mzm/cGMoBVfi8kQUDq0JA8w/Y=` |
| **`AddSessionKey` (`carol`, `agent1`, Ed25519)** | Block `1661207` | `505,185,451` | `59ilnFd78cPVNiBVawVrw09crf5A1h5I9F1kqHi2OEM=` |
| **`ExecuteSessionTransfer` (`agent1`, 0.25 GNOT)** | Block `1661208` | **`7,844,837`** | `9BWPd55rar3eR4L7fHmHi+D1gJtCbh8misTntnwr4kM=` |
| **`RevokeSessionKey` (`carol`, `agent1`)** | Block `1661209` | `493,794,071` | `VfvwJQyWaII0X4k4pRGsQ0zcjigHv3YwXJyC5HzKXig=` |
| **`ConfigureGuardians` (`carol`, 2-of-N)** | Block `1661210` | `488,980,003` | `qhhSZoj7h6SBBxvT6vQR44XNwtZM4CwKXDnbeD33nr8=` |
| **`ApproveRecovery` #1 (Guardian 1/2 vote)** | Block `1661211` | `6,190,516` | `nQU5YJ8FXbk3kcssoDYi7Utn5wsAp6tHm4MelPF9rNY=` |
| **`ApproveRecovery` #2 (Guardian 2/2 -> Queued)** | Block `1661212` | `6,577,145` | `p0NQTbg/I4irn9Un5HP8FIHS74TiH2yuxWtS3hw5GDg=` |
| **`CreateAccount` (`eduser`, EdDSA -8, 0.5 GNOT)** | [Block 1661213](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v4/vault:eduser) | `6,563,509` | `xV4t36SMTcj694C6x2PFVDjlMd+0D9xwQ5rRPVBzsYA=` |
| **`ExecuteTransfer` (`eduser`, EdDSA Ed25519)** | Block `1661214` | `11,500,731` | `cDR3XW5k/E/8LCMVGT9N7qGE82gbdoZuzTrwKwI+Ypw=` |
| **`ExecuteRecovery` (`carol`, post-timelock rotation)** | Block `1661234` | `11,184,266` | `xIf0zu0DWN/KeCB+4ASv5WbHAWJoghB8DtbxnPorE8U=` |

---

## GnoVM P-256 Gas Optimization Journey

| Stage | Optimization | GnoVM Gas | Exact Speedup |
| :--- | :--- | :---: | :---: |
| 1 | Baseline Pure-Gno CIOS Montgomery | `2,572,569,237` | `1.00x` |
| 2 | Native `crypto/modexp` Quarter-Square + 10-sq `a = -3` Doubling | `1,331,359,339` | `1.93x` |
| 3 | Zero-Call Inline Field Ops + Stack Buffers | `961,010,869` | `2.68x` |
| 4 | **4-Chunk Comb Precomputation (64 Doublings, Live `onyx-1` v4)** | **`479,092,835`** | **`5.37x` (~4.8% block)** |

---

## Architecture & Repository Layout

```
signet/
├── gno/
│   ├── p/signet/p256/            # Pure-Gno NIST P-256 (modexp quarter-square, 4-chunk Comb, compressed SEC1, RFC 6979)
│   ├── p/signet/webauthn/        # Fail-closed W3C WebAuthn / FIDO2 verifier (strict JSON, crossOrigin:false, ES256 & EdDSA)
│   ├── r/signet/vault/           # Passkey Smart Accounts (batch transfers, capped sessions, timelocked 2-of-N recovery)
│   └── r/signet/examples/        # 15-line third-party realm integration example (passkey_gate)
├── docs/INTEGRATION.md           # Copy-pasteable Gno Realm, SDK, CLI & MCP integration recipes
├── packages/
│   ├── sdk/                  # @signet/sdk (browser + Node UTF-8/base64, SPKI OID validation, .d.ts, Adena & gnokey builders)
│   ├── cli/                  # @signet/cli (stats, domain, accounts, account, challenge, batch-challenge, safe build-tx)
│   └── mcp/                  # @signet/mcp (7 Model Context Protocol tools for AI agents with full integration tests)
├── web/                      # Hardware enclave playground (Passkey, Transfer, Batch, Session Key + live Adena broadcast)
├── scripts/live-proof.mjs    # Parameterized onyx-1 deployer & proof runner (env-based, zero hardcoded secrets)
└── SECURITY.md               # Formal cryptographic & smart-account threat model
```

---

## Quick Verification

```bash
# 1. Run all 26 pure-Gno unit + RFC 6979 + adversarial vault tests
cd gno && gno test -v ./...

# 2. Run live onyx-1 SDK & MCP integration tests (6 SDK tests + full 7-tool MCP suite)
cd packages/sdk && node --test sdk.test.mjs
cd ../mcp && node --test mcp.test.mjs

# 3. Try the CLI against live onyx-1
node packages/cli/bin/signet.mjs stats
node packages/cli/bin/signet.mjs account alice
```

See [docs/INTEGRATION.md](./docs/INTEGRATION.md) for copy-pasteable Gno/SDK/MCP recipes and [SECURITY.md](./SECURITY.md) for the complete cryptographic & vault security model.
