# Signet v3: Native WebAuthn / Passkey Smart Accounts on Gno.land

**Pure-Gno NIST P-256 (`secp256r1`) & Ed25519 W3C WebAuthn / FIDO2 Smart Accounts, Atomic Batch Transfers, Scoped Revocable Session Keys, and Timelocked 2-of-N Guardian Recovery.**

Gno `v1.8.1` has no `math/big`, no `crypto/ecdsa`, no `crypto/elliptic`, and no `secp256r1` precompile. Signet implements RIP-7212 for Gno.land in pure Gno, accelerated by Gno's native `crypto/modexp` precompile (quarter-square field multiplication, 8-squaring `a = -3` Jacobian doubling, zero-call inline arithmetic, and 4-chunk Comb precomputation), bringing live hardware P-256 verification on `onyx-1` down from **2.57B gas** to **476.5M to 500.8M gas** (**5.14x to 5.40x faster, ~5.0% of `onyx-1`'s 10B block gas limit**).

---

## Verified Live Deployments & On-Chain Proofs (`onyx-1`)

All 3 Signet v3 packages and 11 live end-to-end vault transactions are deployed and verified on `onyx.testnets.gno.land`:

| Artifact / Proof | Live Link / Block | Gas Used | Tx Hash |
| :--- | :--- | :---: | :--- |
| **`p/signet/v3/p256`** | [Block 1661040](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/p256) | `47,508,231` | `LqqX94kL9v3kdfZcRcq3YzFlyyE6KtL49L/RC84bKKM=` |
| **`p/signet/v3/webauthn`** | [Block 1661041](https://onyx.testnets.gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn) | `32,403,416` | `tpIwHNUw+k5/09Cw+6rBnvv/+jrA+kxwwYK4j+T3++Q=` |
| **`r/signet/v3/vault`** | [Block 1661042](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/vault) | `72,055,813` | `oc0z0/M5o21Zd7UMzDQ1ms3xOPTio005fdBMJtkCzYI=` |
| **`CreateAccount` (`alice`, ES256 -7, 5 GNOT)** | [Block 1661063](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/vault:alice) | `342,793,769` | `nQlKM5J0pduUAJHfmb+vjV+U5HtaaVMkNvTOJrdHsjM=` |
| **`ExecuteTransfer` (`alice`, ES256 P-256)** | Block `1661064` | **`500,804,050`** | `VM/HMogvM7/WEQ6KaiwoPuZMYAT8ztGwWb/ACIxqosY=` |
| **`ExecuteBatchTransfer` (2 recipients, 1 P-256 tap)** | Block `1661065` | `497,604,567` | `Kpp3uQyjXUqhz/mfSbXbDSlXZyuenUxK814/2LnDDOg=` |
| **`AddSessionKey` (`agent1`, Ed25519)** | Block `1661066` | **`476,511,338`** | `3zn6B3oK1drg2G80KQ6HcFBHRa1Vn2Vzj+oNJU4h10s=` |
| **`ExecuteSessionTransfer` (`agent1`, 0.25 GNOT)** | Block `1661067` | **`8,093,374`** | `PuEyYaqixRaXmmp8yONJIuOswymQsKiArzdBtj3QQD4=` |
| **`RevokeSessionKey` (`agent1`)** | Block `1661068` | `490,867,584` | `5NY6zgw25nk8KiuOjH7ppxQfdZ9RugDhqYZFhsYXLHw=` |
| **`ConfigureGuardians` (2-of-N)** | Block `1661069` | `490,254,216` | `9g/NPf3xVxnVIFFegZqZyDRgWr8W/9TKQinBTPY24fU=` |
| **`ApproveRecovery` (Guardian 1/2 vote)** | Block `1661070` | `6,447,491` | `RUnQuBFhZiFTn9rYoyglHgEcBjxWfh1USDfn5B4h+x0=` |
| **`CancelRecovery` (Passkey-authorized abort)** | Block `1661071` | `480,793,253` | `ebwO0XiEcsZ6e15B6BbGtF+FTsyA/7/1/WKZFXIs44M=` |
| **`CreateAccount` (`eduser`, EdDSA -8, 1 GNOT)** | [Block 1661072](https://onyx.testnets.gno.land/r/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/vault:eduser) | `6,559,023` | `alVOyYni40ENU3YraLQgF08Sd3zwIeN/D1u+rKRQx1E=` |
| **`ExecuteTransfer` (`eduser`, EdDSA Ed25519)** | Block `1661073` | `11,504,911` | `98bEdPqcXZNZ/nY/obMJLmokDqbZoyFdQxpNpBeJQaM=` |

---

## GnoVM P-256 Gas Optimization Journey

| Stage | Optimization | GnoVM Gas | Exact Speedup |
| :--- | :--- | :---: | :---: |
| 1 | Baseline Pure-Gno CIOS Montgomery | `2,572,569,237` | `1.00x` |
| 2 | Native `crypto/modexp` Quarter-Square + 8-sq `a = -3` Doubling | `1,331,359,339` | `1.93x` |
| 3 | Zero-Call Inline Field Ops + Stack Buffers | `961,010,869` | `2.68x` |
| 4 | **4-Chunk Comb Precomputation (64 Doublings, Live `onyx-1` v3)** | **`500,804,050`** | **`5.14x` (~5.0% block)** |

---

## Architecture & Repository Layout

```
signet/
├── gno/
│   ├── p/signet/p256/        # Pure-Gno NIST P-256 (modexp quarter-square, 4-chunk Comb, RFC 6979 & Wycheproof tests)
│   ├── p/signet/webauthn/    # Fail-closed W3C WebAuthn / FIDO2 verifier (strict JSON, crossOrigin:false, ES256 & EdDSA)
│   └── r/signet/vault/       # Passkey Smart Accounts (batch transfers, revocable sessions, timelocked 2-of-N recovery)
├── packages/
│   ├── sdk/                  # @signet/sdk (browser + Node Web Crypto/UTF-8, TypeScript .d.ts, Adena & gnokey tx builders)
│   ├── cli/                  # @signet/cli (stats, domain, accounts, account, challenge, batch-challenge, build-tx)
│   └── mcp/                  # @signet/mcp (7 Model Context Protocol tools for AI agents with full integration tests)
├── web/                      # Zero-dependency hardware enclave playground (TouchID/Windows Hello + live Adena broadcast)
├── scripts/live-proof.mjs    # Parameterized onyx-1 deployer & 11-tx proof runner (env-based, zero hardcoded secrets)
└── SECURITY.md               # Formal cryptographic & smart-account threat model
```

---

## Quick Verification

```bash
# 1. Run all 26 pure-Gno unit + Wycheproof + adversarial vault tests
cd gno && gno test -v ./...

# 2. Run live onyx-1 SDK & MCP integration tests (6 SDK tests + full 7-tool MCP suite)
cd packages/sdk && node --test sdk.test.mjs
cd ../mcp && node --test mcp.test.mjs

# 3. Try the CLI against live onyx-1
node packages/cli/bin/signet.mjs stats
node packages/cli/bin/signet.mjs account alice
```

See [SECURITY.md](./SECURITY.md) for the complete cryptographic & vault security model.
