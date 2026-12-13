package vault

import (
	"chain/banker"
	"testing"

	"gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/lkr_token"
)

func TestV2GRC20AuthorizeActionAndRelayerPaymaster(cur realm, t *testing.T) {
	resetVault()
	resetV2State()
	fundAndCreateAccount(cur, "v2user", -8, "52c83afa0cf7052361cef3774489287fe342ff8b1625cc0f423171dc94fb7baa", 3000000)

	// 1. GRC20 LKR Faucet + Passkey-Signed GRC20 Transfer
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	FaucetLKRToAccount(cross(cur), "v2user", 100_000_000)
	if GetLKRBalance("v2user") != 100_000_000 {
		t.Fatalf("expected 100M micro-LKR, got %d", GetLKRBalance("v2user"))
	}
	bobLkrBefore := lkr_token.BalanceOf(bobAddr)
	ExecuteLKRTransfer(cross(cur), "v2user", bobAddr.String(), 40_000_000, "pay-lkr",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"-Brz7tQp7a8K2E0ZYa9k6mRLp0fAmaEygWlC2xrCGoo","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"da51a8d6cbfffb6af6d8acec03c0dd3e7c1c5645be20a6b71bb0abbee18f1b80be3eea347280a660aef7d0edf66aaa5efd634bba02227758f43b33295b22e604",
	)
	if GetLKRBalance("v2user") != 60_000_000 {
		t.Fatalf("expected 60M micro-LKR remaining, got %d", GetLKRBalance("v2user"))
	}
	if lkr_token.BalanceOf(bobAddr) != bobLkrBefore+40_000_000 {
		t.Fatalf("bob did not receive 40M micro-LKR")
	}

	// 2. Universal Cross-Realm Passkey AuthorizeAction + replay protection
	ok := AuthorizeAction(cross(cur), "v2user", "dao.vote", "prop42:yes",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"51oFWQBWse2tLVk2inZzL9FmK-LlniaO23D-utvlBv0","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"f3a8ae0afec0cd1abdb3a3e31f0153454f58162a97c3291ba17b41b8b7bc8c659d7484000487c24037f5f4f33af8f128a3c89e2ca82b4d2530ac4a29b55a1108",
	)
	if !ok {
		t.Fatalf("AuthorizeAction returned false")
	}
	assertPanics(t, "challenge", func() {
		AuthorizeAction(cross(cur), "v2user", "dao.vote", "prop42:yes",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
			`{"type":"webauthn.get","challenge":"51oFWQBWse2tLVk2inZzL9FmK-LlniaO23D-utvlBv0","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"f3a8ae0afec0cd1abdb3a3e31f0153454f58162a97c3291ba17b41b8b7bc8c659d7484000487c24037f5f4f33af8f128a3c89e2ca82b4d2530ac4a29b55a1108",
		)
	})

	// 3. EIP-4337-style Gasless Relayer Paymaster reimbursement
	b := banker.NewReadonlyBanker()
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)
	relBefore := b.GetCoin(relayerAddr, DefaultDenom)
	ExecuteTransferWithRelayerFee(cross(cur), "v2user", bobAddr.String(), 1_000_000, 150_000, "gasless",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"DeY_6iGPgvEMuwQVqVPFzGRVxIILHQR_W_3PAvQRMXs","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"a57fc9a3a49dc1b45ad2e2f433892b9231367a9e082ee0e30be250ead8a542b1b44681296165882c6a4e9be91c71642deb41c18d4c8c6ff76487151b387a510b",
	)
	if b.GetCoin(bobAddr, DefaultDenom) != bobBefore+1_000_000 {
		t.Fatalf("recipient did not receive 1 GNOT")
	}
	if b.GetCoin(relayerAddr, DefaultDenom) != relBefore+150_000 {
		t.Fatalf("relayer was not reimbursed 0.15 GNOT")
	}
	if accounts["v2user"].BalanceUgnot != 1_850_000 {
		t.Fatalf("expected 1,850,000 ugnot remaining, got %d", accounts["v2user"].BalanceUgnot)
	}
}
