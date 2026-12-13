# Architecture Decision Records (Lockr)

## ADR-001: Pure-Gno NIST P-256 (`secp256r1`) Split-Comb Verification
- **Status:** Accepted (v2/v3)
- **Context:** Gno.land's standard library does not expose a native `crypto/ecdsa` P-256 verification precompile for W3C WebAuthn hardware passkeys (`ES256`, `alg: -7`). Naive Jacobian point multiplication in interpreted GnoVM exceeded 2.5B gas per assertion.
- **Decision:** Implement pure-Gno `p/lockr/v2/p256` using a compact 30-point Split-Comb (`gCombLo` + `gCombHi`, zero `init()` gas, 5.8 KB source) paired with per-account precomputed `CombTable` and Montgomery batch inversion across 31 doublings, verified against 104+ NIST CAVP and Google Wycheproof test vectors.
- **Consequences:** Single WebAuthn P-256 verification drops from ~2.57B gas to ~431M-442M gas (5.96x speedup), enabling 4-second gasless Passkey transactions on `onyx-1` and `gnoland-1`.

## ADR-002: Balanced O(log N) AVL Storage for Vault & GRC20 Custody
- **Status:** Accepted (v3)
- **Context:** Unbounded raw Go maps in Gno realms lack deterministic lexicographic iteration and suffer from linear/unbounded scan costs as account counts grow.
- **Decision:** Build `p/lockr/v3/avl`, a self-balancing `O(log N)` AVL tree with fixed 20-digit zero-padded sequence keys (`PadUint64`) and deterministic reverse iteration. Migrate `accounts`, `accountSeq`, and `lkrBalances` in `r/lockr/v3/vault` to `*avl.Tree`.
- **Consequences:** Bounded `O(log N)` lookups and deterministic pagination (`ListAccountsPaginatedJSON`) without relying on external `p/nt/avl` paths during cross-platform `gno test`.

## ADR-003: Dynamic Chain-ID & Realm-Path Domain Separation
- **Status:** Accepted (v2/v3)
- **Context:** Hardcoded challenge prefixes risk cross-chain or cross-realm signature replay between `onyx-1` testnet and `gnoland-1` mainnet.
- **Decision:** Compute `domainPrefix()` dynamically at runtime as `"lockr:v3:" + runtime.ChainID() + ":" + cur.PkgPath() + ":"`, and bind `AuthorizeAction` challenges to `cur.Previous().PkgPath()`.
- **Consequences:** Signatures generated for `onyx-1` cannot be replayed on `gnoland-1`, and third-party realms get 1-line cryptographic isolation.

## ADR-004: Scoped Ed25519 Session Keys + Timelocked 2-of-N Guardian Recovery
- **Status:** Accepted (v2/v3)
- **Context:** Requiring biometric Passkey prompts for every high-frequency game move or AI agent action hurts UX, while losing a device without backup risks permanent lockouts.
- **Decision:** Support Passkey-authorized Ed25519 session keys with strict `MaxPerTx`, `Allowance`, `ExpiryHeight`, and monotonic `Nonce` (~8M gas per transfer, zero biometric prompt), plus 2-of-N guardian voting with a timelock (`RecoveryDelayBlocks`) that auto-revokes all active sessions upon key rotation.
- **Consequences:** High-frequency UX and social recovery without sacrificing non-custodial hardware security.
