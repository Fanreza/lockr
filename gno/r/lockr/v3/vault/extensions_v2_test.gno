package vault

import (
	"chain/banker"
	"testing"

	"gno.land/r/g19uas8z74emcj524csnt8ldpnwu2nltfa67t97x/lockr/v2/lkr_token"
)

func TestV2GRC20AuthorizeActionAndRelayerPaymaster(cur realm, t *testing.T) {
	resetVault()
	resetV2State()
	fundAndCreateAccount(cur, "v2user", -8, "eeab610b9c78e38c48a6f2d6e04691061b412fd0d51f4db3b22f15f8496aa194", 3000000)

	// 1. GRC20 LKR Faucet + Passkey-Signed GRC20 Transfer
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	FaucetLKRToAccount(cross(cur), "v2user", 100_000_000)
	if GetLKRBalance("v2user") != 100_000_000 {
		t.Fatalf("expected 100M micro-LKR, got %d", GetLKRBalance("v2user"))
	}
	bobLkrBefore := lkr_token.BalanceOf(bobAddr)
	ExecuteLKRTransfer(cross(cur), "v2user", bobAddr.String(), 40_000_000, "pay-lkr",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"03w8LsK5vcMH5-HoN_LT5BRD2VHzswSU5LiwObzmIzc","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"654e290c2863b3d05bd2800ba45bc5e64bd1aff155c695af0a4dd426aab0341a760684f3569ce8bf4ca7a24d4fb123b2d5e0323ed69c2f457a929d0410652c0d",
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
		`{"type":"webauthn.get","challenge":"pgTym4PWod9Z1FT5HXQz93_m7ya4rRJTP98dE6otqug","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"f7e8607309693d9402d29deb276e73034f548fb669e9c066d2e824db81409c96a34915d5c90f95fb6d1bd6aaf63746496a7195c95dd521ed88a3820154924c0a",
	)
	if !ok {
		t.Fatalf("AuthorizeAction returned false")
	}
	assertPanics(t, "challenge", func() {
		AuthorizeAction(cross(cur), "v2user", "dao.vote", "prop42:yes",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
			`{"type":"webauthn.get","challenge":"pgTym4PWod9Z1FT5HXQz93_m7ya4rRJTP98dE6otqug","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"f7e8607309693d9402d29deb276e73034f548fb669e9c066d2e824db81409c96a34915d5c90f95fb6d1bd6aaf63746496a7195c95dd521ed88a3820154924c0a",
		)
	})

	// 3. EIP-4337-style Gasless Relayer Paymaster reimbursement
	b := banker.NewReadonlyBanker()
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)
	relBefore := b.GetCoin(relayerAddr, DefaultDenom)
	ExecuteTransferWithRelayerFee(cross(cur), "v2user", bobAddr.String(), 1_000_000, 150_000, "gasless",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"SQPpyHuxrj7jrk9b7BHs5H2PXZes6fqt_EKRmJBUsHs","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"089cc5c2e265be7d7a222d7bf532caf331280e3bed3a83caf7bcf84d37ecbae2a2e78bb271f592964c2db6c8fd303d095f9f217a57a3667df8772c0fa45f7b0d",
	)
	if mustGetAccount("v2user").BalanceUgnot != 1_850_000 {
		t.Fatalf("expected 1,850,000 ugnot remaining, got %d", mustGetAccount("v2user").BalanceUgnot)
	}
	if b.GetCoin(bobAddr, DefaultDenom) != bobBefore+1_000_000 {
		t.Fatalf("bob did not receive 1,000,000 ugnot")
	}
	if b.GetCoin(relayerAddr, DefaultDenom) != relBefore+150_000 {
		t.Fatalf("relayer did not receive 150,000 ugnot fee")
	}
}
