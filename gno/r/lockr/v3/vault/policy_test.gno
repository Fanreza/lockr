package vault

import (
	"strings"
	"testing"
)

func TestOnChainPolicyEngineEnforcement(cur realm, t *testing.T) {
	resetVault()
	resetV2State()

	const (
		ownerPubHex = "3e9749507d16cf6035f3a829e340d2744ce9230eef622128fde8c4308ae8151e"
		sessPubHex  = "7348aa18deb2e1c55024112ac5eb8d661caba5e0878f93844154a7a9daa1173f"
	)

	fundAndCreateAccount(cur, "poluser", -8, ownerPubHex, 5_000_000)

	// 1. Default policy allows transfers and reports default recoveryDelayBlocks
	if got := CheckTransferPolicy("poluser", bobAddr.String(), 1_000_000); got != "OK" {
		t.Fatalf("expected default policy OK, got %s", got)
	}
	if !strings.Contains(GetAccountPolicyJSON("poluser"), `"maxPerTxUgnot":0`) {
		t.Fatalf("unexpected default policy json: %s", GetAccountPolicyJSON("poluser"))
	}

	// 2. Reject overlapping allowlist + denylist
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	assertPanics(t, "both allowlist and denylist", func() {
		SetAccountPolicy(cross(cur), "poluser", 500_000, bobAddr.String(), bobAddr.String(), 50, false, "", "", "")
	})

	// 3. Configure on-chain policy: maxPerTx=500_000, allowlist=[bob], denylist=[charlie], recoveryDelay=50
	SetAccountPolicy(cross(cur), "poluser", 500_000, bobAddr.String(), charlieAddr.String(), 50, false,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"cEgnuPVdxKh2xqSCVCxMhclQhu40HSKUuaEgZ4eVRHY","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"c63da3f77df445797c6191e7856e37e48c2853dc02b99a44186a307fd85e0202c5ff6fe5a1f8eae7ee765aec1c6cc1469f97597467e90a15c0ee119c06f1b101",
	)

	polJSON := GetAccountPolicyJSON("poluser")
	if !strings.Contains(polJSON, `"maxPerTxUgnot":500000`) || !strings.Contains(polJSON, `"recoveryDelayBlocks":50`) {
		t.Fatalf("unexpected policy json after update: %s", polJSON)
	}

	// 4. On-chain dry-run simulator verifies all 4 cases
	if got := CheckTransferPolicy("poluser", bobAddr.String(), 300_000); got != "OK" {
		t.Fatalf("expected OK for allowlisted within cap, got %s", got)
	}
	if got := CheckTransferPolicy("poluser", bobAddr.String(), 600_000); !strings.Contains(got, "maxPerTxUgnot") {
		t.Fatalf("expected cap block, got %s", got)
	}
	if got := CheckTransferPolicy("poluser", charlieAddr.String(), 100_000); !strings.Contains(got, "denylist") {
		t.Fatalf("expected denylist block, got %s", got)
	}
	if got := CheckTransferPolicy("poluser", relayerAddr.String(), 100_000); !strings.Contains(got, "allowlist") {
		t.Fatalf("expected allowlist block, got %s", got)
	}

	// 5. ExecuteTransfer enforces policy on-chain before execution
	assertPanics(t, "policy violation", func() {
		ExecuteTransfer(cross(cur), "poluser", bobAddr.String(), 600_000, "over-cap", "", "", "")
	})
	assertPanics(t, "denylist", func() {
		ExecuteTransfer(cross(cur), "poluser", charlieAddr.String(), 100_000, "to-denied", "", "", "")
	})
	assertPanics(t, "allowlist", func() {
		ExecuteTransfer(cross(cur), "poluser", relayerAddr.String(), 100_000, "not-allowlisted", "", "", "")
	})

	// Compliant Passkey transfer succeeds
	ExecuteTransfer(cross(cur), "poluser", bobAddr.String(), 300_000, "compliant",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"iPYjRzoNiwWrKvBNGBfnhHfKKq4OolN-C-3Hnb1jkng","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"f5b4a9c965a99b469644eab547b6876cc060e56531c81ce83de9f7ae628c9785c3f345fd590ac8880bfc2f5efaad7e8ed782e10f7362a61f005ba7123ff8fc00",
	)
	if mustGetAccount("poluser").BalanceUgnot != 4_700_000 {
		t.Fatalf("expected 4,700,000 ugnot remaining, got %d", mustGetAccount("poluser").BalanceUgnot)
	}

	// 6. Delegated Ed25519 Session Key CANNOT bypass owner's on-chain policy (even with higher session cap!)
	AddSessionKey(cross(cur), "poluser", "agent1", sessPubHex, 900_000, 2_000_000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"3rpd54Xh7y9CNcAgIw0-40TY8Djbrzs2pUrW2xo0c70","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"a898acbae5bef48119829f3d873f87a3a25c892f945c478099571688fd4626c42a30d325394c0bc28618051553d1f2b13330443b772a22f780e774340a414200",
	)

	assertPanics(t, "maxPerTxUgnot", func() {
		ExecuteSessionTransfer(cross(cur), "poluser", "agent1", bobAddr.String(), 600_000, "agent-over-policy",
			"81068662bf760b0746acc3f8d6be166cc0e3e2040ed62a1674dc08879c767183772267073b474c02614adcdc8082fad21b26745b6084d949d657d32f04d03b0b",
		)
	})
	assertPanics(t, "denylist", func() {
		ExecuteSessionTransfer(cross(cur), "poluser", "agent1", charlieAddr.String(), 100_000, "agent-denied",
			"3380e8a1ff8c6a114ecd87ea479c370074b12789a2d08ef2d888341e8ae9ef527095389a7c9f63b1e41424f5a3cae380f4844ecdcf5a8319e48c2d5f74e2370d",
		)
	})

	// 7. Emergency Pause freezes even valid allowlisted session transfers
	SetAccountPolicy(cross(cur), "poluser", 500_000, bobAddr.String(), charlieAddr.String(), 50, true,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000004",
		`{"type":"webauthn.get","challenge":"mJnlM-NmzTfRQLwvoEzuN-LgY9q5cGn1nwSmbFWA928","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"0f1fc1ce2cde8a2823ad3727d31d2e429ad54c2527763d78b7c6eb636fc2d71041c820ba86e5754dc2fbf169d6db8c8c89659a0a789ff2c3251a06dc8a52680a",
	)

	assertPanics(t, "paused", func() {
		ExecuteSessionTransfer(cross(cur), "poluser", "agent1", bobAddr.String(), 100_000, "while-paused",
			"7c12822453f18c839a29bdf365ad361ff687d5049ced46ca5940a3299d9ab4b5d7cba73bb5160496eaab245f629e4f1f7fd595dac74f9e36458a34df850e2005",
		)
	})
}
