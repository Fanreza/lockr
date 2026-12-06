import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { motion } from "framer-motion";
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
  const accent = app.color === "#0c0d10" ? "#6366f1" : app.color;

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
    <div
      className="min-h-screen bg-[#090a0f] text-[#fafafb]"
      style={{
        backgroundImage:
          "radial-gradient(640px 300px at 50% 0%, rgba(99, 102, 241, 0.16), transparent 70%)",
      }}
    >
      <header className="border-b border-white/[0.08] bg-[#090a0f]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[960px] items-center justify-between px-6 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[16.5px] font-bold tracking-[-0.02em] text-white"
          >
            <BrandMark size={22} />
            <span>{app.name}</span>
          </button>
          <div className="flex items-center gap-5 text-[13px] font-medium text-[#94a3b8]">
            <button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-white">
              Dashboard
            </button>
            <button type="button" onClick={() => navigate("/")} className="cursor-pointer hover:text-white">
              ← Back to Signet
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] px-5 pt-14 pb-16">
        <div className="mb-4 flex flex-wrap gap-1.5">
          {accounts.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => loadAccount(h)}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                selected === h
                  ? "border-[#6366f1] bg-[#6366f1] text-white"
                  : "border-white/[0.12] bg-[#11131a] text-[#94a3b8] hover:border-white/30 hover:text-white"
              }`}
            >
              {h}.gno
            </button>
          ))}
        </div>

        <section className="overflow-hidden rounded-[20px] border border-white/[0.1] bg-[#11131a] shadow-[0_28px_70px_rgba(0,0,0,0.5)]">
          <div style={{ backgroundColor: accent }} className="p-6.5 text-white">
            <div className="flex items-center justify-between text-[13px] text-white/80">
              <span className="font-mono font-medium text-white">
                {localCred ? `${localCred.handle}.gno` : `${selected}.gno`}
              </span>
              <span className="font-mono text-[11.5px] text-white/90">Passkey Wallet</span>
            </div>
            <Skeleton data={loadingAcct ? null : accountData} sample={SAMPLE_ACCOUNT} id="demo-wallet-balance">
              {(resolved) => (
                <div className="mt-4.5 font-[Plus_Jakarta_Sans] text-[40px] font-extrabold leading-[1.05] tracking-[-0.04em] tabular-nums">
                  {(resolved.balanceUgnot / 1e6).toFixed(2)} GNOT
                </div>
              )}
            </Skeleton>
          </div>

          <div className="grid grid-cols-2 border-b border-white/[0.08] bg-[#0e1017]">
            {(
              [
                ["create", "Create Wallet"],
                ["sign", "Sign"],
              ] as const
            ).map(([k, label]) => {
              const active = tab === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setTab(k);
                    setStatus(null);
                  }}
                  className={`relative cursor-pointer py-3.5 text-[13.5px] font-semibold transition-colors ${
                    active ? "text-white" : "text-[#94a3b8] hover:text-white"
                  }`}
                >
                  {label}
                  {active && (
                    <motion.span
                      layoutId="demo-tab-line"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#6366f1]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-6">
            {tab === "create" ? (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Username</label>
                <input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="yourname"
                  className="mb-4 w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[14px] text-white outline-none focus:border-[#6366f1]"
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={createWallet}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Create Wallet with Passkey
                </motion.button>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Message or payload</label>
                <input
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Any message or transaction payload"
                  className="mb-4 w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[14px] text-white outline-none focus:border-[#6366f1]"
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={signMessage}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90"
                >
                  Sign with Passkey
                </motion.button>
              </div>
            )}

            {status && (
              <div
                className={`mt-3.5 rounded-[9px] px-3 py-2.5 text-[12.5px] font-medium ${
                  status.err
                    ? "bg-red-500/15 text-red-300"
                    : "bg-emerald-500/15 text-emerald-300"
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
