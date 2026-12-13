package p256

import (
	"crypto/sha256"
	"testing"
)

func TestSingleVerifyWithCombGasBenchmark(t *testing.T) {
	qx := mustHex(t, "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6")
	qy := mustHex(t, "7903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299")
	r := mustHex(t, "F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D38367")
	s := mustHex(t, "019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083")
	d := sha256.Sum256([]byte("test"))

	tbl, ok := BuildCombTable(qx, qy)
	if !ok {
		t.Fatalf("BuildCombTable failed")
	}
	if !VerifyWithComb(tbl, d[:], r, s) {
		t.Fatalf("VerifyWithComb failed")
	}
}
