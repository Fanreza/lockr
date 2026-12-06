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

	testECPub    = "04fe8301101670e19699f167dee3f36a686a50b3ade57b6bfb11010220fa5f1385f9945efaca7cf2c9dde3bb472cfcc575ded5ec11b3a23f84f17f4f28fd5dcf24"
	testEC2Pub65 = "04a60357eae51fb940639e43a408b375765e963e6f3bb06dceb833ce97fa826285a4a04273dd964bca7ec18f3ae87139e82f62df8f6a733b3fdc7ff23c831a720e"
	testEC2Pub64 = "a60357eae51fb940639e43a408b375765e963e6f3bb06dceb833ce97fa826285a4a04273dd964bca7ec18f3ae87139e82f62df8f6a733b3fdc7ff23c831a720e"
	testEdPub    = "76f46c0a3a83a2b88cb90651b06b42260b60cb83faa92123b92df754b53baf0b"
	testSessPub  = "0590efddfd87a75df05e00fbb73ff4a799fb11b0856e985344fc43cec4b0cf85"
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
	CreateAccount(cross(cur), id, "signet.gno.land", "https://signet.gno.land", alg, pubHex, true)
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

	// Deposit additional 1 GNOT
	testing.IssueCoins(relayerAddr, chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	b := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	b.SendCoins(relayerAddr, vaultAddr(), chain.NewCoins(chain.NewCoin(DefaultDenom, 1000000)))
	Deposit(cross(cur), "alice")
	if accounts["alice"].BalanceUgnot != 6000000 {
		t.Fatalf("expected 6000000 balance after deposit, got %d", accounts["alice"].BalanceUgnot)
	}

	// Single Passkey Transfer (1 GNOT -> Bob)
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)
	charlieBefore := b.GetCoin(charlieAddr, DefaultDenom)
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"KdbsFBP6JihfcLJDO8h3S3jc9e-YXZ_eytkp2ewI7Ss","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3046022100d790136e2bd01591f4b8f52b4a72a43701407d10dd136fcad5908a98cc351568022100ae20eef73701ab23a9669f7031fd331b76936830b1106786b4cfdc02c196e0e0",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1000000 {
		t.Fatalf("Passkey transfer did not arrive")
	}

	// Verify ComputeBatchTransferChallengeHex canonicalizes whitespace identically to ExecuteBatchTransfer
	chWithSpaces := ComputeBatchTransferChallengeHex("alice", " "+bobAddr.String()+" , "+charlieAddr.String()+" ", " 200000 , 300000 ", "split")
	chCompact := ComputeBatchTransferChallengeHex("alice", bobAddr.String()+","+charlieAddr.String(), "200000,300000", "split")
	if chWithSpaces != chCompact {
		t.Fatalf("batch challenge canonicalization mismatch: %s vs %s", chWithSpaces, chCompact)
	}

	// Atomic Batch Passkey Transfer with whitespace in CSV
	ExecuteBatchTransfer(cross(cur), "alice", " "+bobAddr.String()+" , "+charlieAddr.String()+" ", " 200000 , 300000 ", "split",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000002",
		`{"type":"webauthn.get","challenge":"qz3tgR8t2AXqNScYV0rSiaSnKtIJ_AqoXy4QjjSF_hY","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022100f45e898d9ac6802ab6d260cf97ee99f2a3c185a8b19f22383604753e7d8242db022028f4756d6026039ee113cfe5739767d8b7f3e837460c554f75cceeb836d1f56c",
	)
	if b.GetCoin(bobAddr, DefaultDenom)-bobBefore != 1200000 || b.GetCoin(charlieAddr, DefaultDenom)-charlieBefore != 300000 {
		t.Fatalf("Batch transfer balances mismatch")
	}

	// Add Session Key + Execute Session Transfer + Revoke Session Key
	AddSessionKey(cross(cur), "alice", "agent1", testSessPub, 500000, 1000000, 999999,
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000003",
		`{"type":"webauthn.get","challenge":"y38T2ZznHBkzrUzW8Y-feXuLx52XK5GHMTGYYn6w-DU","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3044022031ca511f0068aaa2d7ace68f857a85cbbc4387f2e759bfeed037f454f951680a02202ce60a8761bcecdd9f7869aeac61e069f9b9473ab159bf74ccd2e4b24a9fa9ba",
	)
	ExecuteSessionTransfer(cross(cur), "alice", "agent1", bobAddr.String(), 250000, "api", "6e947dfa68a4457277e2d3aeab9d63918a20b15e3ff3629662a663ebe5cd434a8b65cf471bedcdc546cd282741cdf0369880f91561497aaeac4f9dd4525c970e")
	RevokeSessionKey(cross(cur), "alice", "agent1",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000004",
		`{"type":"webauthn.get","challenge":"2O6fPaillEQKoA0zQZRPZalblAv-fFiNiayEQOP6TkM","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022027bcb4f6d42251c7793a42a73ea24a52591117ca60f65e095435d19a756bd3ca0221009c5d56de0ee017f397d2ca53969b3937caea0244b374bf135fa6caaeeac9f962",
	)

	// Configure Guardians -> 2-of-2 queues PendingRecovery -> premature ExecuteRecovery panics -> Owner CancelRecovery aborts!
	ConfigureGuardians(cross(cur), "alice", relayerAddr.String()+","+bobAddr.String(),
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000005",
		`{"type":"webauthn.get","challenge":"kSKGQN3JJXNX73gNeEq2CbzBei-l4LiuC3oV6JY43zc","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022100d3e376b2f873032f1a8336e0f69d19646269a11cd24c5a9959ef26de17330e9002205b937217a63b364584b0eb8d4aeea448dfbaca7052263377ced110dcfac41a73",
	)
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	if ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65) {
		t.Fatalf("1/2 vote should not queue recovery")
	}
	// Guardian 2 votes using 64-byte raw P-256 key -> MUST canonicalize and merge with Guardian 1's 65-byte vote!
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "alice", -7, testEC2Pub64) {
		t.Fatalf("64-byte and 65-byte P-256 votes failed to canonicalize into 2/2 quorum")
	}
	// Premature execution before RecoveryDelayBlocks must panic!
	assertPanics(t, "timelock has not elapsed", func() {
		ExecuteRecovery(cross(cur), "alice")
	})
	// Owner cancels queued recovery during timelock window!
	CancelRecovery(cross(cur), "alice",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000006",
		`{"type":"webauthn.get","challenge":"GFyiGQ4FhVHRYeAWYGKslfFUE0ucuTHudVaWsJOfYRs","origin":"https://signet.gno.land","crossOrigin":false}`,
		"304402205599f357dfccf69a843322449ba5baa4e04bcb97c87c479a03e4ebb76c47d27402207251bb53fa4310b3f9ab9e09e98219b15a63ba68a9616cd810d227e9c732daf0",
	)
	if accounts["alice"].PendingRecovery != nil {
		t.Fatalf("CancelRecovery did not clear PendingRecovery")
	}

	// Re-queue 2-of-2 ES256 rotation, test timelock-reset griefing immunity, advance height, and finalize!
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	testing.SetRealm(testing.NewUserRealm(bobAddr))
	if !ApproveRecovery(cross(cur), "alice", -7, testEC2Pub64) {
		t.Fatalf("expected recovery to queue")
	}
	origExecHeight := accounts["alice"].PendingRecovery.ExecutableHeight
	testing.SkipHeights(10)
	// Re-calling ApproveRecovery for the same queued proposal MUST NOT reset ExecutableHeight!
	ApproveRecovery(cross(cur), "alice", -7, testEC2Pub65)
	if accounts["alice"].PendingRecovery.ExecutableHeight != origExecHeight {
		t.Fatalf("timelock-reset griefing detected: %d != %d", accounts["alice"].PendingRecovery.ExecutableHeight, origExecHeight)
	}
	testing.SkipHeights(RecoveryDelayBlocks - 10)
	ExecuteRecovery(cross(cur), "alice")
	if accounts["alice"].Alg != -7 || accounts["alice"].PubKeyHex != testEC2Pub65 {
		t.Fatalf("ES256 key rotation did not update account cleanly")
	}

	// Prove newly rotated ES256 key signs and executes a transfer!
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 100000, "post-rot",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"FOA4rd9pOeLJbhON6NH5f81G5UE0Glbi-Ymbi3FwXE8","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3046022100b06af54c44af49573dcc1bad5264682e98bf128e7a58d82d79092be8229cc4eb022100ffc7c18c14c66fafb7c63d6526a98b17dfc5a890da68e74602351edc1537de16",
	)

	if !strings.Contains(GetDomainPrefix(), "signet:v4:dev:") {
		t.Fatalf("unexpected domain prefix: %s", GetDomainPrefix())
	}
	if !strings.Contains(GetStatsJSON(), `"transactions":4`) {
		t.Fatalf("unexpected stats JSON: %s", GetStatsJSON())
	}
	if !strings.Contains(ListAccountsPaginatedJSON(0, 10), `"id":"alice"`) {
		t.Fatalf("paginated list missing alice")
	}
	if !strings.Contains(Render(""), "Signet v4:") || !strings.Contains(Render("alice"), "KeyRotated") {
		t.Fatalf("Render output missing expected data")
	}
}

func TestEndToEndEd25519PasskeyAccount(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "eduser", -8, testEdPub, 2000000)
	b := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	bobBefore := b.GetCoin(bobAddr, DefaultDenom)

	ExecuteTransfer(cross(cur), "eduser", bobAddr.String(), 500000, "ed-tx",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"TwS9NUpkX3A5GsvueK3UyvEb3bGeI7isUt3JgH5MkD4","origin":"https://signet.gno.land","crossOrigin":false}`,
		"750079660977b1df9b5a0166b6cf31446d1056dfb37fbb0f03277e992bd59b930b5a37e171c9ab8d21c228432f0d71de2bd3b35b6da04ace39c9d9180556ab01",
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
		CreateAccount(cross(cur), "attacker", "signet.gno.land", "https://signet.gno.land", -7, testECPub, true)
	})
	assertPanics(t, "direct user call required", func() {
		Deposit(cross(cur), "alice")
	})
}

func TestAdversarialNonceReplayRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "alice", -7, testECPub, 5000000)
	ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"KdbsFBP6JihfcLJDO8h3S3jc9e-YXZ_eytkp2ewI7Ss","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3046022100d790136e2bd01591f4b8f52b4a72a43701407d10dd136fcad5908a98cc351568022100ae20eef73701ab23a9669f7031fd331b76936830b1106786b4cfdc02c196e0e0",
	)
	assertPanics(t, "passkey verification failed", func() {
		ExecuteTransfer(cross(cur), "alice", bobAddr.String(), 1000000, "coffee",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
			`{"type":"webauthn.get","challenge":"KdbsFBP6JihfcLJDO8h3S3jc9e-YXZ_eytkp2ewI7Ss","origin":"https://signet.gno.land","crossOrigin":false}`,
			"3046022100d790136e2bd01591f4b8f52b4a72a43701407d10dd136fcad5908a98cc351568022100ae20eef73701ab23a9669f7031fd331b76936830b1106786b4cfdc02c196e0e0",
		)
	})
}

func TestAdversarialSignCountRollbackRejected(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "scuser", -7, testECPub, 5000000)

	ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "init",
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000005",
		`{"type":"webauthn.get","challenge":"RDIIoeWVO9g6f7q9ofPBfLjClhYw2rHv8JhSFDrH8VE","origin":"https://signet.gno.land","crossOrigin":false}`,
		"304402203f37f2178ccf7a9bd2d5b7a6ab7c8bde96c3f14e419c3e2be3e826b3a3691fc502206a018abb05fb73b84467de2c5c5f43c7bebaff1e015e20943226d4692457b3ec",
	)
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "zero",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000000",
			`{"type":"webauthn.get","challenge":"L3ntTFJ5lhojARcvES0MhbHs0WTJflqiz5W1gxs6g4I","origin":"https://signet.gno.land","crossOrigin":false}`,
			"304402203c5aedb58bec92d5e6cb4e37ff2a32f3d0f275f5080db76a3c647fdd318603e3022006e1ea54ff1aec2a0d352e8bd67ab56b14ee78d001e2a90a9988a64d54e33ccb",
		)
	})
	assertPanics(t, "signCount rollback", func() {
		ExecuteTransfer(cross(cur), "scuser", bobAddr.String(), 100000, "eq",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000005",
			`{"type":"webauthn.get","challenge":"ry8KYY6u0mTSgYASnm8EmkK8kzcLnSN3kmNuyvzZ7xI","origin":"https://signet.gno.land","crossOrigin":false}`,
			"3046022100e021a10ca2005b9bce52c13a235592288c261a68638e3f237427b0740ad3a8ff022100cebb129278a159536e399135f8d511c8f514523deb8affacd8d5f62b8a7bc383",
		)
	})
}

func TestAdversarialWebAuthnBindingsAndDomainSeparation(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "secuser", -7, testECPub, 5000000)

	assertPanics(t, "crossOrigin", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
			`{"type":"webauthn.get","challenge":"yuNdmegbW5U77f3vAJM-Q-nOOA0xDvXMDvesKIbQjqc","origin":"https://signet.gno.land","crossOrigin":true}`,
			"3045022028a838d9c20678dc75a0cab89403f33ca8d0e435d43f9eaf0526310b18f0b930022100a0cc4e841a48f6dd3282a751afedb0d138fd10b0acf07d378df626fa16627d9b",
		)
	})
	assertPanics(t, "origin mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
			`{"type":"webauthn.get","challenge":"yuNdmegbW5U77f3vAJM-Q-nOOA0xDvXMDvesKIbQjqc","origin":"https://evil.example","crossOrigin":false}`,
			"304402203e1d4b4885006db90a4681e6f8b436e0ea5c2845bc62868e66575680cea6efb202207bc99cbdfb0eb7faba3454a99cd2a246c2550131fdebd14cd26eadf7551b0023",
		)
	})
	assertPanics(t, "rpIdHash mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"9c180de0cd699ee78897c47cfdb3e7ee1d75906e31b7746a4747dea5369098370500000001",
			`{"type":"webauthn.get","challenge":"yuNdmegbW5U77f3vAJM-Q-nOOA0xDvXMDvesKIbQjqc","origin":"https://signet.gno.land","crossOrigin":false}`,
			"304402204ad96d5aad53d1974919fee859c7f7170ad2644af14391273f6b68a84d1896a702202e633d95bd875034f4c9d2c5eac549cd5ea062a2a284d71a1f956b636e1df732",
		)
	})
	assertPanics(t, "challenge mismatch", func() {
		ExecuteTransfer(cross(cur), "secuser", bobAddr.String(), 100000, "x",
			"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
			`{"type":"webauthn.get","challenge":"5v6G2aNTyYiatsP-qk6laVTJcglMsSmz8xj6Owc8Oyk","origin":"https://signet.gno.land","crossOrigin":false}`,
			"30450220424b793ebb7b12433101205cd75771243123a5239cd07f1dca5a16415b29e657022100fb17ac5857c69cc012e60510be35e823768d2f442a0b374f865079bf8d7167df",
		)
	})
}

func TestAdversarialSessionCapsAllowanceAndAutoRevokeOnRecovery(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "suser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "suser", "bot1", testSessPub, 300000, 500000, 999999,
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"Ov-zP0hKTyj_jcG0xO-4O6NjH_FJNEm0gxTBm8BmjUY","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022044871577d42c572e9eaa14ae25d8f77d1e8ad006379ab6a00f1ba9e39cee1ef3022100d26542f1c61b264a86ea89fc97abc7353ba8f0aaa376293b3b08ec35310da08e",
	)

	assertPanics(t, "per-tx limit", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 400000, "over", "485d530b01c3b781dd103a012ca08c269e4b88a6159832c7d19ae150b3e6cad64539f906464534ecbd0f5b2bf3458956e32da419232013b7dbf1b7bb2389f00b")
	})

	ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 300000, "ok1", "eb3da5d42a33872f974ba7f2c3e282cdf169c398220c61239be9ecd256fa356b4f2c902dcbce3f8c455e3f8e5d554bcc71a9aece8e959a327093e7e549581706")

	assertPanics(t, "remaining session allowance", func() {
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 250000, "overallow", "1f7ce76c4324e1b2694c9319c11144a276def41576a9c253921dcdb4534087419a1a9ee5fa8f19b4392853d91af5980aa1d24b416b21d1201520c12672f3ea04")
	})

	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000002",
		`{"type":"webauthn.get","challenge":"Ze6uOTQQx3uCzS1XMyRnn7NEFj1qcx_LUKrEFf6EO5U","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022100d1f2b917c0722a750f0fd617f20d0f0f5c59d19fc1567dff4db50f0b7984424202207b0d92661e28b196129badbd00168bef9428e26c69e483a35362c38ecf681e14",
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
		ExecuteSessionTransfer(cross(cur), "suser", "bot1", bobAddr.String(), 100000, "ok2", "0270de6eeebac0604fe10de8bebf259e687fa1032106627cf2a223e2e543333bcd3c82fc32856e0dbb0bebd50671350ccf693406678e246a6942c7d63f444f0d")
	})
}

func TestAdversarialSessionKeyExpiryEnforced(cur realm, t *testing.T) {
	resetVault()
	fundAndCreateAccount(cur, "expuser", -7, testECPub, 5000000)
	AddSessionKey(cross(cur), "expuser", "shortbot", testSessPub, 100000, 500000, 500,
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"ktzwUcQ55O1k1-3CZYYmjoxVxrfYlQdz2IhDaV_vWzo","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022100d9678a1e0e6fadc5a227a951a73d114b2b2947802bbbd158ad67c28cc7c39a0f0220326c287eb0d26c5ce67ea51e9f00e96ec8c1baeb4562b05b31a07a30b631b049",
	)
	// Advance block height strictly past ExpiryHeight (500)
	testing.SkipHeights(600)
	assertPanics(t, "session key expired", func() {
		ExecuteSessionTransfer(cross(cur), "expuser", "shortbot", bobAddr.String(), 50000, "late", "fa588169589abe6f423a82f08ac44181a52ef71b631a155fd6405a833e53458dd77f717c7dafa8e38bcdfaeae94f4aca190fc7a1a45aa5fed7a77e1585e2a101")
	})
}

func TestAdversarialGuardianSecurityAndMarkdownSanitization(cur realm, t *testing.T) {
	resetVault()
	// Markdown injection in rpID / origin must be rejected on CreateAccount
	testing.SetOriginSend(chain.Coins{})
	testing.SetRealm(testing.NewUserRealm(relayerAddr))
	assertPanics(t, "forbidden characters", func() {
		CreateAccount(cross(cur), "badmd", "evil.com`[phish](http://x)", "https://signet.gno.land", -7, testECPub, true)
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
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000001",
		`{"type":"webauthn.get","challenge":"Ov-zP0hKTyj_jcG0xO-4O6NjH_FJNEm0gxTBm8BmjUY","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022044871577d42c572e9eaa14ae25d8f77d1e8ad006379ab6a00f1ba9e39cee1ef3022100d26542f1c61b264a86ea89fc97abc7353ba8f0aaa376293b3b08ec35310da08e",
	)
	ConfigureGuardians(cross(cur), "suser", relayerAddr.String()+","+bobAddr.String(),
		"a1cf22a49174256e817e4674a3f524bef3dfbb8342a1ea588d40ba370673df790500000002",
		`{"type":"webauthn.get","challenge":"Ze6uOTQQx3uCzS1XMyRnn7NEFj1qcx_LUKrEFf6EO5U","origin":"https://signet.gno.land","crossOrigin":false}`,
		"3045022100d1f2b917c0722a750f0fd617f20d0f0f5c59d19fc1567dff4db50f0b7984424202207b0d92661e28b196129badbd00168bef9428e26c69e483a35362c38ecf681e14",
	)

	// Non-guardian rejected
	testing.SetRealm(testing.NewUserRealm(charlieAddr))
	assertPanics(t, "not a guardian", func() {
		ApproveRecovery(cross(cur), "suser", -8, testEdPub)
	})

	// Same guardian voting twice does NOT reach quorum, and switching votes replaces prior vote (no map bloat)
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

	// Guardian 2 joins -> queues PendingRecovery -> Guardian 1 retracts vote -> PendingRecovery MUST be invalidated!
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
