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

	testECPub    = "0454996f8a0495e1e699c30eb1575c07cbe9d256274a9b22bc6ddcd6e0a73bec0d82e7fbbc86303fd9540e0bf520d55d7bfd357a7176fba707af894243d8c4fce0"
	testEC2Pub65 = "0432400ef49b1505e868b4677e34ea992cf72fe0f01ca61e4f6fb6c3b788eec0e9ce8d9eff7369c34168064bce4f89122c8e53672afcf0e5b81f8c5effba66ae0a"
	testEC2Pub64 = "32400ef49b1505e868b4677e34ea992cf72fe0f01ca61e4f6fb6c3b788eec0e9ce8d9eff7369c34168064bce4f89122c8e53672afcf0e5b81f8c5effba66ae0a"
	testEdPub    = "209336b9cad25faa5a5a51b6071ddae4ecadb452016f359e6a6901099d1097b5"
	testSessPub  = "1b53d0ced2b52c28692b3355a8a70db94046731a78809f434f9e12958529f77a"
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
	if mustGetAccount("alice").BalanceUgnot != 6000000 {
		t.Fatalf("expected 6000000 balance after deposit, got %d", mustGetAccount("alice").BalanceUgnot)
	}

	bobBefore := b.GetCoin(bobAddr, DefaultDenom)
	charlieBefore := b.GetCoin(charlieAddr, DefaultDenom)
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"B56QyiBcjdlROMYdDlN6Akp959twqW9oPrDn_5kmj2s","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100d61b21b1471d5f3d3e73b36f92a69ebdd6795ddc893cdd18d59d7e9999181c8e022075f0666421310a9cfef0943be1642da45ee3290da5e97c42dede6d113a68c4d2",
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
		`{"type":"webauthn.get","challenge":"abvV6za9JXzlz4dwJNFyqw8xR4UXCZ07-dIkMKIilHs","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3044022076e35f76f5b26b920e4b177f91e4cd7b6552a4f266a8247e4456739126bad40a0220152af0d365a5efd8fb2920dc8b5f0f4526af866541241d3775dd551389924326",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1200000 || b.GetCoin(charlieAddr, DefaultDenom)-charlieBefore != 300000 {
		t.Fatalf("Batch transfer amounts did not arrive")
	}

	AddSessionKey(cross(cur), "alice", "agent1", testSessPub, 500000, 1000000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"v0bcIkDjvvAstV8d25LMdLCiyDusrxN_V_uktruv-N8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502204fa41b2271ece4de50f136dcb926b431c622a5642aab9507226a06dc89fbf5da0221008aa07a8c5fa94458aa29a2c58d294b526e9e9e0af3e4b83131df1b0eba5e8ea3",
	)
	sessMsg := ComputeSessionTransferMessage("alice", "agent1", bobAddr.String(), 250000, "api")
	if !strings.Contains(sessMsg, "lockr:v3:dev:") {
		t.Fatalf("unexpected session message: %s", sessMsg)
	}
	ExecuteSessionTransfer(cross(cur), "alice", "agent1", bobAddr.String(), 250000, "api", "1d070f37001da66d429a19ca6cef1f0d294ed2341689f3b715b9b6916790160e5256a46f0061797a459fc689ca19ad5e5bd6d4c09eac8dd86db161c90e1e5d00")
	RevokeSessionKey(cross(cur), "alice", "agent1",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000004",
		`{"type":"webauthn.get","challenge":"N2Ddc4f-WkDx27VKXYsYmGnqgmlov9aAvrOTrdoEQq4","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022070068913736d4a535091b7df17b4514c16ede90a24651e86fde2fa309f569e94022100d8df96dab546cf70a051bda54c9b8b725ee8d3b80797fac0c17c0962c4d72763",
	)

	ConfigureGuardians(cross(cur), "alice", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"ACpLu95nY47k1hSsPDcSak_rTRvaxcwSKifAbvs90_Y","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502207f0622c263b19ea516cc61ddcebea408fb84977e3553d959fad79a6fa3b7f8f4022100c414c3552a10dd2b45ae239a1a39101b7fc981b643c6039f5b4da8704bcc609e",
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
		`{"type":"webauthn.get","challenge":"g3FbAOeH4oQ6o46ANIFXZ12MnzNNpA5eVBNnQ-j0kzQ","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022002005197e31ce265dc64b5e39a677c35bc0b93f466d7bd922bde5db86e2ae0c102210092423c33768d2f72e8b11451539fabfd5d172b9b840ed417e8fd39d5a1e017ce",
	)
	if mustGetAccount("alice").PendingRecovery != nil {
		t.Fatalf("CancelRecovery did not clear PendingRecovery")
	}

	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "alice", -7, testEC2Pub64) {
		t.Fatalf("expected recovery to queue")
	}
	origExecHeight := mustGetAccount("alice").PendingRecovery.ExecutableHeight
	testing.SkipHeights(10)
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	if mustGetAccount("alice").PendingRecovery.ExecutableHeight != origExecHeight {
		t.Fatalf("timelock-reset griefing detected: %d != %d", mustGetAccount("alice").PendingRecovery.ExecutableHeight, origExecHeight)
	}
	testing.SkipHeights(RecoveryDelayBlocks - 10)
	ExecuteRecovery(cross(cur), "alice")
	if mustGetAccount("alice").Alg != -7 || mustGetAccount("alice").PubKeyHex != testEC2Pub65 {
		t.Fatalf("ES256 key rotation did not update account cleanly")
	}

	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 100000, "post-rot",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"Q9vkMn_P4S_AnVfC8YpAOhLiEffHKHfoYpvxbyQUWGg","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502206c56f896238be2d3a18fd43f0c6d2b5ae8bab262be8756300a7bf7a6a7bd9496022100f49088ed409554d4ef48b67428016bc8a6fe5fcb6e2210ed9f93751edb0f126b",
	)

	if !strings.Contains(GetDomainPrefix(), "lockr:v3:dev:") {
		t.Fatalf("unexpected domain prefix: %s", GetDomainPrefix())
	}
	if !strings.Contains(GetStatsJSON(), `"transactions":4`) {
		t.Fatalf("unexpected stats JSON: %s", GetStatsJSON())
	}
	if !strings.Contains(ListAccountsPaginatedJSON(0, 10), `"id":"alice"`) {
		t.Fatalf("paginated list missing alice")
	}
	if !strings.Contains(Render(""), "Lockr v3") || !strings.Contains(Render("alice"), "KeyRotated") {
		t.Fatalf("Render output missing expected data")
	}
}

func TestEndToEndEd25519PasskeyAccount(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "eduser", -8, testEdPub, 2000000)
	b := banker.NewReadonlyBanker()
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)

	ExecuteTransfer(cross(cur), "eduser", bobAddr.String(), 500000, "ed-tx",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"9svTKhhjac8uiDD1apQRplB3H2gkd25RZ29EgUw1pw4","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"12309ed1daa25a32fe900358a4fb23485406a239c3c0c1a21b1d3216de4c98eba9f09c21cffb53f37d6898ff282746327dfa2c43aabf17e832a5967e5b21cc0d",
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
		`{"type":"webauthn.get","challenge":"B56QyiBcjdlROMYdDlN6Akp959twqW9oPrDn_5kmj2s","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100d61b21b1471d5f3d3e73b36f92a69ebdd6795ddc893cdd18d59d7e9999181c8e022075f0666421310a9cfef0943be1642da45ee3290da5e97c42dede6d113a68c4d2",
	)
	assertPanics(t, "passkey verification failed", func() {
		ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
			`{"type":"webauthn.get","challenge":"B56QyiBcjdlROMYdDlN6Akp959twqW9oPrDn_5kmj2s","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"3045022100d61b21b1471d5f3d3e73b36f92a69ebdd6795ddc893cdd18d59d7e9999181c8e022075f0666421310a9cfef0943be1642da45ee3290da5e97c42dede6d113a68c4d2",
		)
	})
}

func TestAdversarialSignCountRollbackRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "scuser", -7, testECPub, 5000000)

	ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "init",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"5J8xyD6kx2XRUHW9mzoGKjm1M7MdNezv5vgxajeu-5Q","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502204b532be168d18e456310c80a0da2a2fc564799e5a03a67b96dfa9fe7c38cfc8f0221008bc0052aca702b786a7a8927e2cfb3c422ef61deff0399773ce50b3f8ddd5b41",
	)
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "zero",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000000",
			`{"type":"webauthn.get","challenge":"WIN-RtdmeowzrHiCBGeamJcyYHYO2ZwkUhn2XnGxe9I","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"3045022100cadc391e9cb09a7bde74c082dfc65543cde3ec5348c210af0eb6494490161f0202207a021e0594333e82f4442786ae89b1b6d33f27476c5fa8fbdfbaa2f3ee9b6283",
		)
	})
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "eq",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
			`{"type":"webauthn.get","challenge":"ZhByGgWDe8T8iytpN8lxpOryVPxoj0fvnQhE9YhLo4A","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"30450220294b83281acfec78bdf915a3cebace35fad31ff88b6b2dfdc809888397bc014d022100a50d255311a6853ec4430eb7193be83e2245676834cdce461c861cf967d0f5b9",
		)
	})
}

func TestAdversarialWebAuthnBindingsAndDomainSeparation(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "secuser", -7, testECPub, 5000000)

	assertPanics(t, "crossOrigin", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
			`{"type":"webauthn.get","challenge":"oI6X3vWcRxZG2EeuDojBWg8zzmE0esceiRwk74igTbk","origin":"https://lockr.gno.land","crossOrigin":true}`,
			"3044022058261d96e5bf1b421cc7130cd0988d1182658b629813d226999c0e6c119110ea0220541ea08ff31ef29954ae869d0989c00076f307dcbc34902aa8cbbd8cff39bdd2",
		)
	})
	assertPanics(t, "origin mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
			`{"type":"webauthn.get","challenge":"oI6X3vWcRxZG2EeuDojBWg8zzmE0esceiRwk74igTbk","origin":"https://evil.example","crossOrigin":false}`,
			"3044022030a17ff66d5043fdd8a236cbdfdc8bf135b2b4bd7455f65043e15986580de01102201ad8a785ba313e188552106766aaf0e385a92152d5506ba6155c225e9a55530b",
		)
	})
	assertPanics(t, "rpIdHash mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"9c180de0cd699ee78897c47cfdb3e7ee1d75906e31b7746a4747dea5369098370500000001",
			`{"type":"webauthn.get","challenge":"oI6X3vWcRxZG2EeuDojBWg8zzmE0esceiRwk74igTbk","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"304502207d963c0034944fdba1b366ccf3aaf39a7311794fed5f36bfc2727de4f52aa1c3022100a49977fad1d39385190b85a25154e2bd4fa76d1cb68ae9c11b501167406db009",
		)
	})
	assertPanics(t, "challenge mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
			`{"type":"webauthn.get","challenge":"_0zFrkw-WREOummL8CDRsnU4sbOBcUwsI17fJ3VebKE","origin":"https://lockr.gno.land","crossOrigin":false}`,
			"3045022100d18df06a1cfb9094faa31e7a13d7e6a0af252f7c71299ed6d820bbb82162f98f022001cc7e5b61202e19cdc6a5a465be20498589bdc5f16664ec061375c7b6d69d14",
		)
	})
}

func TestAdversarialSessionCapsAllowanceAndAutoRevokeOnRecovery(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "suser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "suser", "bot1", testSessPub, 300000, 500000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"l5zBky6ok6h2Hk8U_oeDjNzR5C_a0TCKa9qTnoBsBxc","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30460221009d9deb10c3e674d2816ae1df0d58b237f5dab350a4819bad6050aa642d26757b022100ed8b571fe46d6322f7b427a6be2916de577c20d7e184bcd830dd1ffcba93bd9d",
	)

	assertPanics(t, "per-tx limit", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 400000, "over", "13bf66f7177ef8eada3c7018ce266f47c5909c40a8b7b6911ff5ea1067d71b8f6d099d63dfb85e890615ae11d048ea34fa3ea14f9cac53096f5df13c9bdf5a03")
	})

	ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 300000, "ok1", "78671c2badea7a66027dcf24d084ee44abfe700309ca76c563689a638f013fb2f451d2e43ce76dd3ab8ce4b5ad5167aab29adf9db40d599c08ac0d6e7094c206")

	assertPanics(t, "remaining session allowance", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 250000, "overallow", "0d0d6eeba3b0810332e4bf2a7a2c55e7f4fc155060877941f5afc162eec2ba34739b0a5f052acacbaf68162181210f3491ea9602491573621e7cf2f6ad675501")
	})

	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"7XeVeI6QOSWzw9KKLvncpW0866F_6-mw64zqgDbHX7s","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022039ce9c3474c87ba1e07d9b80557503074e966cf90181a12d6152bec88858de35022100b2378b3d7bf03cda1243a08970952ea3205df616086cd82bcadc1bfa86b51706",
	)
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	ApproveRecovery(cross(cur), "suser", -8, testEdPub)
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("expected recovery queued")
	}
	testing.SkipHeights(RecoveryDelayBlocks)
	ExecuteRecovery(cross(cur), "suser")
	if len(mustGetAccount("suser").SessionOrder) != 0 {
		t.Fatalf("expected revoked sessions to be pruned on ExecuteRecovery, got %d", len(mustGetAccount("suser").SessionOrder))
	}

	assertPanics(t, "not found or revoked", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 100000, "ok2", "7e90d6f3ef2a73c8b0893b8c62a9a459b2b68ee908ac6222e663213b3a7c846bc419213a176fa189933eafcc858fb5735ae8f075e3050568dd56a9ad5a89160d")
	})
}

func TestAdversarialSessionKeyExpiryEnforced(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "expuser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "expuser", "shortbot", testSessPub, 100000, 500000, 500,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"pt4G4iU0BqiJfkFZPFFKlY-7ir8KoJaqLGW3SJ7ME6Y","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022039ee8317e9da00179202ab883ae76cd53bee48f0d3ef7e8db9b0e98a6b99fd51022100cf7b5521bb29100453889111ac27e59cdd0847863cf5b57ab3d855500c1c4e92",
	)
	testing.SkipHeights(600)
	assertPanics(t, "session key expired", func() {
		ExecuteSessionTransfer(cross(cur), "expuser", "shortbot", bobAddr.String(), 50000, "late", "298e403f12ccd77641ef9b169360b806e508d92191ce80babe1a60aa0425a824b963f2cd7d464ac97da016d206b07b81ba6eb7daa6688dfbaea342c25b721401")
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
		`{"type":"webauthn.get","challenge":"l5zBky6ok6h2Hk8U_oeDjNzR5C_a0TCKa9qTnoBsBxc","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30460221009d9deb10c3e674d2816ae1df0d58b237f5dab350a4819bad6050aa642d26757b022100ed8b571fe46d6322f7b427a6be2916de577c20d7e184bcd830dd1ffcba93bd9d",
	)
	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"7XeVeI6QOSWzw9KKLvncpW0866F_6-mw64zqgDbHX7s","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022039ce9c3474c87ba1e07d9b80557503074e966cf90181a12d6152bec88858de35022100b2378b3d7bf03cda1243a08970952ea3205df616086cd82bcadc1bfa86b51706",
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
	if len(mustGetAccount("suser").GuardianChoice) != 1 {
		t.Fatalf("guardian choice map bloated: %d", len(mustGetAccount("suser").GuardianChoice))
	}

	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "suser", -7, testEC2Pub65) {
		t.Fatalf("expected PendingRecovery to be queued")
	}
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	if ApproveRecovery(cross(cur), "suser", -8, testEdPub) {
		t.Fatalf("switching vote to another proposal must not queue")
	}
	if mustGetAccount("suser").PendingRecovery != nil {
		t.Fatalf("vote retraction failed to invalidate PendingRecovery")
	}
	testing.SkipHeights(RecoveryDelayBlocks)
	assertPanics(t, "no pending recovery queued", func() {
		ExecuteRecovery(cross(cur), "suser")
	})
}
