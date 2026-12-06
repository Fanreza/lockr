import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { ArrowLeft, Fingerprint, PenLine } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  ConsoleStore,
  LiveAccount,
  getActiveApp,
  qeval,
  toHex,
} from "@/lib/store";

type TabKey = "create" | "sign";

const P256_SPKI = new Uint8Array([
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
]);

const enc = new TextEncoder();

const SAMPLE_ACCOUNT: LiveAccount = {
  id: "alice",
  balanceUgnot: 3_500_000,
  guardianCount: 0,
  audit: [],
};

export function DemoPage({
  store,
  navigate,
}: {
  store: ConsoleStore;
  navigate: (path: string) => void;
}) {
  const app = getActiveApp(store);

  const [tab, setTab] = useState<TabKey>("create");
  const [accounts, setAccounts] = useState<string[]>(["alice", "carol", "eduser"]);
  const [selected, setSelected] = useState("alice");
  const [accountData, setAccountData] = useState<LiveAccount | null>(null);
  const [loadingAcct, setLoadingAcct] = useState(true);

  const [handleInput, setHandleInput] = useState("alex");
  const [localCred, setLocalCred] = useState<{ handle: string; rawId: ArrayBuffer; pubKey: string } | null>(null);
  const [messageInput, setMessageInput] = useState("Sign in to Acme App");
  const [status, setStatus] = useState<{ text: string; err: boolean } | null>(null);

  const loadAccount = async (id: string) => {
    setSelected(id);
    setLoadingAcct(true);
    try {
      const a = await qeval<LiveAccount>(`GetAccountJSON("${id}")`);
      setAccountData(a);
    } catch {
      // ignore offline RPC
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
        setLoadingAcct(false);
      }
    })();
  }, []);

  const createWallet = async () => {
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
      const pubKey = toHex(spki.slice(26));
      setLocalCred({ handle, rawId: cred.rawId.slice(0), pubKey });
      setStatus({ text: `Wallet created for ${handle}. Switch to Sign to test signing.`, err: false });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    }
  };

  const signMessage = async () => {
    try {
      if (!localCred) throw new Error("Create a wallet first in the Create Wallet tab.");
      const ch = await crypto.subtle.digest("SHA-256", enc.encode(messageInput || "Signet"));
      const a = (await navigator.credentials.get({
        publicKey: {
          challenge: ch,
          rpId: location.hostname,
          allowCredentials: [{ type: "public-key", id: localCred.rawId }],
          userVerification: "required",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!a) throw new Error("Signing canceled.");
      const r = a.response as AuthenticatorAssertionResponse;
      const sigHex = toHex(r.signature);
      setStatus({ text: `Signed with Passkey (${sigHex.slice(0, 20)}...)`, err: false });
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
            <span>{app.name}</span>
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

      <main className="mx-auto max-w-[480px] px-5 pt-12 pb-16">
        <div className="mb-3.5 flex flex-wrap gap-1.5">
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
                <div className="mt-4.5 font-[Space_Grotesk] text-[40px] font-bold leading-[1.05] tracking-[-0.04em] tabular-nums">
                  {(resolved.balanceUgnot / 1e6).toFixed(2)} GNOT
                </div>
              )}
            </Skeleton>
          </div>

          <div className="grid grid-cols-2 border-b border-[#e7e7e2] bg-[#fafaf8]">
            <button
              type="button"
              onClick={() => {
                setTab("create");
                setStatus(null);
              }}
              className={`flex cursor-pointer items-center justify-center gap-2 border-b-2 py-3.5 text-[13.5px] font-semibold transition-colors ${
                tab === "create"
                  ? "border-[#0c0d10] bg-white text-[#0c0d10]"
                  : "border-transparent text-[#4b5260] hover:text-[#0c0d10]"
              }`}
            >
              <Fingerprint className="h-4 w-4" />
              Create Wallet
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("sign");
                setStatus(null);
              }}
              className={`flex cursor-pointer items-center justify-center gap-2 border-b-2 py-3.5 text-[13.5px] font-semibold transition-colors ${
                tab === "sign"
                  ? "border-[#0c0d10] bg-white text-[#0c0d10]"
                  : "border-transparent text-[#4b5260] hover:text-[#0c0d10]"
              }`}
            >
              <PenLine className="h-4 w-4" />
              Sign
            </button>
          </div>

          <div className="p-6">
            {tab === "create" ? (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Username</label>
                <input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="yourname"
                  className="mb-4 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={createWallet}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Create Wallet with Passkey
                </button>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#4b5260]">Message or payload</label>
                <input
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Any message or transaction payload"
                  className="mb-4 w-full rounded-[10px] border border-[#d4d4cc] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0c0d10]"
                />
                <button
                  type="button"
                  onClick={signMessage}
                  style={{ backgroundColor: app.color }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Sign with Passkey
                </button>
              </div>
            )}

            {status && (
              <div
                className={`mt-3.5 rounded-[9px] px-3 py-2.5 text-[12.5px] font-medium ${
                  status.err ? "bg-[#fdf2f2] text-[#c23934]" : "bg-[#f0fdfa] text-[#0f766e]"
                }`}
              >
                {status.text}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
