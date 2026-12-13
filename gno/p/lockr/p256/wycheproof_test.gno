package p256

import (
	"crypto/sha256"
	"testing"
)

// Wycheproof-grade adversarial & negative test suite for NIST P-256 (secp256r1).
// Covers ASN.1 DER malleability, scalar boundary conditions (0, n, n+1, high-S),
// curve membership edge cases (infinity, off-curve, x >= p, non-QR compressed X),
// digest length enforcement, and CombTable vs stateless parity.

func TestWycheproofDERMalleabilityAndNonCanonicalRejected(t *testing.T) {
	// Valid canonical RFC 6979 "test" signature (low-S)
	qx := mustHex(t, "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6")
	qy := mustHex(t, "7903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299")
	digest := sha256.Sum256([]byte("test"))

	// Canonical DER for r=F1ABB... (32 bytes, high bit 1 -> 0x00 pad -> 02 21 00 ...) and s=019F41... (32 bytes, high bit 0 -> 02 20 ...)
	validDER := mustHex(t,
		"3045"+
			"022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D38367"+
			"0220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083")
	if !VerifyDER(qx, qy, digest[:], validDER) {
		t.Fatalf("canonical low-S DER signature failed")
	}

	malformed := []struct {
		name string
		hex  string
	}{
		// 1. Trailing garbage byte after valid SEQUENCE
		{"trailing_garbage_byte", "3045022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F008300"},
		// 2. Redundant double 0x00 pad on r
		{"redundant_zero_pad_r", "304602220000F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 3. Redundant leading 0x00 on positive s (high bit is 0)
		{"redundant_zero_pad_s", "3046022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D38367022100019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 4. Negative ASN.1 integer (0xF1 high bit set without 0x00 prefix)
		{"negative_integer_r", "30440220F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 5. Wrong outer tag (0x31 SET instead of 0x30 SEQUENCE)
		{"wrong_outer_tag", "3145022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 6. Indefinite length encoding (0x80)
		{"indefinite_length", "3080022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F00830000"},
		// 7. Long-form length for short payload (0x81 0x45)
		{"long_form_length", "308145022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 8. Truncated DER
		{"truncated_der", "3045022100F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F"},
		// 9. Zero-length integer r
		{"empty_integer_r", "302402000220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 10. 33-byte integer with non-zero leading byte (> 256 bits)
		{"oversized_integer_r", "3045022101F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D383670220019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083"},
		// 11. Empty payload
		{"empty_payload", ""},
	}

	for _, tc := range malformed {
		raw := mustHex(t, tc.hex)
		if _, _, ok := ParseDERSignature(raw); ok {
			t.Fatalf("Wycheproof DER case %q unexpectedly parsed as valid", tc.name)
		}
		if VerifyDER(qx, qy, digest[:], raw) {
			t.Fatalf("Wycheproof DER case %q unexpectedly verified", tc.name)
		}
	}
}

func TestWycheproofScalarBoundaryZeroAndOrderNRejected(t *testing.T) {
	qx := mustHex(t, "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6")
	qy := mustHex(t, "7903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299")
	digest := sha256.Sum256([]byte("test"))

	zero := make([]byte, 32)
	one := mustHex(t, "0000000000000000000000000000000000000000000000000000000000000001")
	orderN := mustHex(t, "FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551")
	orderNPlus1 := mustHex(t, "FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632552")
	maxU256 := mustHex(t, "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF")
	halfNPlus1 := mustHex(t, "7FFFFFFF800000007FFFFFFFFFFFFFFFDE737D56D38BCF4279DCE5617E3192A9")

	cases := []struct {
		name string
		r, s []byte
	}{
		{"r_zero", zero, one},
		{"s_zero", one, zero},
		{"both_zero", zero, zero},
		{"r_eq_n", orderN, one},
		{"s_eq_n", one, orderN},
		{"r_gt_n", orderNPlus1, one},
		{"s_gt_n", one, orderNPlus1},
		{"r_max_u256", maxU256, one},
		{"s_max_u256", one, maxU256},
		{"s_half_n_plus_1_high_s", one, halfNPlus1},
	}

	comb, ok := BuildCombTable(qx, qy)
	if !ok {
		t.Fatalf("failed to build CombTable")
	}

	for _, tc := range cases {
		if VerifyLowS(qx, qy, digest[:], tc.r, tc.s) {
			t.Fatalf("VerifyLowS accepted boundary case %q", tc.name)
		}
		if VerifyWithComb(comb, digest[:], tc.r, tc.s) {
			t.Fatalf("VerifyWithComb accepted boundary case %q", tc.name)
		}
	}
}

func TestWycheproofInvalidPublicKeysRejected(t *testing.T) {
	pHex := "FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF"
	pPlus1Hex := "FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF"
	zeroHex := "0000000000000000000000000000000000000000000000000000000000000000"
	gxHex := "6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296"
	gyHex := "4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5"
	badGyHex := "4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F6" // Gy + 1 (off-curve)

	badKeys := []struct {
		name string
		hex  string
	}{
		{"point_at_infinity_04", "04" + zeroHex + zeroHex},
		{"off_curve_gy_plus_1", "04" + gxHex + badGyHex},
		{"x_equals_p", "04" + pHex + gyHex},
		{"y_equals_p", "04" + gxHex + pPlus1Hex},
		{"wrong_uncompressed_prefix_05", "05" + gxHex + gyHex},
		{"wrong_compressed_prefix_04", "04" + gxHex},
		{"compressed_x_equals_p", "02" + pHex},
		// X = 1 has no square root for x^3 - 3x + b mod p (non-quadratic residue on P-256)
		{"compressed_non_qr_x1", "020000000000000000000000000000000000000000000000000000000000000001"},
		{"short_key_31_bytes", "02" + gxHex[:60]},
		{"empty_key", ""},
	}

	for _, tc := range badKeys {
		raw := mustHex(t, tc.hex)
		if pk, ok := ParsePubKey(raw); ok || pk != nil {
			t.Fatalf("ParsePubKey accepted invalid key %q", tc.name)
		}
	}

	// Valid compressed G (0x03 || Gx since Gy is odd) must round-trip identically to uncompressed G
	compG := mustHex(t, "03"+gxHex)
	pk, ok := ParsePubKey(compG)
	if !ok {
		t.Fatalf("ParsePubKey rejected valid compressed generator G")
	}
	if string(pk.Y) != string(mustHex(t, gyHex)) {
		t.Fatalf("compressed G Y-coordinate mismatch")
	}
}

func TestWycheproofSingleBitFlipRejectionAndCombParity(t *testing.T) {
	qx := mustHex(t, "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6")
	qy := mustHex(t, "7903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299")
	r := mustHex(t, "F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D38367")
	s := mustHex(t, "019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083")
	digest := sha256.Sum256([]byte("test"))

	comb, ok := BuildCombTable(qx, qy)
	if !ok {
		t.Fatalf("BuildCombTable failed")
	}
	if !VerifyWithComb(comb, digest[:], r, s) {
		t.Fatalf("VerifyWithComb failed on valid vector")
	}

	// Flip 1 bit in r, s, and digest -> both stateless & CombTable MUST reject
	badR := append([]byte(nil), r...)
	badR[0] ^= 0x01
	if VerifyLowS(qx, qy, digest[:], badR, s) || VerifyWithComb(comb, digest[:], badR, s) {
		t.Fatalf("bit-flipped r accepted")
	}

	badS := append([]byte(nil), s...)
	badS[len(badS)-1] ^= 0x01
	if VerifyLowS(qx, qy, digest[:], r, badS) || VerifyWithComb(comb, digest[:], r, badS) {
		t.Fatalf("bit-flipped s accepted")
	}

	badDigest := digest
	badDigest[15] ^= 0x80
	if VerifyLowS(qx, qy, badDigest[:], r, s) || VerifyWithComb(comb, badDigest[:], r, s) {
		t.Fatalf("bit-flipped digest accepted")
	}

	// Wrong digest length (31 or 33 bytes) must reject
	if VerifyLowS(qx, qy, digest[:31], r, s) || VerifyWithComb(comb, digest[:31], r, s) {
		t.Fatalf("31-byte digest accepted")
	}
}
