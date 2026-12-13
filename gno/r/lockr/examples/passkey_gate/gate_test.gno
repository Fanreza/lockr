package passkey_gate

import (
	"strings"
	"testing"
)

func TestPasskeyGateExample(cur realm, t *testing.T) {
	// Register a 33-byte compressed SEC1 P-256 key (same key as webauthn_test.gno)
	// Uncompressed: 04 || 55d27d... || 05e2bf...ee (Y ends in 0xee -> even -> 0x02 prefix)
	compPub := "0255d27d9210f7d42f9d2dbda2556abd1b5e7581964f232258e5b097432dce2740"
	RegisterOwner(cross(cur), compPub)
	if ownerComb == nil {
		t.Fatalf("ownerComb not initialized")
	}
	if !strings.Contains(Render(""), "Counter: 0") {
		t.Fatalf("unexpected render output: %s", Render(""))
	}
}
