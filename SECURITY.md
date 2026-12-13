# Lockr v4 Security Architecture & Threat Model

This document details the cryptographic guarantees, fail-closed WebAuthn verification rules, and smart-account invariants enforced on-chain by Lockr v4 (`p/lockr/v1/p256`, `p/lockr/v1/webauthn`, and `r/lockr/v1/vault`).

---

## 1. Pure-Gno NIST P-256 (`p/lockr/v1/p256`)

- **Curve Membership & Infinity Guards:** `ParseUncompressedPubKey` and `IsOnCurveBytes` reject `x >= P`, `y >= P`, point at infinity `(0, 0)`, invalid SEC1 prefixes, and any point failing `y^2 == x^3 - 3x + b (mod P)`.
- **Uninitialized `CombTable` Guard:** `VerifyWithComb` rejects both `nil` and uninitialized zero-value `&CombTable{}` (`pts[1] == (0, 0)`). `CombTable.pts` is unexported, preventing forged tables.
- **Scalar & Digest Range Checks:** `Verify` and `VerifyWithComb` reject `r == 0`, `r >= N`, `s == 0`, `s >= N`, and non-32-byte digests. Digests with `z >= N` are reduced via single-subtraction `subRaw(z, nLimbs)` (exact since `2^256 < 2*N`).
- **Strict ASN.1 DER Parsing:** `ParseDERSignature` rejects trailing bytes, wrong outer tags, negative integers (missing `0x00` sign byte when MSB is set), unnecessary leading `0x00` padding, and truncated encodings.
- **ECDSA Low-S Handling:** `p256` exports `IsLowS`, `NormalizeS`, `VerifyLowS`, `VerifyLowSWithComb`, `VerifyDERLowS`, and `VerifyDERLowSWithComb`. Because hardware authenticators (Apple Secure Enclave, Windows TPM, Android Keystore) natively emit both high-S and low-S DER signatures in `navigator.credentials.get()`, `webauthn.VerifyP256Assertion` uses `VerifyDERWithComb` / `VerifyDER`. Replay of malleable `(r, N - s)` signatures is blocked at the vault layer by atomic `acct.Nonce++` and monotonic `SignCount`.
- **Immutability:** Pure packages (`p/...`) never mutate package-level state post-`init()`. All serialization uses stack-allocated `[32]byte` buffers.

---

## 2. Fail-Closed W3C WebAuthn / FIDO2 Verification (`p/lockr/v1/webauthn`)

- **Fail-Closed Parameter Validation:** Empty `ExpectedRPID`, empty `ExpectedOrigin`, or empty `ExpectedChallenge` are strictly rejected with explicit errors (never silently skipped).
- **Strict Top-Level JSON Scanner:** `parseClientDataObject` walks `clientDataJSON` in a single pass, enforcing:
  - Duplicate key rejection (prevents JSON key-shadowing attacks).
  - Nesting isolation (nested objects like `tokenBinding` cannot spoof top-level `type`, `challenge`, `origin`, or `crossOrigin`).
  - Iframe / Clickjacking protection (W3C §7.2): `"crossOrigin":true` or non-boolean `crossOrigin` is strictly rejected.
  - Strict escape & envelope checks: rejects unescaped control chars, `\uXXXX` unicode escapes, and trailing bytes after `}`.
- **Phishing & Hardware Flag Enforcement:** Enforces exact `SHA-256(rpId) == authenticatorData[0:32]`, exact `origin` match, `type == "webauthn.get"`, `FlagUserPresent (0x01)`, and `FlagUserVerified (0x04)` when `RequireUV == true`.

---

## 3. Smart Account Vault Invariants (`r/lockr/v1/vault`)

1. **Cross-Realm Deposit / Drain Protection:** Both `CreateAccount` and `Deposit` strictly enforce `cur.Previous().IsUserCall()` before reading `unsafe.OriginSend()`.
2. **Dynamic Chain-ID & Realm-Path Domain Separation:** `init(cur realm)` captures `cur.PkgPath()` and `runtime.ChainID()` dynamically (zero hardcoded namespace paths), prefixing every Passkey challenge and session message with `lockr:v4:<chainID>:<pkgPath>:`.
3. **Hardware Clone Detection (`SignCount` Rollback Protection):** Once `acct.LastSignCount > 0`, any subsequent assertion with `parsed.SignCount <= acct.LastSignCount` (including `0`) panics immediately.
4. **Canonical Batch & Key Normalization:**
   - `parseStrictBatch` canonicalizes whitespace identically in both `ComputeBatchTransferChallengeHex` and `ExecuteBatchTransfer`.
   - `parseAndCanonicalizePubKey` canonicalizes both 64-byte (`X||Y`) and 65-byte (`04||X||Y`) ES256 keys to canonical 65-byte SEC1 hex, preventing guardian vote splitting.
5. **Timelocked 2-of-N Guardian Recovery, Griefing Immunity & Bounded Session Revocation:**
   - `ConfigureGuardians` strictly rejects `< 2` or `> 5` guardians, invalid addresses, or duplicates (zero silent truncation).
   - `ApproveRecovery` stores at most 1 active vote per guardian (`GuardianChoice` map, preventing map bloat). Reaching 2-of-N quorum queues `PendingRecovery` with a mandatory `RecoveryDelayBlocks = 20` block timelock (**testnet-tuned for live `onyx-1` verification; mainnet deployments should set `17280` blocks / ~24h**).
   - **Timelock-Reset Griefing Immunity:** Re-calling `ApproveRecovery` for an already-queued `(newAlg, canonHex)` proposal returns early without resetting `QueuedHeight` or `ExecutableHeight`.
   - `CancelRecovery` lets the Passkey owner abort any queued `PendingRecovery` and clear all votes during the timelock window.
   - `ExecuteRecovery` finalizes rotation only when `runtime.ChainHeight() >= ExecutableHeight` and **automatically revokes all active session keys** (bounded by `MaxSessionsPerAccount = 32` for O(1) gas safety).
6. **Markdown Injection & Query Gas Safety:** `CreateAccount` rejects backticks, angle brackets, brackets, quotes, backslashes, and control characters in `rpID`/`origin`, `render.gno` sanitizes Markdown output, and `ListAccountsJSON()` / `Render("")` are bounded to `MaxPageSize = 50` with `ListAccountsPaginatedJSON(offset, limit)` for pagination.

---

## 4. Automated Test Coverage

- **32 Pure-Gno Tests (including Wycheproof NIST P-256 DER malleability, scalar boundary, and off-curve negative suite) (`gno test -v ./...`):**
  - `p/lockr/v1/p256` (9 tests): field arithmetic, RFC 6979 A.2.5, `z >= N`, `Q == -G`, Wycheproof-style scalar/curve/DER edge rejections, `CombTable` equivalence, `VerifyDERLowSWithComb`, and zero-`CombTable` rejection.
  - `p/lockr/v1/webauthn` (8 tests): fail-closed empty RPID/Origin/Challenge, `crossOrigin:true`, duplicate keys, nested object spoofing, unicode escapes, trailing garbage, phishing RP ID/origin, missing UP/UV, full ES256 & Ed25519 assertions.
  - `r/lockr/v1/vault` (9 suites, 55+ assertions): full ES256 & Ed25519 lifecycles, whitespace-canonicalized batch transfers, cross-realm drain attacks, nonce replay, `SignCount` rollback to 0 & equal, `crossOrigin:true`, domain separation, session caps/allowance/block-height expiry via `testing.SkipHeights`/revocation/auto-revoke on `ExecuteRecovery`, 64/65-byte guardian vote merge, premature `ExecuteRecovery` timelock rejection, **timelock-reset griefing immunity**, `CancelRecovery` aborting queued recovery, ES256 key rotation + post-rotation ES256 transfer, Markdown injection rejection, and paginated queries.
- **Live Integration Tests:** `packages/sdk/sdk.test.mjs` (7 tests, browser-compatible UTF-8/base64 + SPKI OID validation) and `packages/mcp/mcp.test.mjs` (full 7-tool + `initialize` + error suite) verified against live `onyx-1`.
