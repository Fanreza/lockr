package lkr_token

import (
	"testing"
)

func TestLKRTokenFaucetAndTransfer(cur realm, t *testing.T) {
	alice := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	bob := address("g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c")
	testing.SetRealm(testing.NewUserRealm(alice))

	Faucet(cross(cur), alice, 100_000_000)
	if BalanceOf(alice) != 100_000_000 {
		t.Fatalf("expected 100M, got %d", BalanceOf(alice))
	}
	if err := Transfer(cross(cur), bob, 25_000_000); err != nil {
		t.Fatalf("Transfer failed: %v", err)
	}
	if BalanceOf(alice) != 75_000_000 || BalanceOf(bob) != 25_000_000 {
		t.Fatalf("balances mismatch: alice=%d bob=%d", BalanceOf(alice), BalanceOf(bob))
	}
	if err := Approve(cross(cur), bob, 10_000_000); err != nil {
		t.Fatalf("Approve failed: %v", err)
	}
	testing.SetRealm(testing.NewUserRealm(bob))
	if err := TransferFrom(cross(cur), alice, bob, 10_000_000); err != nil {
		t.Fatalf("TransferFrom failed: %v", err)
	}
	if BalanceOf(bob) != 35_000_000 || Allowance(alice, bob) != 0 {
		t.Fatalf("post-TransferFrom mismatch: bob=%d allow=%d", BalanceOf(bob), Allowance(alice, bob))
	}
}
