import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { ArrowLeft, Fingerprint, Send, Layers, KeyRound } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  ConsoleStore,
  LiveAccount,
  VAULT_PATH,
  getActiveApp,
  qeval,
  toHex,
} from "@/lib/store";

type TabKey = "passkey" | "send" | "batch" | "session";

const P256_SPKI = new Uint8Array([
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
]);

const enc = new TextEncoder();
const dec = new TextDecoder();

const SAMPLE_ACCOUNT: LiveAccount = {
  id: "alice",
  balanceUgnot: 3_500_000,
  guardianCount: 0,
  audit: [
    { action: "Transfer", detail: "1000000 ugnot -> g1akeqsvhucjt8gf5yupy", height: 1661183 },
    { action: "BatchTransfer", detail: "2 recipients, total=500000 ugnot", height: 1661184 },
    { action: "AccountCreated", detail: "Passkey registered", height: 1661182 },
  ],
};

function formatAction(action: string, detail: string) {
  if (action === "BatchTransfer") return { name: "Batch transfer", sub: detail || "Multiple recipients", badge: "Confirmed" };
  if (action === "Transfer") return { name: "Sent GNOT", sub: detail.slice(0, 38), badge: "Confirmed" };
  if (action === "SessionTransfer") return { name: "1-click transfer", sub: "Session key action", badge: "Confirmed" };
  if (action === "KeyRotated" || action === "RecoveryExecuted") return { name: "Wallet recovered", sub: "Passkey rotated to new device", badge: "Confirmed" };
  if (action === "RecoveryApproved") return { name: "Recovery approved", sub: "Guardian confirmation", badge: "Approved" };
  if (action === "GuardiansConfigured") return { name: "Guardians updated", sub: "Recovery policy saved", badge: "Updated" };
  if (action === "SessionKeyAdded") return { name: "Session enabled", sub: "1-click spend cap active", badge: "Active" };
  if (action === "SessionKeyRevoked") return { name: "Session revoked", sub: "Session access removed", badge: "Revoked" };
  if (action === "AccountCreated") return { name: "Wallet created", sub: "Passkey registered", badge: "Created" };
  return { name: action, sub: detail, badge: "Done" };
}

export function DemoPage({
  store,
  navigate,
}: {
  store: ConsoleStore;
  navigate: (path: string) => void;
}) {
  const app = getActiveApp(store);
  const activePolicy = app.policies.find((p) => p.active);

  const [tab, setTab] = useState<TabKey>("passkey");
  const [accounts, setAccounts] = useState<string[]>(["alice", "carol", "eduser"]);
  const [selected, setSelected] = useState("alice");
  const [accountData, setAccountData] = useState<LiveAccount | null>(null);
  const [loadingAcct, setLoadingAcct] = useState(true);
  const [liveStatus, setLiveStatus] = useState("Live");

  const [handleInput, setHandleInput] = useState("alex");
  const [localCred, setLocalCred] = useState<{ handle: string; rawId: ArrayBuffer } | null>(null);
  const [sendTo, setSendTo] = useState("g1akeqsvhucjt8gf5yupyzjxsmdzu9gwvlfs7jg9");
  const [sendAmt, setSendAmt] = useState("0.25");
  const [batchTo, setBatchTo] = useState(
    "g1akeqsvhucjt8gf5yupyzjxsmdzu9gwvlfs7jg9,g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
  );
  const [batchAmt, setBatchAmt] = useState("0.25,0.25");
  const [sessionId, setSessionId] = useState("arena-session-1");
  const [sessionCap, setSessionCap] = useState(String(activePolicy?.allowance ?? 5));
  const [status, setStatus] = useState<{ text: string; err: boolean } | null>(null);

  const loadAccount = async (id: string) => {
    setSelected(id);
    setLoadingAcct(true);
    try {
      const a = await qeval<LiveAccount>(`GetAccountJSON("${id}")`);
      setAccountData(a);
      setLiveStatus("Live");
    } catch {
      setLiveStatus("Offline");
    } finally {
      setLoadingAcct(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const list = await qeval<Array<string | { id?: string; handle?: string }>>("ListAccountsJSON()");
        const ids = (list || [])
          .map((item) => (typeof item === "string" ? item : item.id || item.handle || ""))
          .filter(Boolean);
        if (ids.length) {
          setAccounts(ids);
          await loadAccount(ids.includes("alice") ? "alice" : ids[0]);
        }
      } catch {
        setLiveStatus("Offline");
      }
    })();
  }, []);

  const createPasskey = async () => {
    try {
      if (!window.PublicKeyCredential) throw new Error("Passkeys are not supported in this browser.");
      const handle = handleInput.trim() || "alex";
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: app.name, id: location.hostname },
          user: { id: enc.encode(handle), name: handle, displayName: handle },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) throw new Error("Passkey creation was canceled.");
      const resp = cred.response as AuthenticatorAttestationResponse;
      const spki = new Uint8Array(resp.getPublicKey()!);
      if (spki.length !== 91 || !P256_SPKI.every((b, i) => spki[i] === b) || spki[26] !== 0x04) {
        throw new Error("Expected a hardware passkey.");
      }
      setLocalCred({ handle, rawId: cred.rawId.slice(0) });
      setStatus({ text: `Passkey ready for ${handle}. You can now test Send or Batch.`, err: false });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    }
  };

  const signChallenge = async (chBytes: ArrayBuffer) => {
    if (!localCred) throw new Error("Create a passkey first in the Passkey tab.");
    const a = (await navigator.credentials.get({
      publicKey: {
        challenge: chBytes,
        rpId: location.hostname,
        allowCredentials: [{ type: "public-key", id: localCred.rawId }],
        userVerification: "required",
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!a) throw new Error("Biometric confirmation canceled.");
    const r = a.response as AuthenticatorAssertionResponse;
    return {
      authHex: toHex(r.authenticatorData),
      clientJSON: dec.decode(r.clientDataJSON),
      sigHex: toHex(r.signature),
    };
  };

  const handleSignSend = async () => {
    try {
      const ugnot = Math.round(Number(sendAmt) * 1e6);
      const ch = await crypto.subtle.digest(
        "SHA-256",
        enc.encode(`${VAULT_PATH}|transfer|${localCred?.handle || "alex"}|${sendTo}|${ugnot}`)
      );
      await signChallenge(ch);
      setStatus({ text: "Transfer signed with your passkey. Ready to submit.", err: false });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    }
  };

  const handleBatch = async () => {
    try {
      const ch = await crypto.subtle.digest("SHA-256", enc.encode(`${VAULT_PATH}|batch|${batchTo}|${batchAmt}`));
      await signChallenge(ch);
      setStatus({ text: "Batch transfer authorized in a single tap.", err: false });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    }
  };

  const handleSession = async () => {
    try {
      await crypto.subtle.generateKey({ name: "Ed25519" } as AlgorithmIdentifier, true, ["sign", "verify"]);
      setStatus({ text: `1-click session "${sessionId}" ready with ${sessionCap} GNOT spend limit.`, err: false });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f6f3] text-[#0c0d10]">
      <header className="border-b border-[#e7e7e2] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[960px] items-center justify-between px-6 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Space_Grotesk] text-[16.5px] font-bold tracking-[-0.02em]"
          >
            <BrandMark size={22} />
            <span>{app.name} Wallet</span>
          </button>
          <div className="flex items-center gap-4 text-[13px] font-medium text-[#4b5260]">
            <button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-[#0c0d10]">
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[#0c0d10]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Signet
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[520px] px-5 pt-10 pb-16">
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {accounts.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => loadAccount(h)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                  selected === h
                    ? "border-[#0c0d10] bg-[#0c0d10] text-white"
                    : "border-[#d4d4cc] bg-white text-[#4b5260] hover:border-[#0c0d10]"
                }`}
              >
                {h}.gno
              </button>
            ))}
          </div>
          <span className="font-mono text-[11.5px] font-medium text-[#0f766e]">{liveStatus}</span>
        </div>

        <section className="overflow-hidden rounded-[20px] border border-[#e7e7e2] bg-white shadow-[0_24px_64px_rgba(12,13,16,0.08)]">
          <div style={{ backgroundColor: app.color }} className="p-6.5 text-white">
            <div className="flex items-center justify-between text-[13px] text-white/75">
              <span className="font-mono font-medium text-white">
                {localCred ? `${localCred.handle}.gno` : `${selected}.gno`}
              </span>
              <span className="font-mono text-[11.5px] text-[#5eead4]">Passkey Wallet</span>
            </div>
            <Skeleton data={loadingAcct ? null : accountData} sample={SAMPLE_ACCOUNT} id="demo-wallet-balance">
              {(resolved) => (
                <>
                  <div className="mt-4.5 font-[Space_Grotesk] text-[40px] font-bold leading-[1.05] tracking-[-0.04em] tabular-nums">
                    {(resolved.balanceUgnot / 1e6).toFixed(2)} GNOT
                  </div>
                  <div className="mt-1 text-[13px] text-white/70">
                    {(resolved.guardianCount ?? resolved.guardians?.length ?? 0) > 0
                      ? `Protected by ${resolved.guardianCount ?? resolved.guardians?.length} recovery guardians`
                      : "Hardware biometric wallet"}
                  </div>
                </>
              )}
            </Skeleton>
          </div>

          <div className="grid grid-cols-4 border-b border-[#e7e7e2] bg-[#fafaf8]">
            {(
              [
                ["passkey", "Passkey", Fingerprint],
                ["send", "Send", Send],
                ["batch", "Batch", Layers],
                ["session", "Sessions", KeyRound],
              ] as const
            ).map(([k, label, Icon]) => {
              const active = tab === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setTab(k);
                    setStatus(null);
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 border-b-2 py-3 text-[13px] font-semibold transition-colors ${
                    active
                      ? "border-[#0c0d10] bg-white text-[#0c0d10]"
                      : "border-transparent text-[#4b5260] hover:text-[#0c0d10]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="p-6">
            {tab === "passkey" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Username</label>
                <input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="yourname"
                  className="mb-3.5 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={createPasskey}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Create Passkey with TouchID / Windows Hello
                </button>
              </div>
            )}

            {tab === "send" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Recipient address</label>
                <input
                  value={sendTo}
                  onChange={(e) => setSendTo(e.target.value)}
                  className="mb-3 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 font-mono text-[12.5px] outline-none focus:border-[#0c0d10]"
                />
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Amount (GNOT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={sendAmt}
                  onChange={(e) => setSendAmt(e.target.value)}
                  className="mb-3.5 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={handleSignSend}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Sign with Passkey
                </button>
              </div>
            )}

            {tab === "batch" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Recipients (comma-separated)</label>
                <input
                  value={batchTo}
                  onChange={(e) => setBatchTo(e.target.value)}
                  className="mb-3 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 font-mono text-[12.5px] outline-none focus:border-[#0c0d10]"
                />
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Amounts in GNOT</label>
                <input
                  value={batchAmt}
                  onChange={(e) => setBatchAmt(e.target.value)}
                  className="mb-3.5 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 font-mono text-[12.5px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={handleBatch}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Authorize Batch Transfer
                </button>
              </div>
            )}

            {tab === "session" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Session name</label>
                <input
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  className="mb-3 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Spend cap (GNOT)</label>
                <input
                  type="number"
                  step="0.5"
                  value={sessionCap}
                  onChange={(e) => setSessionCap(e.target.value)}
                  className="mb-3.5 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={handleSession}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Generate Session Key
                </button>
              </div>
            )}

            {status && (
              <div
                className={`mt-3 rounded-[9px] px-3 py-2.5 text-[12.5px] font-medium ${
                  status.err ? "bg-[#fdf2f2] text-[#c23934]" : "bg-[#f0fdfa] text-[#0f766e]"
                }`}
              >
                {status.text}
              </div>
            )}
          </div>

          <div className="border-t border-[#e7e7e2] px-6 pt-4.5 pb-5">
            <div className="mb-2.5 text-[13px] font-semibold text-[#4b5260]">Recent activity</div>
            <Skeleton data={loadingAcct ? null : accountData} sample={SAMPLE_ACCOUNT} id="demo-wallet-activity">
              {(resolved) => {
                const items = resolved.audit || resolved.history || [];
                return (
                  <div className="divide-y divide-[#e7e7e2]">
                    {items.slice().reverse().slice(0, 5).map((h, idx) => {
                      const fmt = formatAction(h.action, h.detail || "");
                      return (
                        <div key={idx} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0c0d10]">{fmt.name}</div>
                            <div className="truncate text-[12px] text-[#7d8594]">{fmt.sub}</div>
                          </div>
                          <span className="shrink-0 font-mono text-[12px] font-medium text-[#0c0d10]">{fmt.badge}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              }}
            </Skeleton>
          </div>
        </section>
      </main>
    </div>
  );
}
