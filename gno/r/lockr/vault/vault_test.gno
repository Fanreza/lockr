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

	testECPub    = "040c6c24b587d45424535b18a7144d7bc7b0dc10e3cba03e3a3347359476509f86ac62e2582124907153f37fa35326c9be4c4f7ba975a0bbf6e96e26170d226bd9"
	testEC2Pub65 = "0400592ba85af951bb2871bb843cd589b532848f76fcd47dd8549f2091464b6a3afffbb2497effad9d58192a1e04bcc4f28503b70a7cf782a1e38fa5aa285cb74b"
	testEC2Pub64 = "00592ba85af951bb2871bb843cd589b532848f76fcd47dd8549f2091464b6a3afffbb2497effad9d58192a1e04bcc4f28503b70a7cf782a1e38fa5aa285cb74b"
	testEdPub    = "ad42ad62484914e37bb2ada7d2f1b37a743205b7531fd44b7b0334f37c9f03a2"
	testSessPub  = "2aa413470f68cf72afcec288bbde5b3c547c05735c1c6d9178a50ff41f840fc6"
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
		`{"type":"webauthn.get","challenge":"-Pdr9fnl9Sl2GIyW0rsaagtVYWQ5odRpn5HlkvFebug","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30450220235b6eefcf076931e10e0403193b072f740c70da4e24be7608991405d13146a0022100e1557350dafea699cf109a3eb5b54a6abb00c41b2f551daaf2a5435a86bcca29",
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
		`{"type":"webauthn.get","challenge":"8jlVnEV-KaeYJcqT6Hsvs_SrIXxVEJVpavObUAhpYmc","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30440220695c55168ca3e037ada952c612a899b9fb28bb79a71a923ae12b17ea3800d37e022062ad762c376ca637efadc40d889184c01a8c013e18e7456248a571174e714200",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1200000 || b.GetCoin(charlieAddr, DefaultDenom)-charlieBefore != 300000 {
		t.Fatalf("Batch transfer amounts did not arrive")
	}

	AddSessionKey(cross(cur), "alice", "agent1", testSessPub, 500000, 1000000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000003",
		`{"type":"webauthn.get","challenge":"KKIvajBMeXi-SY7Ns8Cb7CNYgM4_-q7na319mgSHaqc","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502200539e2e24c0f19b1b4434b1f4d3ec48c0df2656c3fea72ec11c7a9633000876d022100ce49b2745e857e0da20d211cd9bf85a9e718ffb1d7277b0dea5cd821bf9dadd2",
	)
	ExecuteSessionTransfer(cross(cur), "alice", "agent1", bobAddr.String(), 250000, "api", "2edf44a2eb54cc98a6e051acc490d142614e4c13f7b52be5fa4db18bbd78b03ef0a248501fc02c9e5b11d3f306e1a5c1012f668e1f50cbcc7120f116dce62301")
	RevokeSessionKey(cross(cur), "alice", "agent1",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000004",
		`{"type":"webauthn.get","challenge":"26bz09U-pJFlbe6uJHgPYZjw_mV4EK5mjskOOOIN2N4","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502205047ed87cf6313f313385af9455ec45d92b0e4f3e3854d45e6f1cfc400547a40022100cc15c65c18770851aa9129a64a079a3b398eb79531786b06308947e9321afa93",
	)

	ConfigureGuardians(cross(cur), "alice", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"R4lnAjwK6W6FUR3uKg3BiFJOCkO7yatzjdkMjIhnlnU","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100b49e396713760be5d20b2471cfd7108779d5775c8a8fa8fb51e645f0c79d9d0f02202369cf4510df50ba457af68cc7a486c02ec071b5ed3cd598a44bd65343e05282",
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
		`{"type":"webauthn.get","challenge":"FEba-EFUP8n1HKa_70PZiOVl2ab1y263jR4iZZLIt_k","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100e16e9d0460344320632cd3130be6d3a67f3dea93a3a68c9415f4589e3f4de87c022028eaa9c175a6113edd40cce068676f1bd12820c52b8c9a443da877aa7cb43b64",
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
		`{"type":"webauthn.get","challenge":"thgM3T9M4LqmEqgzmad7AOmDT3N1nNE0QkcyszQZ1eA","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100d7ff2139b480984d852bf7c171fa31312ee2adb623c8ea54c89014f32ba3c608022048ac4bd05a6e96c8e8b8b8f1a0f01c4a8df311480b995e333fa28c5ee2484158",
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
		`{"type":"webauthn.get","challenge":"hzd8OSHdpZWCckVp-vUasbcDy7PzPz_pDm1aD4UhSBg","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"e3aa118c5d1f4cecae8365c6f69bd77bea4a293ff718fef85148e3905c65176e7b963f7db22bd3d9b3c0b9064660000772ed96d5214af947dea2310063665002",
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
		`{"type":"webauthn.get","challenge":"-Pdr9fnl9Sl2GIyW0rsaagtVYWQ5odRpn5HlkvFebug","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30450220235b6eefcf076931e10e0403193b072f740c70da4e24be7608991405d13146a0022100e1557350dafea699cf109a3eb5b54a6abb00c41b2f551daaf2a5435a86bcca29",
	)
	assertPanics(t, "passkey verification failed", func() {
		ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"-Pdr9fnl9Sl2GIyW0rsaagtVYWQ5odRpn5HlkvFebug","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"30450220235b6eefcf076931e10e0403193b072f740c70da4e24be7608991405d13146a0022100e1557350dafea699cf109a3eb5b54a6abb00c41b2f551daaf2a5435a86bcca29",
		)
	})
}

func TestAdversarialSignCountRollbackRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "scuser", -7, testECPub, 5000000)

	ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "init",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"l5DypXBty78IpwodyQ8IY2V6f7vEj1ncWAwpgc1MV_Y","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100e495f7cd3a237cf597735271885d76e5c9e253d36b2bf9e4e68c5ce794cac38502205bec7c2e683d855f5514aaaba3ac773c6e1a5cb8ad006d2e306ffd4686616e83",
	)
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "zero",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000000",
		`{"type":"webauthn.get","challenge":"rAzPT3BiSMdZ7xcEJUrv7uP-CIe5SENONadSgKEcM2o","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100c7cfbe3c74c7d0c5a8965ec274f188356726a78c2c8fd66d743f4bcb8208facc022004bd143285264690fa98071dd03c168f16d5ef1a0c6885af37ada2a9f353ec32",
		)
	})
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "eq",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000005",
		`{"type":"webauthn.get","challenge":"nB8a9E6NX4LsZTBJdj5fIxbPcpmM79yiuEI3zSehP7M","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100aa97bb1ef9e25b64c61605db8958dfa14b8a052f09a1f01bea3376e8916be14e022019d1064cd79633de8e3cbbc4710563897e8365258683b4261d6e5c2182beacfc",
		)
	})
}

func TestAdversarialWebAuthnBindingsAndDomainSeparation(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "secuser", -7, testECPub, 5000000)

	assertPanics(t, "crossOrigin", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"DDkq2HGNRkBvMS03LfvxJaYFoGaM7T7KAwgjkrcAhk4","origin":"https://lockr.gno.land","crossOrigin":true}`,
		"3044022048f6b43fce74f03c4104885fb84fcd33bac52a2d4b1804b04f9ee98d125faae1022026aaf2703571db3aa94dbc9259d33605d0e9cecc677e405f792bfed68308719d",
		)
	})
	assertPanics(t, "origin mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"DDkq2HGNRkBvMS03LfvxJaYFoGaM7T7KAwgjkrcAhk4","origin":"https://evil.example","crossOrigin":false}`,
		"3046022100fcbb0bb35f277d93e0d14cd4365e50c1551973a9c9debdd216874b24342e7fdb022100caa7276d4c209f5381adeeada92f189db62a1967c8e458d4b7c9e65b78093156",
		)
	})
	assertPanics(t, "rpIdHash mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9c180de0cd699ee78897c47cfdb3e7ee1d75906e31b7746a4747dea5369098370500000001",
		`{"type":"webauthn.get","challenge":"DDkq2HGNRkBvMS03LfvxJaYFoGaM7T7KAwgjkrcAhk4","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3044022009a6315338c56933006ef9f832bc5ba414028eaa55253a2d78be55b5d2c494a3022064b13e7fdc1615d8731a349527cc79beaf7e57688b7d7aadb341ec9eab6a91e3",
		)
	})
	assertPanics(t, "challenge mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"_0zFrkw-WREOummL8CDRsnU4sbOBcUwsI17fJ3VebKE","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3044022009a99450fde7c71dd5e7f280d414b19d00ec8ee61e901d4ce56e2be7ec7a651d02202a2493a4a40a2c58989adf7285fa73d97a0d2ac4185f954d06794a0bc3966112",
		)
	})
}

func TestAdversarialSessionCapsAllowanceAndAutoRevokeOnRecovery(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "suser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "suser", "bot1", testSessPub, 300000, 500000, 999999,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"dzmrM2oXAp19RjrEIXpj-sYYRa9HPHdWzSbxnqlD8L8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3046022100dfb53d61f74008b5b3bdd18578d4e4dc2489178f044bf407b99a66003c6991640221008c31edad50f6bac049359e0e86ba5dad4f0aaab98fd212d2e7fab9565edb303e",
	)

	assertPanics(t, "per-tx limit", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 400000, "over", "2fa5f2a079cfd0a5c84915abb647c4500ce50ca8f10739db38cad56cba7e20e7d5c88c57714174972aa74f73572591b6b9d1d14edd3945626fa12fcd143c940d")
	})

	ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 300000, "ok1", "fff593bfec696bbc190ea802da542c7b5236444fdb6378cf5dba027bd4257cc76ccdf6e0a039bfcae239cc3a8e8a9b8243e24c9e55ea49463f37fec195422903")

	assertPanics(t, "remaining session allowance", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 250000, "overallow", "7714181dfda260fdea3a1eea3b1a155b513711dfd87e90a410df8449b2c6fff31c5862774620884a74508b28df529c52fdf21e6dca8088e06703d3680997b304")
	})

	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"iS77uelQd0hF1-DXhGrDWF6e9CFjAF6sre1owxghtlA","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502207c3db83a3ebe2dbbe759b291f46d539404aae878e45a3a3d18ef2d6bbd1b45ba022100e3d13aebdde439c336e8202971d8637c1e8593c251ec0714952dfa58a45dd930",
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
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 100000, "ok2", "074e8d67adefaa8557d0903db9ac9ef474751b7fd0e0b4dd5a0191d055cf8f0aacb3c0d9ad92047d7a17969413f8ae7d9cc8453b043d2119b833373c7437460c")
	})
}

func TestAdversarialSessionKeyExpiryEnforced(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "expuser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "expuser", "shortbot", testSessPub, 100000, 500000, 500,
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000001",
		`{"type":"webauthn.get","challenge":"XTqvkjwwRHKR34NJc5tk3CXwaZlE--rVu4Q8JBTBYTA","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3045022100baa1358d01190d46a7bef62489b5a2c44d2a7cbdca8282583a7ffd83090a01f102206d5d7ca30d6201a62e40ee493297cca4826c821ed747259f3fb1c18b0d6dae62",
	)
	testing.SkipHeights(600)
	assertPanics(t, "session key expired", func() {
		ExecuteSessionTransfer(cross(cur), "expuser", "shortbot", bobAddr.String(), 50000, "late", "05b4678414897ce329e00f220d564a6afdb497a3d346c0076adea64dfe8676ff5a1f573fbbe552d6137f2fc2ad63467eee99b2c66576be096b08c931c50a2b02")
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
		`{"type":"webauthn.get","challenge":"dzmrM2oXAp19RjrEIXpj-sYYRa9HPHdWzSbxnqlD8L8","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"3046022100dfb53d61f74008b5b3bdd18578d4e4dc2489178f044bf407b99a66003c6991640221008c31edad50f6bac049359e0e86ba5dad4f0aaab98fd212d2e7fab9565edb303e",
	)
	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"9b59cbc5b53e5d34e6f83109243bee1ea53e7319efe143e2657b4c7741d5b1250500000002",
		`{"type":"webauthn.get","challenge":"iS77uelQd0hF1-DXhGrDWF6e9CFjAF6sre1owxghtlA","origin":"https://lockr.gno.land","crossOrigin":false}`,
		"304502207c3db83a3ebe2dbbe759b291f46d539404aae878e45a3a3d18ef2d6bbd1b45ba022100e3d13aebdde439c336e8202971d8637c1e8593c251ec0714952dfa58a45dd930",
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
