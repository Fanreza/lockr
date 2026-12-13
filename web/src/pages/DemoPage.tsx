import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { motion } from "framer-motion";
import * as ed from "@noble/ed25519";
import { BrandMark } from "@/components/BrandMark";
import {
  CHAIN_ID,
  ConsoleStore,
  GNOWEB_VAULT_URL,
  LiveAccount,
  LiveStats,
  RPC,
  VAULT_PATH,
  fetchChainHeight,
  getActiveApp,
  qeval,
  qevalInt64,
  qevalString,
  toHex,
} from "@/lib/store";

type TabKey = "create" | "sign" | "batch" | "sessions" | "guardians";
type AssetKey = "gnot" | "lkr";

interface BatchRow {
  to: string;
  amount: string;
}

const P256_SPKI = new Uint8Array([
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
]);

const enc = new TextEncoder();
const dec = new TextDecoder();
const DEFAULT_RECIPIENT = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
const SECOND_RECIPIENT = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

const SAMPLE_ACCOUNT: LiveAccount = {
  id: "alice",
  balanceUgnot: 3_500_000,
  guardianCount: 0,
  audit: [],
};

function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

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
  const [asset, setAsset] = useState<AssetKey>("gnot");
  const [accounts, setAccounts] = useState<string[]>(["alice", "carol"]);
  const [selected, setSelected] = useState("alice");
  const [accountData, setAccountData] = useState<LiveAccount | null>(null);
  const [lkrBalance, setLkrBalance] = useState<number>(0);
  const [liveStats, setLiveStats] = useState<LiveStats | null>(null);
  const [loadingAcct, setLoadingAcct] = useState(true);

  const [relayerActive, setRelayerActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [handleInput, setHandleInput] = useState(`passkey-${Math.random().toString(36).slice(2, 6)}`);
  const [localCred, setLocalCred] = useState<{ handle: string; rawId: ArrayBuffer; pubKey: string; onChain: boolean } | null>(null);

  // Send GNOT / LKR
  const [recipientInput, setRecipientInput] = useState(DEFAULT_RECIPIENT);
  const [amountInput, setAmountInput] = useState("0.1");
  const [memoInput, setMemoInput] = useState("lockr-gasless");

  // Batch Transfer
  const [batchRows, setBatchRows] = useState<BatchRow[]>([
    { to: DEFAULT_RECIPIENT, amount: "0.05" },
    { to: SECOND_RECIPIENT, amount: "0.05" },
  ]);
  const [batchMemo, setBatchMemo] = useState("lockr-batch");

  // Session Keys (in-browser Ed25519 keypair)
  const [sessionKeyId, setSessionKeyId] = useState(`bot-${Math.random().toString(36).slice(2, 5)}`);
  const [sessionMaxPerTx, setSessionMaxPerTx] = useState("0.2");
  const [sessionAllowance, setSessionAllowance] = useState("0.5");
  const [sessionBlocks, setSessionBlocks] = useState("5000");
  const [localSessionKeys, setLocalSessionKeys] = useState<Record<string, { privHex: string; pubHex: string }>>({});
  const [sessTo, setSessTo] = useState(DEFAULT_RECIPIENT);
  const [sessAmt, setSessAmt] = useState("0.05");

  // Guardians & AuthorizeAction
  const [guardiansInput, setGuardiansInput] = useState(`${DEFAULT_RECIPIENT},${SECOND_RECIPIENT}`);
  const [authScope, setAuthScope] = useState("dao.vote");
  const [authPayload, setAuthPayload] = useState("prop42:yes");

  const [status, setStatus] = useState<{ text: string; err: boolean; txHash?: string; gasUsed?: number | string } | null>(null);
  const [lastGnokeyCmd, setLastGnokeyCmd] = useState<string | null>(null);

  const loadAccount = async (id: string) => {
    setSelected(id);
    setLoadingAcct(true);
    try {
      const [a, lkr, stats] = await Promise.all([
        qeval<LiveAccount>(`GetAccountJSON("${id}")`),
        qevalInt64(`GetLKRBalance("${id}")`).catch(() => 0),
        qeval<LiveStats>("GetStatsJSON()").catch(() => null),
      ]);
      setAccountData(a);
      setLkrBalance(lkr);
      if (stats) setLiveStats(stats);
    } catch {
      // ignore offline RPC
    } finally {
      setLoadingAcct(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        fetch("/api/relay")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.configured) setRelayerActive(true);
          })
          .catch(() => {});

        const [list, stats] = await Promise.all([
          qeval<Array<string | { id?: string; handle?: string }>>("ListAccountsJSON()"),
          qeval<LiveStats>("GetStatsJSON()").catch(() => null),
        ]);
        if (stats) setLiveStats(stats);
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

  const signPasskeyChallenge = async (challengeBytes: Uint8Array) => {
    if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
    const a = (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes.buffer as ArrayBuffer,
        rpId: location.hostname,
        allowCredentials: [{ type: "public-key", id: localCred.rawId }],
        userVerification: "required",
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!a) throw new Error("Passkey signing canceled.");
    const r = a.response as AuthenticatorAssertionResponse;
    return {
      adHex: toHex(r.authenticatorData),
      cdStr: dec.decode(r.clientDataJSON),
      sigHex: toHex(r.signature),
    };
  };

  const postRelay = async (payload: Record<string, unknown>) => {
    const relayRes = await fetch("/api/relay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await relayRes.json();
    if (!relayRes.ok || !data?.ok) {
      throw new Error(data?.error || "On-chain verification failed.");
    }
    return data as { ok: true; txHash?: string; gasUsed?: number | string };
  };

  const createWallet = async () => {
    setBusy(true);
    setStatus(null);
    setLastGnokeyCmd(null);
    try {
      if (!window.PublicKeyCredential) throw new Error("Passkeys are not supported in this browser.");
      const handle = handleInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || "demo-user";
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
        throw new Error("Expected a hardware NIST P-256 passkey.");
      }
      const pubKey = toHex(spki.slice(26));

      if (relayerActive) {
        setStatus({ text: `Hardware P-256 key created. Sponsoring CreateAccount + 0.5 GNOT + 100 LKR on ${CHAIN_ID}...`, err: false });
        const data = await postRelay({
          action: "create_account",
          accountId: handle,
          rpId: location.hostname,
          origin: location.origin,
          pubKeyHex: pubKey,
        });
        setLocalCred({ handle, rawId: cred.rawId.slice(0), pubKey, onChain: true });
        setAccounts((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
        await loadAccount(handle);
        setStatus({
          text: `Live Smart Account "${handle}" deployed on ${CHAIN_ID} (0.50 GNOT + 100 LKR funded). Switch tabs to test Transfers, Batch, Sessions, and Guardians!`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setLocalCred({ handle, rawId: cred.rawId.slice(0), pubKey, onChain: false });
        setStatus({ text: `Hardware P-256 wallet created for ${handle}. Switch to Send to test Passkey signing.`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const signAndSend = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const to = recipientInput.trim() || DEFAULT_RECIPIENT;
      const microAmt = Math.max(1, Math.round(Number(amountInput || "0.1") * 1e6));
      const memo = (memoInput.trim() || "lockr-gasless").replace(/"/g, "");

      const challengeBytes = localCred.onChain
        ? fromHex(
            await qevalString(
              asset === "lkr"
                ? `ComputeLKRTransferChallengeHex("${localCred.handle}","${to}",${microAmt},"${memo}")`
                : `ComputeTransferChallengeHex("${localCred.handle}","${to}",${microAmt},"${memo}")`
            )
          )
        : new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${asset}:${to}:${microAmt}:${memo}`)));

      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(challengeBytes);
      const gnoFn = asset === "lkr" ? "ExecuteLKRTransfer" : "ExecuteTransfer";
      setLastGnokeyCmd(
        `gnokey maketx call -pkgpath ${VAULT_PATH} -func ${gnoFn} -args ${localCred.handle} -args ${to} -args ${microAmt} -args "${memo}" -args ${adHex} -args '${cdStr}' -args ${sigHex} -gas-fee 1000000ugnot -gas-wanted 900000000 -chainid ${CHAIN_ID} -remote ${RPC} <relayer>`
      );

      if (relayerActive && localCred.onChain) {
        setStatus({ text: `Hardware P-256 signed! Verifying on ${CHAIN_ID}...`, err: false });
        const data = await postRelay({
          action: asset === "lkr" ? "transfer_lkr" : "transfer_gnot",
          accountId: localCred.handle,
          to,
          amount: String(microAmt),
          memo,
          authDataHex: adHex,
          clientDataJSON: cdStr,
          sigHex,
        });
        await loadAccount(localCred.handle);
        setStatus({
          text: `Verified on-chain! Sent ${amountInput} ${asset.toUpperCase()} gaslessly via pure-Gno NIST P-256.`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setStatus({ text: `Signed with hardware P-256 Passkey (${sigHex.slice(0, 20)}...).`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const signAndBatch = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const recipientsCSV = batchRows.map((r) => r.to.trim()).filter(Boolean).join(",");
      const amountsCSV = batchRows.map((r) => String(Math.max(1, Math.round(Number(r.amount || "0.05") * 1e6)))).join(",");
      const memo = (batchMemo.trim() || "lockr-batch").replace(/"/g, "");
      if (!recipientsCSV || batchRows.length === 0) throw new Error("Add at least 1 recipient.");

      const chBytes = localCred.onChain
        ? fromHex(await qevalString(`ComputeBatchTransferChallengeHex("${localCred.handle}","${recipientsCSV}","${amountsCSV}","${memo}")`))
        : new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`batch:${recipientsCSV}:${amountsCSV}:${memo}`)));

      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(chBytes);
      setLastGnokeyCmd(
        `gnokey maketx call -pkgpath ${VAULT_PATH} -func ExecuteBatchTransfer -args ${localCred.handle} -args "${recipientsCSV}" -args "${amountsCSV}" -args "${memo}" -args ${adHex} -args '${cdStr}' -args ${sigHex} -gas-fee 1000000ugnot -gas-wanted 900000000 -chainid ${CHAIN_ID} -remote ${RPC} <relayer>`
      );

      if (relayerActive && localCred.onChain) {
        setStatus({ text: `Batch signed! Executing atomic ${batchRows.length}-recipient transfer on ${CHAIN_ID}...`, err: false });
        const data = await postRelay({
          action: "batch_transfer",
          accountId: localCred.handle,
          recipientsCSV,
          amountsCSV,
          memo,
          authDataHex: adHex,
          clientDataJSON: cdStr,
          sigHex,
        });
        await loadAccount(localCred.handle);
        setStatus({
          text: `Atomic batch transfer (${batchRows.length} recipients) verified on-chain with 1 Passkey signature!`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setStatus({ text: `Batch transfer signed (${sigHex.slice(0, 20)}...).`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const addSessionKey = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const keyId = sessionKeyId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "") || "bot-1";
      const maxPerTx = Math.max(1, Math.round(Number(sessionMaxPerTx || "0.2") * 1e6));
      const allowance = Math.max(maxPerTx, Math.round(Number(sessionAllowance || "0.5") * 1e6));
      const curHeight = localCred.onChain ? await fetchChainHeight().catch(() => 1000) : 1000;
      const expiryHeight = curHeight + Math.max(50, Math.round(Number(sessionBlocks || "5000")));

      const privBytes = ed.utils.randomSecretKey();
      const pubBytes = await ed.getPublicKeyAsync(privBytes);
      const privHex = toHex(privBytes);
      const pubHex = toHex(pubBytes);

      const chBytes = localCred.onChain
        ? fromHex(
            await qevalString(
              `ComputeSessionAddChallengeHex("${localCred.handle}","${keyId}","${pubHex}",${maxPerTx},${allowance},${expiryHeight})`
            )
          )
        : new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`add_session:${keyId}:${pubHex}`)));

      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(chBytes);
      setLocalSessionKeys((prev) => ({ ...prev, [keyId]: { privHex, pubHex } }));

      if (relayerActive && localCred.onChain) {
        setStatus({ text: `Registering Ed25519 session key "${keyId}" on ${CHAIN_ID}...`, err: false });
        const data = await postRelay({
          action: "add_session",
          accountId: localCred.handle,
          keyId,
          edPubHex: pubHex,
          maxPerTx: String(maxPerTx),
          allowance: String(allowance),
          expiryHeight: String(expiryHeight),
          authDataHex: adHex,
          clientDataJSON: cdStr,
          sigHex,
        });
        await loadAccount(localCred.handle);
        setStatus({
          text: `Session key "${keyId}" authorized on-chain! Now click "1-Click Session Send" below (zero Passkey prompt).`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setStatus({ text: `Session key "${keyId}" signed (${pubHex.slice(0, 14)}...).`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const executeSessionSend = async (keyId: string) => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred?.onChain) throw new Error("Requires an on-chain Passkey account.");
      const kp = localSessionKeys[keyId];
      if (!kp) throw new Error(`Local Ed25519 private key for "${keyId}" not found in browser memory.`);
      const to = sessTo.trim() || DEFAULT_RECIPIENT;
      const microAmt = Math.max(1, Math.round(Number(sessAmt || "0.05") * 1e6));
      const memo = "session-1click";

      const msg = await qevalString(
        `ComputeSessionTransferMessage("${localCred.handle}","${keyId}","${to}",${microAmt},"${memo}")`
      );
      const edSigBytes = await ed.signAsync(enc.encode(msg), fromHex(kp.privHex));
      const edSigHex = toHex(edSigBytes);

      const data = await postRelay({
        action: "session_transfer",
        accountId: localCred.handle,
        keyId,
        to,
        amount: String(microAmt),
        memo,
        edSigHex,
      });
      await loadAccount(localCred.handle);
      setStatus({
        text: `1-Click Session Transfer (${sessAmt} GNOT via "${keyId}") succeeded with ZERO Passkey prompt!`,
        err: false,
        txHash: data.txHash,
        gasUsed: data.gasUsed,
      });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const revokeSession = async (keyId: string) => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred?.onChain) throw new Error("Requires an on-chain Passkey account.");
      const chBytes = fromHex(await qevalString(`ComputeSessionRevokeChallengeHex("${localCred.handle}","${keyId}")`));
      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(chBytes);
      const data = await postRelay({
        action: "revoke_session",
        accountId: localCred.handle,
        keyId,
        authDataHex: adHex,
        clientDataJSON: cdStr,
        sigHex,
      });
      await loadAccount(localCred.handle);
      setStatus({
        text: `Session key "${keyId}" revoked on-chain!`,
        err: false,
        txHash: data.txHash,
        gasUsed: data.gasUsed,
      });
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const configureGuardians = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const guardiansCSV = guardiansInput.split(",").map((s) => s.trim()).filter(Boolean).join(",");
      const chBytes = localCred.onChain
        ? fromHex(await qevalString(`ComputeGuardiansChallengeHex("${localCred.handle}","${guardiansCSV}")`))
        : new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`guardians:${guardiansCSV}`)));

      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(chBytes);
      if (relayerActive && localCred.onChain) {
        const data = await postRelay({
          action: "configure_guardians",
          accountId: localCred.handle,
          guardiansCSV,
          authDataHex: adHex,
          clientDataJSON: cdStr,
          sigHex,
        });
        await loadAccount(localCred.handle);
        setStatus({
          text: `2-of-N Social Recovery Guardians configured on ${CHAIN_ID}!`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setStatus({ text: `Guardians configuration signed (${sigHex.slice(0, 20)}...).`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const authorizeCrossRealmAction = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const scope = authScope.trim() || "dao.vote";
      const payload = authPayload.trim() || "prop42:yes";
      let callerAddr = DEFAULT_RECIPIENT;
      if (relayerActive) {
        const info = await fetch("/api/relay").then((r) => r.json()).catch(() => null);
        if (info?.vaultPath) {
          callerAddr = info.vaultPath.split("/")[2] || DEFAULT_RECIPIENT;
        }
      }
      const chBytes = localCred.onChain
        ? fromHex(await qevalString(`ComputeActionChallengeHex("${localCred.handle}","${callerAddr}","${scope}","${payload}")`))
        : new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`action:${scope}:${payload}`)));

      const { adHex, cdStr, sigHex } = await signPasskeyChallenge(chBytes);
      if (relayerActive && localCred.onChain) {
        const data = await postRelay({
          action: "authorize_action",
          accountId: localCred.handle,
          actionScope: scope,
          payloadHex: payload,
          authDataHex: adHex,
          clientDataJSON: cdStr,
          sigHex,
        });
        await loadAccount(localCred.handle);
        setStatus({
          text: `Cross-realm AuthorizeAction("${scope}") verified on-chain!`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        setStatus({ text: `AuthorizeAction("${scope}") signed (${sigHex.slice(0, 20)}...).`, err: false });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : String(e), err: true });
    } finally {
      setBusy(false);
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
              ← Back to Lockr
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[600px] px-5 pt-10 pb-16">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 text-[12.5px] text-[#94a3b8]">
          <span className="font-mono">
            {CHAIN_ID} v3 · {liveStats ? `${liveStats.accounts} accounts · ${liveStats.transactions} txs · ${(liveStats.totalVolumeUgnot / 1e6).toFixed(2)} GNOT` : `Syncing ${CHAIN_ID}...`}
          </span>
          <a
            href={`${GNOWEB_VAULT_URL}:${selected}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[#818cf8] hover:text-white"
          >
            Inspect on gnoweb →
          </a>
        </div>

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
              <span className="font-mono font-medium text-white">{selected}.gno</span>
              <span className="font-mono text-[11.5px] text-white/90">
                {relayerActive ? "Gasless Relayer Active" : "Passkey Smart Account"}
              </span>
            </div>
            <Skeleton data={loadingAcct ? null : accountData} sample={SAMPLE_ACCOUNT} id="demo-wallet-balance">
              {(resolved) => (
                <>
                  <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                    <div className="font-[Plus_Jakarta_Sans] text-[38px] font-extrabold leading-[1.05] tracking-[-0.04em] tabular-nums">
                      {(resolved.balanceUgnot / 1e6).toFixed(2)} GNOT
                    </div>
                    <div className="font-mono text-[16px] font-bold text-white/90 tabular-nums">
                      {(lkrBalance / 1e6).toFixed(2)} LKR
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] text-white/80">
                    <span>{resolved.alg === -8 ? "Ed25519 (-8)" : "NIST P-256 (-7)"}</span>
                    <span>nonce {resolved.nonce ?? 0}</span>
                    <span>signCount {resolved.lastSignCount ?? 0}</span>
                    <span>guardians {resolved.guardianCount ?? 0}</span>
                    <span>sessions {resolved.sessionCount ?? 0}</span>
                  </div>
                </>
              )}
            </Skeleton>
          </div>

          <div className="grid grid-cols-5 border-b border-white/[0.08] bg-[#0e1017]">
            {(
              [
                ["create", "Create"],
                ["sign", "Send"],
                ["batch", "Batch"],
                ["sessions", "Sessions"],
                ["guardians", "Guardians"],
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
                  className={`relative cursor-pointer py-3 text-[12.5px] font-semibold transition-colors ${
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
            {tab === "create" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[#94a3b8]">Smart Account Handle</label>
                <input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="yourname"
                  className="mb-4 w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2.5 text-[14px] text-white outline-none focus:border-[#6366f1]"
                />
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={createWallet}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {busy
                    ? `Waiting for Passkey & ${CHAIN_ID}...`
                    : relayerActive
                      ? `Create Gasless Passkey Wallet on ${CHAIN_ID}`
                      : "Create Wallet with Passkey"}
                </motion.button>
              </div>
            )}

            {tab === "sign" && (
              <div>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  {(["gnot", "lkr"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAsset(k)}
                      className={`cursor-pointer rounded-lg border py-2 text-[12.5px] font-semibold uppercase transition-colors ${
                        asset === k
                          ? "border-[#6366f1] bg-[#6366f1]/20 text-white"
                          : "border-white/[0.1] bg-[#0c0e14] text-[#94a3b8] hover:text-white"
                      }`}
                    >
                      {k === "gnot" ? "Native GNOT" : "GRC20 LKR"}
                    </button>
                  ))}
                </div>
                <label className="mb-1 block text-[12px] font-semibold text-[#94a3b8]">Recipient (Gno address)</label>
                <input
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  className="mb-3 w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3.5 py-2 font-mono text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                />
                <div className="mb-4 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#94a3b8]">Amount ({asset.toUpperCase()})</label>
                    <input
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#94a3b8]">Memo</label>
                    <input
                      value={memoInput}
                      onChange={(e) => setMemoInput(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                </div>
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={signAndSend}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {busy
                    ? `Verifying P-256 on ${CHAIN_ID}...`
                    : relayerActive && localCred?.onChain
                      ? `Sign & Send ${asset.toUpperCase()} Gaslessly`
                      : `Sign ${asset.toUpperCase()} Transfer with Passkey`}
                </motion.button>
              </div>
            )}

            {tab === "batch" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#94a3b8]">Atomic Multi-Recipient Transfer</span>
                  <button
                    type="button"
                    onClick={() => batchRows.length < 10 && setBatchRows([...batchRows, { to: "", amount: "0.05" }])}
                    className="cursor-pointer rounded-lg border border-white/[0.12] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:border-white/30"
                  >
                    + Add Recipient
                  </button>
                </div>
                {batchRows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      value={row.to}
                      onChange={(e) => {
                        const next = [...batchRows];
                        next[idx] = { ...next[idx], to: e.target.value };
                        setBatchRows(next);
                      }}
                      placeholder="g1..."
                      className="min-w-0 flex-1 rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#6366f1]"
                    />
                    <input
                      value={row.amount}
                      onChange={(e) => {
                        const next = [...batchRows];
                        next[idx] = { ...next[idx], amount: e.target.value };
                        setBatchRows(next);
                      }}
                      placeholder="0.05"
                      className="w-22 rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-2.5 py-2 text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                    {batchRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setBatchRows(batchRows.filter((_, i) => i !== idx))}
                        className="cursor-pointer rounded-lg px-2 py-1.5 text-[12px] text-[#94a3b8] hover:text-red-400"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <input
                  value={batchMemo}
                  onChange={(e) => setBatchMemo(e.target.value)}
                  placeholder="Batch memo"
                  className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[13px] text-white outline-none focus:border-[#6366f1]"
                />
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={signAndBatch}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {busy ? "Signing Batch Transfer..." : `Sign ${batchRows.length}-Recipient Batch with 1 Passkey`}
                </motion.button>
              </div>
            )}

            {tab === "sessions" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#94a3b8]">Session Key ID</label>
                    <input
                      value={sessionKeyId}
                      onChange={(e) => setSessionKeyId(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 font-mono text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#94a3b8]">Valid Blocks</label>
                    <input
                      value={sessionBlocks}
                      onChange={(e) => setSessionBlocks(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#94a3b8]">Max / Tx (GNOT)</label>
                    <input
                      value={sessionMaxPerTx}
                      onChange={(e) => setSessionMaxPerTx(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-semibold text-[#94a3b8]">Total Allowance (GNOT)</label>
                    <input
                      value={sessionAllowance}
                      onChange={(e) => setSessionAllowance(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#6366f1]"
                    />
                  </div>
                </div>
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={addSessionKey}
                  style={{ backgroundColor: accent }}
                  className="w-full cursor-pointer rounded-[10px] py-2.5 text-[13.5px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {busy ? "Authorizing Ed25519 Session..." : "Authorize Scoped Ed25519 Session Key"}
                </motion.button>

                {accountData?.sessions && accountData.sessions.length > 0 && (
                  <div className="space-y-2 border-t border-white/[0.08] pt-3">
                    <div className="text-[12px] font-semibold text-[#94a3b8]">On-Chain Sessions ({selected}.gno)</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={sessTo}
                        onChange={(e) => setSessTo(e.target.value)}
                        placeholder="Recipient g1..."
                        className="rounded-lg border border-white/[0.1] bg-[#0c0e14] px-2.5 py-1.5 font-mono text-[11.5px] text-white"
                      />
                      <input
                        value={sessAmt}
                        onChange={(e) => setSessAmt(e.target.value)}
                        placeholder="0.05 GNOT"
                        className="rounded-lg border border-white/[0.1] bg-[#0c0e14] px-2.5 py-1.5 text-[11.5px] text-white"
                      />
                    </div>
                    {accountData.sessions.map((sk) => (
                      <div key={sk.keyId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2 text-[12px]">
                        <div>
                          <div className="font-mono font-semibold text-white">
                            {sk.keyId} {sk.revoked ? "(revoked)" : ""}
                          </div>
                          <div className="font-mono text-[11px] text-[#94a3b8]">
                            spent {(sk.spent / 1e6).toFixed(2)} / {(sk.allowance / 1e6).toFixed(2)} GNOT · nonce {sk.nonce}
                          </div>
                        </div>
                        {!sk.revoked && (
                          <div className="flex items-center gap-1.5">
                            {localSessionKeys[sk.keyId] && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => executeSessionSend(sk.keyId)}
                                className="cursor-pointer rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                1-Click Send
                              </button>
                            )}
                            {localCred?.onChain && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => revokeSession(sk.keyId)}
                                className="cursor-pointer rounded-md border border-white/[0.12] px-2.5 py-1 text-[11.5px] text-[#94a3b8] hover:text-red-300"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "guardians" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#94a3b8]">
                    2-of-N Guardian Addresses (comma-separated, 2 to 5)
                  </label>
                  <textarea
                    rows={2}
                    value={guardiansInput}
                    onChange={(e) => setGuardiansInput(e.target.value)}
                    className="mb-3 w-full rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#6366f1]"
                  />
                  <motion.button
                    type="button"
                    disabled={busy}
                    whileTap={{ scale: 0.97 }}
                    onClick={configureGuardians}
                    style={{ backgroundColor: accent }}
                    className="w-full cursor-pointer rounded-[10px] py-2.5 text-[13.5px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    {busy ? "Signing Guardian Policy..." : "Set 2-of-N Social Recovery Guardians"}
                  </motion.button>
                  {accountData?.guardians && accountData.guardians.length > 0 && (
                    <div className="mt-2.5 font-mono text-[11.5px] text-[#94a3b8]">
                      Active guardians ({accountData.guardians.length}): {accountData.guardians.map((g) => `${g.slice(0, 10)}...`).join(", ")}
                    </div>
                  )}
                </div>

                <div className="border-t border-white/[0.08] pt-4">
                  <div className="mb-2 text-[12px] font-semibold text-[#94a3b8]">Cross-Realm AuthorizeAction Hook</div>
                  <div className="mb-2.5 grid grid-cols-2 gap-2">
                    <input
                      value={authScope}
                      onChange={(e) => setAuthScope(e.target.value)}
                      placeholder="dao.vote"
                      className="rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 font-mono text-[12px] text-white"
                    />
                    <input
                      value={authPayload}
                      onChange={(e) => setAuthPayload(e.target.value)}
                      placeholder="prop42:yes"
                      className="rounded-[10px] border border-white/[0.12] bg-[#0c0e14] px-3 py-2 font-mono text-[12px] text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={authorizeCrossRealmAction}
                    className="w-full cursor-pointer rounded-[10px] border border-white/[0.14] bg-white/[0.04] py-2.5 text-[13px] font-semibold text-white hover:border-white/30 disabled:opacity-60"
                  >
                    Verify Cross-Realm AuthorizeAction with Passkey
                  </button>
                </div>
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
                <div>{status.text}</div>
                {status.txHash && (
                  <div className="mt-1.5 font-mono text-[11px] text-emerald-200/90 break-all">
                    TxHash: {status.txHash}
                    {status.gasUsed ? ` · Gas: ${Number(status.gasUsed).toLocaleString()}` : ""}
                  </div>
                )}
              </div>
            )}

            {lastGnokeyCmd && (
              <div className="mt-3 rounded-[9px] border border-white/[0.08] bg-[#0c0e14] p-3">
                <div className="mb-1.5 font-mono text-[11px] text-[#94a3b8]">On-chain verification command ({CHAIN_ID} v3)</div>
                <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#e2e8f0]">{lastGnokeyCmd}</pre>
              </div>
            )}
          </div>
        </section>

        {accountData?.audit && accountData.audit.length > 0 && (
          <section className="mt-5 rounded-[16px] border border-white/[0.08] bg-[#11131a] p-5">
            <div className="mb-3 flex items-center justify-between text-[13px]">
              <span className="font-semibold text-white">Live On-Chain Audit Log ({selected}.gno)</span>
              <span className="font-mono text-[11.5px] text-[#94a3b8]">{accountData.audit.length} events</span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {accountData.audit.slice(-6).reverse().map((ev, i) => (
                <div key={`${ev.height}-${ev.action}-${i}`} className="flex items-start justify-between gap-3 py-2.5 text-[12.5px]">
                  <div className="min-w-0">
                    <div className="font-mono font-medium text-white">{ev.action}</div>
                    <div className="truncate text-[#94a3b8]">{ev.detail}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[11.5px] text-[#64748b]">#{ev.height}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
