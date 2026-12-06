# Signet Developer Integration Guide

Integrate native NIST P-256 (`secp256r1`) signature verification and W3C WebAuthn / Passkey authentication (TouchID, FaceID, Windows Hello, Android Keystore, YubiKey) into any Gno.land realm in under 15 lines of code.

---

## 1. Verify Any NIST P-256 Signature in a Gno Realm

Import `p/signet/v3/p256` directly on `onyx-1` (no external dependencies, zero `math/big` needed):

```go
import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/p256"

// Parse 33-byte compressed (0x02/0x03), 65-byte uncompressed (0x04), or 64-byte raw key:
pk, ok := p256.ParsePubKey(rawPubBytes)
if !ok {
    panic("invalid NIST P-256 public key")
}

// Precompute 4-chunk CombTable once at registration (cuts verification from 256 -> 64 doublings):
comb, ok := p256.BuildCombTable(pk.X, pk.Y)

// Verify ASN.1 DER WebAuthn signature in ~480M gas (<5% of onyx-1 10B block limit):
valid := p256.VerifyDERWithComb(comb, sha256Digest[:], derSigBytes)
```

---

## 2. Gate Any Gno Realm Function with TouchID / Windows Hello

Import `p/signet/v3/webauthn` (see full working example in [`gno/r/signet/examples/passkey_gate`](../gno/r/signet/examples/passkey_gate/gate.gno)):

```go
import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn"

parsed, err := webauthn.VerifyP256Assertion(nil, nil, ownerComb, webauthn.Assertion{
    AuthenticatorData: authDataBytes,
    ClientDataJSON:    clientDataBytes,
    Signature:         derSigBytes,
}, webauthn.VerifyOptions{
    ExpectedRPID:      "app.example.com",
    ExpectedOrigin:    "https://app.example.com",
    ExpectedChallenge: expectedChallenge32Bytes,
    RequireUV:         true, // Enforce biometric / PIN verification
})
if err != nil {
    panic("passkey auth failed: " + err.Error())
}
// Optional hardware clone detection:
if parsed.SignCount > 0 || lastSignCount > 0 {
    if parsed.SignCount <= lastSignCount {
        panic("signCount rollback detected")
    }
    lastSignCount = parsed.SignCount
}
```

---

## 3. Browser / Node.js SDK (`@signet/sdk`)

Zero-dependency ESM with full TypeScript declarations (`index.d.ts`) and cross-platform Web Crypto / UTF-8 support:

```ts
import {
  SignetClient,
  extractP256PublicKeyFromSPKI,
  buildAdenaContractMessage,
} from "@signet/sdk";

const signet = new SignetClient();
const domain = await signet.getDomainPrefix();
const alice = await signet.getAccount("alice");

// Extract and validate 91-byte P-256 SPKI key from navigator.credentials.create():
const pubKeyHex = extractP256PublicKeyFromSPKI(cred.response.getPublicKey());

// Build Adena DoContract message for gasless/relayed broadcast:
const msg = buildAdenaContractMessage({
  caller: relayerAddress,
  func: "ExecuteTransfer",
  args: ["alice", toAddr, 500000, "coffee", authDataHex, clientDataJSON, derSigHex],
});
```

---

## 4. CLI & AI Agent MCP Server

```bash
# CLI: inspect live onyx-1 vault or build shell-safe relayer tx
node packages/cli/bin/signet.mjs stats
node packages/cli/bin/signet.mjs account alice
node packages/cli/bin/signet.mjs challenge alice g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c 500000 coffee
```

```json
{
  "mcpServers": {
    "signet": {
      "command": "node",
      "args": ["packages/mcp/server.mjs"]
    }
  }
}
```
