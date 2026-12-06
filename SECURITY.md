# Signet v2 Security Architecture & Threat Model

This document details the cryptographic guarantees, WebAuthn verification rules, and smart-account invariants enforced on-chain by Signet v2 (`p/signet/v2/p256`, `p/signet/v2/webauthn`, and `r/signet/v2/vault`).

---

## 1. Pure-Gno NIST P-256 (`p/signet/v2/p256`)

- **Curve Membership & Infinity Guards:** `ParseUncompressedPubKey` and `IsOnCurveBytes` reject `x >= P`, `y >= P`, point at infinity `(0, 0)`, invalid SEC1 prefixes, and any point failing `y^2 == x^3 - 3x + b (mod P)`.
- **Scalar & Digest Range Checks:** `Verify` and `VerifyWithComb` reject `r == 0`, `r >= N`, `s == 0`, `s >= N`, and non-32-byte digests. Digests with `z >= N` are reduced via single-subtraction `subRaw(z, nLimbs)` (exact since `2^256 < 2*N`).
- **Strict ASN.1 DER Parsing:** `ParseDERSignature` rejects trailing bytes, wrong outer tags, negative integers (missing `0x00` sign byte when MSB is set), unnecessary leading `0x00` padding, and truncated encodings.
- **ECDSA Low-S Handling (Explicit Code Alignment):**
  - `p/signet/v2/p256` provides `IsLowS`, `NormalizeS`, `VerifyLowS`, `VerifyLowSWithComb`, `VerifyDERLowS`, and `VerifyDERLowSWithComb` for callers that require canonical low-S.
  - Because hardware authenticators (Apple Secure Enclave, Windows TPM, Android Keystore) natively emit both high-S and low-S DER signatures in `navigator.credentials.get()`, `webauthn.VerifyP256Assertion` uses `VerifyDERWithComb` / `VerifyDER`. Replay of any malleable signature `(r, N - s)` is completely prevented at the vault layer by atomic `acct.Nonce++` and `SignCount` progression.
- **Immutability:** Pure packages (`p/...`) never mutate package-level state post-`init()`. All serialization uses stack-allocated `[32]byte` buffers.

---

## 2. W3C WebAuthn / FIDO2 Verification (`p/signet/v2/webauthn`)

- **Strict Top-Level JSON Scanner:** `parseClientDataObject` walks `clientDataJSON` in a single pass, enforcing:
  - **Duplicate key rejection:** Prevents JSON key-shadowing attacks (`{"type":"webauthn.create","type":"webauthn.get"}`).
  - **Nesting isolation:** Nested objects/arrays (such as `tokenBinding`) are skipped at depth `>= 1` so nested fields cannot spoof top-level `type`, `challenge`, `origin`, or `crossOrigin`.
  - **Iframe / Clickjacking Protection (W3C §7.2):** Any assertion with `"crossOrigin":true` (or non-boolean `crossOrigin`) is strictly rejected.
  - **Escape & Envelope Strictness:** Rejects unescaped control characters, `\uXXXX` unicode escapes, and trailing bytes after `}`.
- **Phishing & Hardware Flag Enforcement:** Enforces exact `SHA-256(rpId) == authenticatorData[0:32]`, exact `origin` match, `type == "webauthn.get"`, `FlagUserPresent (0x01)`, and `FlagUserVerified (0x04)` when `RequireUV == true`.

---

## 3. Smart Account Vault Invariants (`r/signet/v2/vault`)

1. **Cross-Realm Deposit / Drain Protection:** Both `CreateAccount` and `Deposit` strictly enforce `cur.Previous().IsUserCall()` before reading `unsafe.OriginSend()`, preventing any intermediary realm from spoofing `OriginSend()` against existing vault balances.
2. **Chain-ID & Realm-Path Domain Separation:** Every Passkey challenge and Ed25519 session message is prefixed with `signet:v2:<runtime.ChainID()>:<VaultPkgPath>:`, preventing cross-chain and cross-deployment signature replay.
3. **Hardware Clone Detection (`SignCount` Rollback Protection):** Once `acct.LastSignCount > 0`, any subsequent assertion with `parsed.SignCount <= acct.LastSignCount` (including `parsed.SignCount == 0`) panics immediately.
4. **Checks-Effects-Interactions (CEI):** All state updates (`acct.Nonce++`, `acct.BalanceUgnot -= total`, `sk.Spent += amount`) execute strictly after cryptographic verification and strictly before `banker.SendCoins`.
5. **Overflow-Safe Session Allowances & Revocation:** `ExecuteSessionTransfer` checks `amountUgnot > sk.Allowance-sk.Spent` (overflow-safe), enforces `MaxPerTx` and `ExpiryHeight`, and rejects revoked keys. Owners can revoke any session key via `RevokeSessionKey`.
6. **Guardian Recovery Hardening:**
   - `ConfigureGuardians` strictly rejects `< 2` or `> 5` guardians, invalid addresses, or duplicates (zero silent truncation) and signs over the canonical normalized list.
   - `CancelRecovery` lets the Passkey owner wipe pending guardian votes.
   - `ApproveRecovery` requires 2 distinct configured guardians voting for the exact same `(newAlg, newPubKeyHex)` and **automatically revokes all active session keys** upon key rotation.

---

## 4. Test Coverage

- **25 Pure-Gno Tests (`gno test -v ./...`):**
  - `p/signet/v2/p256` (9 tests): field arithmetic, RFC 6979 A.2.5 vectors, `z >= N`, `Q == -G`, Wycheproof scalar/curve/DER adversarial rejections, `CombTable` equivalence & Low-S.
  - `p/signet/v2/webauthn` (8 tests): `crossOrigin:true`, duplicate keys, nested object spoofing, unicode escapes, trailing garbage, phishing RP ID/origin, missing UP/UV, full ES256 & Ed25519 assertions.
  - `r/signet/v2/vault` (8 suites, 45+ assertions): full ES256 & Ed25519 lifecycles, batch transfers, cross-realm drain attacks, nonce replay, `SignCount` rollback to 0 & equal, `crossOrigin:true`, domain separation, session caps/allowance/revocation/auto-revoke on recovery, guardian security & strict validation.
- **Live Integration Tests:** `packages/sdk/sdk.test.mjs` (5 tests) and `packages/mcp/mcp.test.mjs` (1 suite) verified against live `onyx-1`.
