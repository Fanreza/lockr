package vault

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"
)

var (
	relayerAddr = address("g1dmt3sa5ucvecxuhf3j6ne5r0e3z4x7h6c03xc0")
	bobAddr     = address("g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c")
	charlieAddr = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")

	testECPub    = "04ff0864466434ed59120ff5d2b5117c0845cf3eb4d549bfa762fff93a346c536c3802921d07bc0e9ecd11ca5bd0bef54b2ab9f55e0083e7edf0b97317feb7f23b"
	testEC2Pub65 = "04fade409230bbdc424f890adedd3d8b23cdf01f730f9ecbdf3cf733fc2ffe81dbbab0d8b6ec3d919a66f7d8cb65ab3d48a81141963feef517a182bef7fd5480c8"
	testEC2Pub64 = "fade409230bbdc424f890adedd3d8b23cdf01f730f9ecbdf3cf733fc2ffe81dbbab0d8b6ec3d919a66f7d8cb65ab3d48a81141963feef517a182bef7fd5480c8"
	testEdPub    = "038705434ed3124897b08aaf251ab2c2477022dbf3dcda2f10755e6ec6ca91bd"
	testSessPub  = "a874a291f3127258023c8e500ff4dc5d9fd02c8c06e32e4c438dd574385df835"
)

func vaultAddr() address {
	return chain.PackageAddress(realmPkgPath)
}

func fundAndCreateAccount(cur realm, id string, alg int, pubHex string, deposit int64) {
	vAddr := vaultAddr()
	if deposit > 0 {
		testing.IssueCoins(relayerAddr, chain.NewCoins(chain.NewCoin(DefaultDenom, deposit)))
		testing.SetOriginSend(chain.NewCoins(chain.NewCoin(DefaultDenom, deposit)))
		testing.SetRealm(testing.NewUserRealm(relayerAddr))
		b := banker.NewBanker(banker.BankerTypeRealmSend, cur)
		b.SendCoins(relayerAddr, vAddr, chain.NewCoins(chain.NewCoin(DefaultDenom, deposit)))
	} else {
		testing.SetOriginSend(chain.Coins{})
		testing.SetRealm(testing.NewUserRealm(relayerAddr))
	}
	CreateAccount(cross(cur), id, "lockr.gno.land", "https://lockr.gno.land", alg, pubHex, true)
}

func assertPanics(t *testing.T, substr string, fn func()) {
	t.Helper()
	r := revive(fn)
	if r == nil {
		t.Fatalf("expected panic containing %q, but did not panic", substr)
	}
	if substr != "" {
		msg, ok := r.(string)
		if !ok || !strings.Contains(msg, substr) {
			t.Fatalf("expected panic containing %q, got %v", substr, r)
		}
	}
}

func TestEndToEndES256LifecycleAndTimelockedRotation(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "alice", -7, testECPub, 5000000)

	testing.IssueCoins(relayerAddr, chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	b := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	b.SendCoins(relayerAddr, vaultAddr(), chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	Deposit(cross(cur), "alice")
	if accounts["alice"].BalanceUgnot != 6000000 {
		t.Fatalf("expected 6000000 balance after deposit, got %d", accounts["alice"].BalanceUgnot)
	}

	bobBefore := b.GetCoin(bobAddr, DefaultDenom)
	charlieBefore := b.GetCoin(charlieAddr, DefaultDenom)
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"C18wK50RYJvwBXcbNFeOdX6LbRMD5q1cW0vZPqLHrZo","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100ef11403ebaea26fa75c6b050d4bf84a5d0214365232f7c70a6f5f9b793fe604b02206137284c0eaa548eaf5e20573bbaa0da2bdc83e5941ff573de391b9ada27b025",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1000000 {
		t.Fatalf("Passkey transfer did not arrive")
	}

	chWithSpaces := ComputeBatchTransferChallengeHex("alice", " "+bobAddr.String()+" , "+charlieAddr.String()+" ", " 200000 , 300000 ", "split")
	chCompact := ComputeBatchTransferChallengeHex("alice", bobAddr.String()+","+charlieAddr.String(), "200000,300000", "split")
	if chWithSpaces != chCompact {
		t.Fatalf("batch challenge canonicalization mismatch: %s vs %s", chWithSpaces, chCompact)
	}

	ExecuteBatchTransfer(cross(cur), "alice", " "+bobAddr.String()+" , "+charlieAddr.String()+" ", " 200000 , 300000 ", "split",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"WHKLuypqzjc2QZWFMAs-PgFX7mVap6yTJ8PaxDCP4-A","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022047f4e5ef1ffdaf0cca5891e1a7436dae2d6f21a884a6dd0627a2a7b34e448a280221009ab54670e304b6241a90b2bb22054414e6ace1115987739eef07ac9d7b9916f1",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1200000 || b.GetCoin(charlieAddr, DefaultDenom)-charlieBefore != 300000 {
		t.Fatalf("Batch transfer amounts did not arrive")
	}

	AddSessionKey(cross(cur), "alice", "agent1", testSessPub, 500000, 1000000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"Ph_9PZlVEhQpcz7GAWFjZ-crLXO8cnFiussL_pzdeik","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3044022071c2dd0684ea915d2e6ca85b9b534a65e097eaa2e3b55ceac643ed5363e6895b02205b7a8bd7ae2f0fdcf3407a11a06e0f6570fac6a7993413e8ee2a807e60d092f4",
	)
	ExecuteSessionTransfer(cross(cur), "alice", "agent1", bobAddr.String(), 250000, "api", "59488dc3e7a046faed8e14c823957d1bda1a95d2299ede8798ca0527edf1ff6026de6d3245153ce0801a13d1ab31dda3125d6105e783a3ebb6aadcec43a3dd06")
	RevokeSessionKey(cross(cur), "alice", "agent1",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000004",
		`{"type":"webauthn.get","challenge":"9Q2rBemNC6llOCEcmHaA32DLMV3UZoxqrYa_6MO55kE","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100fb2710cdc0f6e5517ff7241f38469c6ac38ae6f426a552b97f872078c4dfb85902207f83beb79c6458958858234e4f0d53f02cbbb4f0f7a931c8ea82405475c92d75",
	)

	ConfigureGuardians(cross(cur), "alice", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"BmdqU9VZIrqjnyljygtGyPNxVWugn1LgTGnwpJy44s8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304402207866095a8d6f10d329996d2008d83fd4a35b2eab6e23324f47671eac7d322af6022030ff30fb5c16dfe9945111d10c4cee4ffde6f329f7e6bea8443f182936cd77e0",
	)
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	if ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65) {
		t.Fatalf("1/2 vote should not queue recovery")
	}
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "alice", -7, testEC2Pub64) {
		t.Fatalf("64-byte and 65-byte P-256 votes failed to canonicalize into 2/2 quorum")
	}
	assertPanics(t, "timelock has not elapsed", func() {
		ExecuteRecovery(cross(cur), "alice")
	})
	CancelRecovery(cross(cur), "alice",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000006",
		`{"type":"webauthn.get","challenge":"cowgTYArzOmj9CnZeES0_5fgodHHfbYqrOmXWxzAJW8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3046022100acd6358cc6bce629b8f4c55c2e0e9ee52cc3ce9b380f8fed0d2478278cbb50780221008a5c391d06cc52e42c2752c320563e601ebb5d61fc3276081670e06c9dbf33dc",
	)
	if accounts["alice"].PendingRecovery != nil {
		t.Fatalf("CancelRecovery did not clear PendingRecovery")
	}

	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "alice", -7, testEC2Pub64) {
		t.Fatalf("expected recovery to queue")
	}
	origExecHeight := accounts["alice"].PendingRecovery.ExecutableHeight
	testing.SkipHeights(10)
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	if accounts["alice"].PendingRecovery.ExecutableHeight != origExecHeight {
		t.Fatalf("timelock-reset griefing detected: %d != %d", accounts["alice"].PendingRecovery.ExecutableHeight, origExecHeight)
	}
	testing.SkipHeights(RecoveryDelayBlocks - 10)
	ExecuteRecovery(cross(cur), "alice")
	if accounts["alice"].Alg != -7 || accounts["alice"].PubKeyHex != testEC2Pub65 {
		t.Fatalf("ES256 key rotation did not update account cleanly")
	}

	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 100000, "post-rot",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"tDs6RlBc5SCt2hc71-xRtP7DRWSkI5J71WQ0IFLquWM","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022079945d792d0c33d1583913a75ec4973963efb424dfeb8edda3807b664a7b9de80221009a5b5fe06134166633ca8104271dafdf14b1abc801755f052fdb33373603f88f",
	)

	if !strings.Contains(GetDomainPrefix(), "lockr:v4:dev:") {
		t.Fatalf("unexpected domain prefix: %s", GetDomainPrefix())
	}
	if !strings.Contains(GetStatsJSON(), `"transactions":4`) {
		t.Fatalf("unexpected stats JSON: %s", GetStatsJSON())
	}
	if !strings.Contains(ListAccountsPaginatedJSON(0, 10), `"id":"alice"`) {
		t.Fatalf("paginated list missing alice")
	}
	if !strings.Contains(Render(""), "Lockr") || !strings.Contains(Render("alice"), "KeyRotated") {
		t.Fatalf("Render output missing expected data")
	}
}

func TestEndToEndEd25519PasskeyAccount(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "eduser", -8, testEdPub, 2000000)
	b := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)

	ExecuteTransfer(cross(cur), "eduser", bobAddr.String(), 500000, "ed-tx",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"N5Z5dYNi5pdwEpII0HAXJqgVs6VIu5aDcvibAcKCuZ4","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"78e083fb725b69680d4dc2a5e974ea46abd14245032dc2201214059c2288293341ffcfc47cc6986c0caaa6a2cb7ed0c42fb49baca34247da96f762835d0b1800",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 500000 {
		t.Fatalf("Ed25519 Passkey transfer failed")
	}
}

func TestAdversarialCrossRealmCreateAccountAndDepositBlocked(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "alice", -7, testECPub, 4000000)

	testing.SetRealm(testing.NewCodeRealm("gno.land/r/attacker/evil"))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(DefaultDenom, 4000000)))
	assertPanics(t, "direct user call required", func() {
		CreateAccount(cross(cur), "attacker", "lockr.gno.land", "https://lockr.gno.land", -7, testECPub, true)
	})
	assertPanics(t, "direct user call required", func() {
		Deposit(cross(cur), "alice")
	})
}

func TestAdversarialNonceReplayRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "alice", -7, testECPub, 5000000)
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"C18wK50RYJvwBXcbNFeOdX6LbRMD5q1cW0vZPqLHrZo","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100ef11403ebaea26fa75c6b050d4bf84a5d0214365232f7c70a6f5f9b793fe604b02206137284c0eaa548eaf5e20573bbaa0da2bdc83e5941ff573de391b9ada27b025",
	)
	assertPanics(t, "passkey verification failed", func() {
		ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"C18wK50RYJvwBXcbNFeOdX6LbRMD5q1cW0vZPqLHrZo","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100ef11403ebaea26fa75c6b050d4bf84a5d0214365232f7c70a6f5f9b793fe604b02206137284c0eaa548eaf5e20573bbaa0da2bdc83e5941ff573de391b9ada27b025",
		)
	})
}

func TestAdversarialSignCountRollbackRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "scuser", -7, testECPub, 5000000)

	ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "init",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"005W6bJOR3by0TUzJsdyjamQc5xr9vyKqu7iYg82ZYY","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304402202d9739ddf1a75d98ef196dbb8815640335ba758eaf322f9713cc8a56e2d2009702201e74bb83bb6ed79ccdf6b31de5ce6b99262df53f06e292341087c49121d44e38",
	)
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "zero",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000000",
		`{"type":"webauthn.get","challenge":"OtdCYMhp6wsC-Q3FeZJuq5d_j22SO6oWG2eE3COzgPQ","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304402207a5f031c205bf1c1bf61a6f16cc6bbb0284b2cbfc0bb5e2f1550df765bbce4b202203c579b2149ea7966056e0f64f9f509b98c5bd63b7b63612fd05c58393bd75cae",
		)
	})
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "eq",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"mey-HPpKx3Obi3v8YrTGboYp5YhpM-rEWnCRqDH8hdY","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100e79df111890ff5d0276765b119ef8e24cbd784504abe98f4b5d57469f101f5de022036d74be59f7ddcf5b30951c68e66919eab028b891cf2891967335ee46919c56b",
		)
	})
}

func TestAdversarialWebAuthnBindingsAndDomainSeparation(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "secuser", -7, testECPub, 5000000)

	assertPanics(t, "crossOrigin", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"fN4d0CykW2dUhLyuk45Md7pnftx86A_tfTxSibrzz_o","origin":"https://lockr.gno.land","crossOrigin":true}`,
		"3046022100bb84e1453634de2ba4edacdb17a1d0f2f10e3d3bd792c4e310f78061fd92f959022100f256e2ad2ceee327bb3144624617b074ccf43e35d870fbc7cde84610c76ac1d9",
		)
	})
	assertPanics(t, "origin mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"fN4d0CykW2dUhLyuk45Md7pnftx86A_tfTxSibrzz_o","origin":"https://evil.example","crossOrigin":false}`,
		"3046022100d70e44c7462eaceff880cca22357d072ad783fa28dc6e3fa6778b7f427f4de08022100c17c42ff4888f45745a931d6e78c9895269d48c2eb679577d12d3fe0c701170d",
		)
	})
	assertPanics(t, "rpIdHash mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9c180de0cd699ee78897c47cfdb3e7ee1d75906e31b7746a4747dea5369098370500000001",
		`{"type":"webauthn.get","challenge":"fN4d0CykW2dUhLyuk45Md7pnftx86A_tfTxSibrzz_o","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30460221009fc1e2ec68387a5460720da8305592c5145967d614062fb4995b0235f338694b022100c07cbcc24d022273cb2e9afa70c662860110f23add68240435dbb652d3bb58ea",
		)
	})
	assertPanics(t, "challenge mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"_0zFrkw-WREOummL8CDRsnU4sbOBcUwsI17fJ3VebKE","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022003def68ee6880a1c6104b5ec0f1ec43171e64b1fb5aaa6962a3aa4b62d197d37022100f6050f0a11c7c664dfe3f825b35bc02e8ec904cd535c66bff161d1b9ee493a74",
		)
	})
}

func TestAdversarialSessionCapsAllowanceAndAutoRevokeOnRecovery(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "suser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "suser", "bot1", testSessPub, 300000, 500000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"UgSV3cxRy8S0XtFrNz6Q1REOJ0iYEvkWNMoHnxcb3go","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100d6a7a7a160b7e60174cb998115e7749ab4cf3e7193b94467c82e3061a05fde1802202a87d504de1e929025c3d3eb52e2ee896a928b733f5bc605891c6c6ea2f3a35f",
	)

	assertPanics(t, "per-tx limit", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 400000, "over", "267490a162ee4a86c8f45bb48d139701b5ed834eb076812fb50c7350775d5d9570d6e22c6b44a30320899c20bf6920b59b3ba0211e0b060d53d8519c7cb66b06")
	})

	ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 300000, "ok1", "bf45521d67dcbcbdcaf62ce3b8bafff1c2f5c1f7e785c47a93d743a0436b6192273ec845f9338011dad710b0210d473ee6b50084bd721e8cb5c3e2d95d184b07")

	assertPanics(t, "remaining session allowance", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 250000, "overallow", "ef84c2ee887666cd9c738d227c3f33254cef789de739f6668e227659ec05cfbfc57d637f963a6dd80b78657cc81c87259715ad6a2d5d6026f68ce2e567da600f")
	})

	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"xZSzCBlyYXxbMbmx_oAxTJU1C0aq8aXmEfnlNoUbCa8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304402204957085f5454c54f740235178f2efc35ae63adc217f4446cf1a8da682ff1c712022056c507d28bc971b5c1c1bd27ddbe2ec631da16a6e4a8e1597145951cf179465e",
	)
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	ApproveRecovery(cross(cur), "suser", -8, testEdPub)
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("expected recovery queued")
	}
	testing.SkipHeights(RecoveryDelayBlocks)
	ExecuteRecovery(cross(cur), "suser")
	if len(accounts["suser"].SessionOrder) != 0 {
		t.Fatalf("expected revoked sessions to be pruned on ExecuteRecovery, got %d", len(accounts["suser"].SessionOrder))
	}

	assertPanics(t, "not found or revoked", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 100000, "ok2", "5f3240196b0de620f756d5ea22d413c995a7fff5edf4c45d5a817ffdd4f9ad7906c2a285be054e44a70143de84d56ee222f59012587c8d27020ea2d763f17203")
	})
}

func TestAdversarialSessionKeyExpiryEnforced(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "expuser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "expuser", "shortbot", testSessPub, 100000, 500000, 500,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"8NcO5ymghs8sfjeEtBbwD4-2sKmgIz1mwQylMtCb-jM","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3046022100f29658f354cde052ce93c3f99b8b21138c44dc09bdd39dd10e9c7be8ee0a11750221008a5072d85da2d1c9666b24448e62a670482f24db8d04841ffa7ef4cae78e8b61",
	)
	testing.SkipHeights(600)
	assertPanics(t, "session key expired", func() {
		ExecuteSessionTransfer(cross(cur), "expuser", "shortbot", bobAddr.String(), 50000, "late", "7ac679b331c54e84fe754435b3aa055900834ba47dda2aa0aaea8d684cefcc12f4fb2d0abb49dab0f847bb3ed086ad1e72800dc38c052d9c4582a1676bd5d70d")
	})
}

func TestAdversarialGuardianSecurityAndMarkdownSanitization(cur realm, t *testing.T) {
	resetVault()
	testing.SetOriginSend(chain.Coins{})
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	assertPanics(t, "forbidden characters", func() {
		CreateAccount(cross(cur), "badmd", "evil.com`[phish](http://x)", "https://lockr.gno.land", -7, testECPub, true)
	})

	fundAndCreateAccount(cur, "suser", -7, testECPub, 5000000)

	assertPanics(t, "duplicate guardian", func() {
		ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+relayerAddr.String(), "00", "{}", "00")
	})
	assertPanics(t, "invalid guardian", func() {
		ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+",not-an-addr", "00", "{}", "00")
	})
	assertPanics(t, "between 2 and 5", func() {
		ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String()+","+charlieAddr.String()+","+relayerAddr.String()+","+bobAddr.String()+","+charlieAddr.String(), "00", "{}", "00")
	})

	AddSessionKey(cross(cur), "suser", "bot1", testSessPub, 300000, 500000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"UgSV3cxRy8S0XtFrNz6Q1REOJ0iYEvkWNMoHnxcb3go","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100d6a7a7a160b7e60174cb998115e7749ab4cf3e7193b94467c82e3061a05fde1802202a87d504de1e929025c3d3eb52e2ee896a928b733f5bc605891c6c6ea2f3a35f",
	)
	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"xZSzCBlyYXxbMbmx_oAxTJU1C0aq8aXmEfnlNoUbCa8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304402204957085f5454c54f740235178f2efc35ae63adc217f4446cf1a8da682ff1c712022056c507d28bc971b5c1c1bd27ddbe2ec631da16a6e4a8e1597145951cf179465e",
	)

	testing.SetRealm(testing.NewUserRealm(charlieAddr))
	assertPanics(t, "not a guardian", func() {
		ApproveRecovery(cross(cur), "suser", -8, testEdPub)
	})

	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	if ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("first vote should not queue")
	}
	if ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("duplicate vote from same guardian must not reach 2/2 quorum")
	}
	ApproveRecovery(cross(cur), "suser", -7, testEC2Pub65)
	if len(accounts["suser"].GuardianChoice) != 1 {
		t.Fatalf("guardian choice map bloated: %d", len(accounts["suser"].GuardianChoice))
	}

	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "suser", -7, testEC2Pub65) {
		t.Fatalf("expected PendingRecovery to be queued")
	}
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	if ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("switching vote to another proposal must not queue")
	}
	if accounts["suser"].PendingRecovery != nil {
		t.Fatalf("vote retraction failed to invalidate PendingRecovery")
	}
	testing.SkipHeights(RecoveryDelayBlocks)
	assertPanics(t, "no pending recovery queued", func() {
		ExecuteRecovery(cross(cur), "suser")
	})
}
