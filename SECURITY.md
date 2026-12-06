# Signet Security Architecture & Cryptographic Threat Model

Signet brings **RIP-7212-class native NIST P-256 (`secp256r1`) ECDSA** and **W3C WebAuthn / FIDO2 Passkey Smart Accounts** to Gno.land (`onyx-1`) without requiring a VM precompile.

## 1. Elliptic Curve & Signature Security (`p/signet/p256`)

| Threat | Mitigation | Verified By |
| :--- | :--- | :--- |
| **Invalid Curve Attack** | `ParseUncompressedPubKey`, `IsOnCurveBytes`, `BuildCombTable`, and `Verify` strictly enforce `0 <= x, y < P`, `(x, y) != (0, 0)`, and `y^2 == x^3 - 3x + B (mod P)`. | `TestWycheproofAdversarialRejections` |
| **Zero / Out-of-Range Scalars** | `Verify` and `VerifyWithComb` reject `r == 0`, `s == 0`, `r >= N`, `s >= N`, and non-32-byte digests. | `TestWycheproofAdversarialRejections` |
| **ECDSA Malleability (High-S)** | `IsLowS`, `NormalizeS`, `VerifyLowS`, and `VerifyLowSWithComb` enforce `1 <= s <= floor(N/2)` (BIP-62 / EIP-2). | `TestRFC6979OfficialVector` |
| **ASN.1 DER Parsing Exploits** | `ParseDERSignature` rejects non-`0x30` envelopes, trailing bytes, negative integers (MSB set without `0x00`), and non-minimal leading zero padding. | `TestParseDERAndVerifyDER` |

## 2. WebAuthn / FIDO2 Assertion Security (`p/signet/webauthn`)

- **Anti-Phishing Domain Binding:** `authenticatorData[0:32]` must equal `SHA-256(acct.RPID)`, and `clientDataJSON.origin` must exactly equal `acct.Origin`.
- **Ceremony Confusion Prevention:** `clientDataJSON.type` is strictly validated as `"webauthn.get"` (rejecting `"webauthn.create"`).
- **Biometric / Hardware Presence Enforcement:** Enforces `UP` (`0x01`) always and `UV` (`0x04`, TouchID / FaceID / Windows Hello PIN) when `acct.RequireUV == true`.
- **Hardware Clone Detection:** When an authenticator reports a non-zero monotonic `signCount`, `vault` enforces strict increase (`parsed.SignCount > acct.LastSignCount`) and panics on rollback.

## 3. Smart Account & Session Key Invariants (`r/signet/vault`)

- **Strict Replay Protection:** Every Passkey challenge commits to `(accountID, nonce, action, parameters)` and increments `acct.Nonce` immediately after verification (CEI pattern before `b.SendCoins`).
- **Scoped Session Keys:** Ed25519 session keys are bounded on-chain by `MaxPerTx`, cumulative `Allowance`, `ExpiryHeight`, and per-session `Nonce`.
- **2-of-N Social Recovery:** Key rotation requires 2 distinct registered guardians voting for the exact same `(newAlg, newPubKeyHex)` tuple, preventing single-guardian takeover.

## 4. Gas Optimization Benchmarks (GnoVM `v1.8.1` + Live `onyx-1`)

| Optimization Stage | Gas per P-256 Verify | Notes |
| :--- | :---: | :--- |
| Baseline pure-Gno CIOS Montgomery (`bits.Mul64` loop) | `2,572,569,237` | 100% interpreted `math/bits` calls |
| Native `crypto/modexp` quarter-square + 8-sq Jacobian doubling | `1,331,359,339` | 1.93x reduction |
| Zero-call inline `feAdd`/`feSub` + stack `[32]byte` | `961,010,869` | 2.67x reduction |
| **4-Chunk Comb Precomputation (`2^0, 2^64, 2^128, 2^192`, 64 doublings)** | **`~395M` (unit) / `497,815,542` (full live `onyx-1` tx)** | **6.5x total reduction, < 5% of `onyx-1` 10B block gas limit** |
