# Signet v2: Native WebAuthn / Passkey Smart Accounts on Gno.land

**Pure-Gno NIST P-256 (`secp256r1`) & Ed25519 W3C WebAuthn / FIDO2 Smart Accounts, Atomic Batch Transfers, Scoped Revocable Session Keys, and 2-of-N Guardian Recovery.**

Gno `v1.8.1` has no `math/big`, no `crypto/ecdsa`, no `crypto/elliptic`, and no `secp256r1` precompile. Signet implements RIP-7212 for Gno.land in pure Gno, accelerated by Gno's native `crypto/modexp` precompile (quarter-square field multiplication, 8-squaring `a = -3` Jacobian doubling, zero-call inline arithmetic, and 4-chunk Comb precomputation), bringing live hardware P-256 verification on `onyx-1` down from **2.57B gas** to **479.8M gas** (**6.8x faster, `<4.8%` of `onyx-1`'s 10B block gas limit**).

---

## Verified Live Deployments & On-Chain Proofs (`onyx-1`)

All 3 Signet v2 packages and all 10 end-to-end vault flows are deployed and verified live on `onyx.testnets.gno.land`:

| Artifact / Proof | Live Link / Block | Gas Used | Tx Hash |
| :--- | :--- | :---: | :--- |
| **`p/signet/v2/p256`** | [Block 1660810](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/p256) | `46,457,260` | `dFGoXPvqHvxo33cjboQpxgBXcPTxyzBYWDT6YF2wRSg=` |
| **`p/signet/v2/webauthn`** | [Block 1660811](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/webauthn) | `31,510,793` | `oqgOOX22rUaqVC8V4zHka7sK2ADik/6/g7yJbCpnXfI=` |
| **`r/signet/v2/vault`** | [Block 1660812](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/vault) | `65,346,455` | `TqbVF2PjtILBM+0qQB7LypMrexwy5/5wDbmlWAJ3Qac=` |
| **`CreateAccount` (`alice`, ES256 -7, 5 GNOT)** | [Block 1660833](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/vault:alice) | `342,488,200` | `0lDIrIgpkgecYm3Svl5Z98SuWKjzOLKJKA7+Xn3oifY=` |
| **`ExecuteTransfer` (`alice`, ES256 P-256)** | Block `1660834` | **`479,776,351`** | `LYU1ihNLrSre101cIWEv6Y6FD6MVxmayRHcdNlEhAWs=` |
| **`ExecuteBatchTransfer` (2 recipients, 1 P-256 tap)** | Block `1660835` | `502,125,307` | `5kHTJR4kqvvaAkhcul3/Hk7fnRogtuQmK3cMu4dhREQ=` |
| **`AddSessionKey` (`agent1`, Ed25519)** | Block `1660836` | `490,052,567` | `V+Mhl+5A+2V9p9K3ElWrRQh8IL4oj3OVmQaemdF96E4=` |
| **`ExecuteSessionTransfer` (`agent1`, 0.25 GNOT)** | Block `1660837` | **`7,867,962`** | `KBV9OpvYsWSET/wJYv0BxibDf8OY3nWGIDradK2kfSU=` |
| **`RevokeSessionKey` (`agent1`)** | Block `1660838` | `501,401,316` | `GsNV/+c9kC7vNarsyUpX2/YsgzOZ/Akb71iVxNEr3Lw=` |
| **`ConfigureGuardians` (2-of-N)** | Block `1660839` | `482,320,000` | `gVwahBowDpaahOed0RotsC7HRnKJpV43Q9Sg3Prc/cA=` |
| **`CancelRecovery` (Passkey-authorized)** | Block `1660840` | `500,008,078` | `9Y6006b6mDrmwOniaQhyiknenSpzRrvqxmnb+S1N4dM=` |
| **`CreateAccount` (`eduser`, EdDSA -8, 1 GNOT)** | [Block 1660841](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v2/vault:eduser) | `5,752,077` | `hP41IhFPwbPLxkZCsdStjmbizHQLo6OZZi2d2m3Bs24=` |
| **`ExecuteTransfer` (`eduser`, EdDSA Ed25519)** | Block `1660842` | `11,255,262` | `q1ZoxuzE0AXiOFyWUZceC8sFglbfXFe+mNcUChI7tGA=` |

---

## GnoVM P-256 Gas Optimization Journey

| Stage | Optimization | GnoVM Gas | Speedup |
| :--- | :--- | :---: | :---: |
| 1 | Baseline Pure-Gno CIOS Montgomery | `2,572,569,237` | `1.0x` |
| 2 | Native `crypto/modexp` Quarter-Square + 8-sq `a = -3` Doubling | `1,331,359,339` | `1.9x` |
| 3 | Zero-Call Inline Field Ops + Stack Buffers | `961,010,869` | `2.7x` |
| 4 | **4-Chunk Comb Precomputation (64 Doublings, Live `onyx-1` v2)** | **`479,776,351`** | **`6.8x` (`<4.8%` block)** |

---

## Architecture & Repository Layout

```
signet/
├── gno/
│   ├── p/signet/p256/        # Pure-Gno NIST P-256 (modexp quarter-square, 4-chunk Comb, RFC 6979 & Wycheproof tests)
│   ├── p/signet/webauthn/    # W3C WebAuthn / FIDO2 verifier (strict top-level JSON, crossOrigin:false, ES256 & EdDSA)
│   └── r/signet/vault/       # Passkey Smart Accounts (batch transfers, revocable sessions, 2-of-N recovery, gnoweb UI)
├── packages/
│   ├── sdk/                  # @signet/sdk (TypeScript .d.ts, live RPC client, SPKI extractor, Adena & gnokey tx builders)
│   ├── cli/                  # @signet/cli (stats, domain, accounts, account, challenge, batch-challenge, build-tx)
│   └── mcp/                  # @signet/mcp (7 Model Context Protocol tools for AI agents)
├── web/                      # Zero-dependency hardware enclave playground (TouchID/Windows Hello + live Adena broadcast)
├── scripts/live-proof.mjs    # Parameterized onyx-1 deployer & 10-tx proof runner (env-based, zero hardcoded secrets)
└── SECURITY.md               # Formal cryptographic & smart-account threat model
```

---

## Quick Verification

```bash
# 1. Run all 25 pure-Gno unit + Wycheproof + adversarial vault tests
cd gno && gno test -v ./...

# 2. Run live onyx-1 SDK & MCP integration tests
cd packages/sdk && node --test sdk.test.mjs
cd ../mcp && node --test mcp.test.mjs

# 3. Try the CLI against live onyx-1
node packages/cli/bin/signet.mjs stats
node packages/cli/bin/signet.mjs account alice
```

See [SECURITY.md](./SECURITY.md) for the complete cryptographic & vault security model.
