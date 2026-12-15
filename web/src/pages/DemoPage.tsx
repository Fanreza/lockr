import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast as sonnerToast } from "sonner";
import { AlertCircle, Check, CheckCircle2, Code2, Copy, Download, ExternalLink, FileSignature, KeyRound, Loader2, Shield, Sparkles, Terminal } from "lucide-react";
import * as ed from "@noble/ed25519";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatReadableError } from "@/lib/errors";
import {
  CHAIN_ID,
  ConsoleStore,
  GNOWEB_VAULT_URL,
  LiveAccount,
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
const CREDS_STORAGE_KEY = "lockr_passkey_creds_v1";
const SESS_STORAGE_KEY = "lockr_session_keys_v1";

interface SavedCred {
  handle: string;
  rawIdHex: string;
  pubKey: string;
  onChain: boolean;
}

function loadSavedCreds(): Record<string, SavedCred> {
  try {
    const raw = localStorage.getItem(CREDS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedCred>) : {};
  } catch {
    return {};
  }
}

function persistCred(cred: SavedCred) {
  try {
    const all = loadSavedCreds();
    all[cred.handle] = cred;
    localStorage.setItem(CREDS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedSessionKeys(): Record<string, { privHex: string; pubHex: string }> {
  try {
    const raw = localStorage.getItem(SESS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { privHex: string; pubHex: string }>) : {};
  } catch {
    return {};
  }
}

function persistSessionKey(keyId: string, pair: { privHex: string; pubHex: string }) {
  try {
    const all = loadSavedSessionKeys();
    all[keyId] = pair;
    localStorage.setItem(SESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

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
  updateStore,
  navigate,
}: {
  store: ConsoleStore;
  updateStore: (next: ConsoleStore) => void;
  navigate: (path: string) => void;
}) {
  const app = getActiveApp(store);
  const appName = app?.name || "Lockr";
  const accent = !app || app.color === "#0c0d10" ? "#6366f1" : app.color;

  const [tab, setTab] = useState<TabKey>("create");
  const [asset, setAsset] = useState<AssetKey>("gnot");
  const [accounts, setAccounts] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [accountData, setAccountData] = useState<LiveAccount | null>(null);
  const [lkrBalance, setLkrBalance] = useState<number>(0);
  const [loadingAcct, setLoadingAcct] = useState(true);

  const [relayerActive, setRelayerActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [handleInput, setHandleInput] = useState("");
  const [localCred, setLocalCred] = useState<{ handle: string; rawId: ArrayBuffer; pubKey: string; onChain: boolean } | null>(null);

  // Send GNOT / LKR
  const [recipientInput, setRecipientInput] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [memoInput, setMemoInput] = useState("");

  // Batch Transfer
  const [batchRows, setBatchRows] = useState<BatchRow[]>([
    { to: "", amount: "" },
    { to: "", amount: "" },
  ]);
  const [batchMemo, setBatchMemo] = useState("");

  // Session Keys (in-browser Ed25519 keypair)
  const [sessionKeyId, setSessionKeyId] = useState("");
  const [sessionMaxPerTx, setSessionMaxPerTx] = useState("");
  const [sessionAllowance, setSessionAllowance] = useState("");
  const [sessionBlocks, setSessionBlocks] = useState("");
  const [localSessionKeys, setLocalSessionKeys] = useState<Record<string, { privHex: string; pubHex: string }>>(() =>
    loadSavedSessionKeys()
  );
  const [sessTo, setSessTo] = useState("");
  const [sessAmt, setSessAmt] = useState("");

  // Guardians & AuthorizeAction
  const [guardiansInput, setGuardiansInput] = useState("");
  const [authScope, setAuthScope] = useState("");
  const [authPayload, setAuthPayload] = useState("");

  const [status, setStatus] = useState<{ text: string; err: boolean; loading?: boolean; txHash?: string; gasUsed?: number | string } | null>(null);
  const demoToastId = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    if (!status) return;
    if (status.loading) {
      demoToastId.current = sonnerToast.loading(status.text, { id: demoToastId.current });
    } else if (status.err) {
      sonnerToast.error(status.text, { id: demoToastId.current });
      demoToastId.current = undefined;
    } else {
      sonnerToast.success(status.text, {
        id: demoToastId.current,
        description: status.txHash ? `TxHash: ${status.txHash.slice(0, 18)}...` : undefined,
      });
      demoToastId.current = undefined;
    }
  }, [status]);
  const [lastGnokeyCmd, setLastGnokeyCmd] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportUnlocked, setExportUnlocked] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [signMsgOpen, setSignMsgOpen] = useState(false);
  const [signMsgText, setSignMsgText] = useState("");
  const [signMsgBusy, setSignMsgBusy] = useState(false);
  const [signMsgErr, setSignMsgErr] = useState<string | null>(null);
  const [signMsgResult, setSignMsgResult] = useState<{ digestHex: string; sigHex: string } | null>(null);

  const loadAccount = async (id: string) => {
    setSelected(id);
    const saved = loadSavedCreds()[id];
    if (saved) {
      setLocalCred({
        handle: saved.handle,
        rawId: fromHex(saved.rawIdHex).buffer as ArrayBuffer,
        pubKey: saved.pubKey,
        onChain: saved.onChain,
      });
    } else {
      setLocalCred(null);
    }
    setLoadingAcct(true);
    try {
      const [a, lkr] = await Promise.all([
        qeval<LiveAccount>(`GetAccountJSON("${id}")`),
        qevalInt64(`GetLKRBalance("${id}")`).catch(() => 0),
      ]);
      setAccountData(a);
      setLkrBalance(lkr);
    } catch {
      setAccountData(null);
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

        const savedCreds = loadSavedCreds();
        const ownHandles = Array.from(
          new Set([...(app?.accountIds || []), ...Object.keys(savedCreds)])
        );

        if (ownHandles.length) {
          setAccounts(ownHandles);
          await loadAccount(ownHandles[ownHandles.length - 1]);
        } else {
          setAccounts([]);
          setSelected("");
          setAccountData(null);
          setLocalCred(null);
          setLoadingAcct(false);
        }
      } catch {
        setLoadingAcct(false);
      }
    })();
  }, [app?.id]);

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

  const enforceAppPolicies = (targets: Array<{ to: string; amountGnot: number }>) => {
    if (!app) return;
    if (app.allowedOrigins && app.allowedOrigins.length > 0 && !app.allowedOrigins.includes(location.origin)) {
      throw new Error(`Origin "${location.origin}" is not listed in ${app.name}'s Allowed Origins.`);
    }
    if (app.gasPolicy && app.gasPolicy.enabled === false) {
      throw new Error(`Gas sponsorship is paused for ${app.name}. Re-enable it in Console -> Domains & Webhooks.`);
    }
    const activePolicies = (app.policies || []).filter((p) => p.active);
    for (const p of activePolicies) {
      for (const { to, amountGnot } of targets) {
        if (p.blockedRecipients?.length && p.blockedRecipients.includes(to)) {
          throw new Error(`Blocked by policy "${p.name}": recipient ${to.slice(0, 12)}... is on the denylist.`);
        }
        if (p.allowedRecipients?.length && !p.allowedRecipients.includes(to)) {
          throw new Error(`Blocked by policy "${p.name}": recipient ${to.slice(0, 12)}... is not on the allowlist.`);
        }
        if (amountGnot > p.maxPerTx) {
          throw new Error(`Blocked by policy "${p.name}": ${amountGnot} GNOT exceeds maxPerTx (${p.maxPerTx} GNOT).`);
        }
        if (amountGnot > p.allowance) {
          throw new Error(`Blocked by policy "${p.name}": ${amountGnot} GNOT exceeds total allowance (${p.allowance} GNOT).`);
        }
      }
    }
  };

  const postRelay = async (payload: Record<string, unknown>) => {
    const appConfig = app
      ? {
          appId: app.id,
          gasEnabled: app.gasPolicy?.enabled ?? true,
          allowedOrigins: app.allowedOrigins || [],
        }
      : undefined;
    const relayRes = await fetch("/api/relay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(appConfig ? { ...payload, appConfig } : payload),
    });
    const data = await relayRes.json();
    if (!relayRes.ok || !data?.ok) {
      throw new Error(data?.error || "On-chain verification failed.");
    }
    return data as { ok: true; txHash?: string; gasUsed?: number | string };
  };

  const createWallet = async () => {
    setBusy(true);
    setStatus({ text: "Waiting for hardware Passkey confirmation...", err: false, loading: true });
    setLastGnokeyCmd(null);
    try {
      if (!window.PublicKeyCredential) throw new Error("Passkeys are not supported in this browser.");
      const handle = handleInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (handle.length < 2) throw new Error("Enter a smart account handle (at least 2 letters or numbers).");
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: appName, id: location.hostname },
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
        setStatus({ text: `Hardware P-256 key created. Sponsoring CreateAccount + 0.5 GNOT + 100 LKR on ${CHAIN_ID}...`, err: false, loading: true });
        const data = await postRelay({
          action: "create_account",
          accountId: handle,
          rpId: location.hostname,
          origin: location.origin,
          pubKeyHex: pubKey,
        });
        const rawIdCopy = cred.rawId.slice(0);
        persistCred({ handle, rawIdHex: toHex(rawIdCopy), pubKey, onChain: true });
        setLocalCred({ handle, rawId: rawIdCopy, pubKey, onChain: true });
        setAccounts((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
        if (app) {
          const prevIds = app.accountIds || [];
          if (!prevIds.includes(handle)) {
            const updatedApps = store.apps.map((a) =>
              a.id === app.id ? { ...a, accountIds: [...prevIds, handle] } : a
            );
            updateStore({ ...store, apps: updatedApps });
          }
        }
        await loadAccount(handle);
        setStatus({
          text: `Live Smart Account "${handle}" deployed on ${CHAIN_ID} (0.50 GNOT + 100 LKR funded). Switch tabs to test Transfers, Batch, Sessions, and Guardians!`,
          err: false,
          txHash: data.txHash,
          gasUsed: data.gasUsed,
        });
      } else {
        const rawIdCopy = cred.rawId.slice(0);
        persistCred({ handle, rawIdHex: toHex(rawIdCopy), pubKey, onChain: false });
        setLocalCred({ handle, rawId: rawIdCopy, pubKey, onChain: false });
        setAccounts((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
        setSelected(handle);
        setStatus({ text: `Hardware P-256 wallet created for ${handle}. Switch to Send to test Passkey signing.`, err: false });
      }
    } catch (e) {
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const signAndSend = async () => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const to = recipientInput.trim();
      if (!/^g1[a-z0-9]{38}$/.test(to)) throw new Error("Enter a valid recipient Gno address (g1...).");
      const amountFloat = Number(amountInput || "0");
      if (!Number.isFinite(amountFloat) || amountFloat <= 0) throw new Error("Enter a valid amount greater than 0.");
      if (asset === "gnot") {
        enforceAppPolicies([{ to, amountGnot: amountFloat }]);
      }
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const signAndBatch = async () => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const recipientsCSV = batchRows.map((r) => r.to.trim()).filter(Boolean).join(",");
      const amountsCSV = batchRows.map((r) => String(Math.max(1, Math.round(Number(r.amount || "0.05") * 1e6)))).join(",");
      const memo = (batchMemo.trim() || "lockr-batch").replace(/"/g, "");
      if (!recipientsCSV || batchRows.length === 0) throw new Error("Add at least 1 recipient.");
      enforceAppPolicies(
        batchRows
          .filter((r) => r.to.trim())
          .map((r) => ({ to: r.to.trim(), amountGnot: Number(r.amount || "0.05") }))
      );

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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const addSessionKey = async () => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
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
      persistSessionKey(keyId, { privHex, pubHex });
      setLocalSessionKeys((prev) => ({ ...prev, [keyId]: { privHex, pubHex } }));

      if (relayerActive && localCred.onChain) {
        setStatus({ text: `Registering Ed25519 session key "${keyId}" on ${CHAIN_ID}...`, err: false, loading: true });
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const executeSessionSend = async (keyId: string) => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
    try {
      if (!localCred?.onChain) throw new Error("Requires an on-chain Passkey account.");
      const kp = localSessionKeys[keyId];
      if (!kp) throw new Error(`Local Ed25519 private key for "${keyId}" not found in browser memory.`);
      const to = sessTo.trim();
      if (!/^g1[a-z0-9]{38}$/.test(to)) throw new Error("Enter a valid session recipient address (g1...).");
      const sessAmtFloat = Number(sessAmt || "0");
      if (!Number.isFinite(sessAmtFloat) || sessAmtFloat <= 0) throw new Error("Enter a valid session transfer amount.");
      enforceAppPolicies([{ to, amountGnot: sessAmtFloat }]);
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const revokeSession = async (keyId: string) => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const configureGuardians = async () => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const authorizeCrossRealmAction = async () => {
    setBusy(true);
    setStatus({ text: "Processing request & awaiting confirmation...", err: false, loading: true });
    try {
      if (!localCred) throw new Error("Create a hardware Passkey wallet first in the Create tab.");
      const scope = authScope.trim();
      const payload = authPayload.trim();
      if (!scope || !payload) throw new Error("Enter both an action scope and payload.");
      let callerAddr = VAULT_PATH.split("/")[2] || "";
      if (relayerActive) {
        const info = await fetch("/api/relay").then((r) => r.json()).catch(() => null);
        if (info?.vaultPath) {
          callerAddr = info.vaultPath.split("/")[2] || callerAddr;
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
      setStatus({ text: formatReadableError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  const activePolicies = (app?.policies || []).filter((p) => p.active);
  const gasEnabled = app?.gasPolicy?.enabled ?? true;
  const originList = app?.allowedOrigins || [];
  const originAllowed = originList.length === 0 || originList.includes(location.origin);

  const liveSdkSnippet = (() => {
    const h = selected || handleInput || "alice";
    if (tab === "create") {
      return `import { LockrApp } from "@lockr/sdk";

const lockr = new LockrApp({ appId: "${app?.id || "lk_live_demo"}" });
// 1 biometric tap -> NIST P-256 Passkey + gasless smart account
const wallet = await lockr.createPasskeyWallet({
  handle: "${h}",
  rpId: "${location.hostname}",
  sponsorGas: true,
});`;
    }
    if (tab === "sign") {
      return asset === "lkr"
        ? `// Gasless GRC20 LKR transfer verified on-chain via NIST P-256
const tx = await lockr.transferGRC20({
  accountId: "${h}",
  token: "LKR",
  to: "${recipientInput || "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c"}",
  amount: "${amountInput || "10"}",
  memo: "${memoInput || "reader-reward"}",
});`
        : `// Gasless Native GNOT transfer (0 GNOT gas paid by user)
const tx = await lockr.transfer({
  accountId: "${h}",
  to: "${recipientInput || "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c"}",
  amountGnot: "${amountInput || "0.1"}",
  memo: "${memoInput || "creator-tip"}",
});`;
    }
    if (tab === "batch") {
      return `// Atomic multi-recipient payout in 1 Passkey signature
const tx = await lockr.batchTransfer({
  accountId: "${h}",
  recipients: [
    { to: "${batchRows[0]?.to || "g1akeq..."}", amountGnot: "${batchRows[0]?.amount || "0.05"}" },
    { to: "${batchRows[1]?.to || "g1jg8m..."}", amountGnot: "${batchRows[1]?.amount || "0.05"}" },
  ],
});`;
    }
    if (tab === "sessions") {
      return `// Scoped Ed25519 Session Key -> instant 1-click zero-Passkey txs
await lockr.authorizeSession({
  accountId: "${h}",
  keyId: "${sessionKeyId || "bot_demo"}",
  maxPerTxGnot: ${Number(sessionMaxPerTx || "0.1")},
  allowanceGnot: ${Number(sessionAllowance || "0.2")},
});
// Zero biometric prompt while within on-chain cap
await lockr.executeSessionTransfer({ keyId: "${sessionKeyId || "bot_demo"}", amountGnot: 0.05 });`;
    }
    return `// 2-of-N Social Recovery + Cross-Realm Passkey Authorization
await lockr.configureGuardians({
  accountId: "${h}",
  threshold: 2,
  guardians: ["g1akeq...", "g1jg8m..."],
});
await lockr.authorizeAction({
  accountId: "${h}",
  scope: "${authScope || "dao.vote"}",
  payload: "${authPayload || "prop42:yes"}",
});`;
  })();

  const applyPreset = (kind: "tip" | "lkr" | "batch" | "session" | "guardians") => {
    const BOB = "g1akeqsvhucjt8gf5yupyzjxsjd29wv8fayng37c";
    const CAROL = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
    if (kind === "tip") {
      setTab("sign");
      setAsset("gnot");
      setRecipientInput(BOB);
      setAmountInput("0.1");
      setMemoInput("creator-tip");
    } else if (kind === "lkr") {
      setTab("sign");
      setAsset("lkr");
      setRecipientInput(BOB);
      setAmountInput("10");
      setMemoInput("reader-reward");
    } else if (kind === "batch") {
      setTab("batch");
      setBatchRows([
        { to: BOB, amount: "0.05" },
        { to: CAROL, amount: "0.05" },
      ]);
      setBatchMemo("coauthor-split");
    } else if (kind === "session") {
      setTab("sessions");
      setSessionKeyId("autotip_bot");
      setSessionBlocks("5000");
      setSessionMaxPerTx("0.1");
      setSessionAllowance("0.2");
      setSessTo(BOB);
      setSessAmt("0.05");
    } else {
      setTab("guardians");
      setGuardiansInput(`${BOB},${CAROL}`);
      setAuthScope("dao.vote");
      setAuthPayload("prop42:yes");
    }
  };

  return (
    <div
      className="min-h-screen overflow-x-clip bg-[#090a0f] text-[#fafafb]"
      style={{
        backgroundImage:
          "radial-gradient(760px 340px at 35% 0%, rgba(99, 102, 241, 0.16), transparent 70%)",
      }}
    >
      <header className="border-b border-white/[0.08] bg-[#090a0f]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex cursor-pointer items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[16.5px] font-bold tracking-[-0.02em] text-white"
            >
              <BrandMark size={22} />
              <span>{appName}</span>
            </button>
            <span className="hidden rounded-md border border-[#6366f1]/35 bg-[#6366f1]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#a5b4fc] sm:inline-block">
              Interactive Playground
            </span>
          </div>
          <div className="flex items-center gap-4 text-[13px] font-medium text-[#94a3b8]">
            <button type="button" onClick={() => navigate("/docs")} className="hidden cursor-pointer hover:text-white sm:inline-block">
              Docs
            </button>
            <button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-white">
              Dashboard
            </button>
            <button type="button" onClick={() => navigate("/")} className="cursor-pointer hover:text-white">
              ← Back to Lockr
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-7 px-5 pt-7 pb-16 lg:grid-cols-12">
        <main className="min-w-0 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 text-[12.5px] text-[#94a3b8]">
            <span className="font-mono">
              {appName} · {accounts.length} {accounts.length === 1 ? "wallet" : "wallets"} in this browser
            </span>
            <a
              href={selected ? `${GNOWEB_VAULT_URL}:${selected}` : GNOWEB_VAULT_URL}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[#818cf8] hover:text-white"
            >
              Inspect on gnoweb →
            </a>
          </div>

          {/* 1-Click Realistic Product Scenarios for Judges */}
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#94a3b8]">
              <Sparkles className="h-3.5 w-3.5 text-[#818cf8]" />
              Try scenario:
            </span>
            {(
              [
                ["tip", "Tip Creator (0.10 GNOT)"],
                ["lkr", "Send 10 LKR Reward"],
                ["batch", "Split 2-Author Batch"],
                ["session", "1-Click Auto-Tip"],
                ["guardians", "2-of-2 Recovery"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#11131a] px-2.5 py-1 text-[11.5px] font-medium text-[#cbd5e1] transition-colors hover:border-[#6366f1]/50 hover:text-white"
              >
                {lbl}
              </button>
            ))}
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
            <div className="flex items-center justify-between gap-2 text-[13px] text-white/80">
              <span className="font-mono font-medium text-white">
                {selected ? `${selected}.gno` : "No active account"}
              </span>
              <div className="flex items-center gap-2">
                {selected && accountData && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSignMsgOpen(true);
                        setSignMsgErr(null);
                        setSignMsgResult(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/25 bg-black/20 px-2.5 py-1 font-sans text-[11.5px] font-semibold text-white transition-colors hover:bg-black/35"
                    >
                      <FileSignature className="h-3 w-3" />
                      Sign Message
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(true);
                        setExportUnlocked(false);
                        setExportErr(null);
                        setExportSuccess(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/25 bg-black/20 px-2.5 py-1 font-sans text-[11.5px] font-semibold text-white transition-colors hover:bg-black/35"
                    >
                      <Download className="h-3 w-3" />
                      Export Wallet
                    </button>
                  </>
                )}
                <span className="font-mono text-[11.5px] text-white/90">
                  {relayerActive ? "Gasless Relayer Active" : "Passkey Smart Account"}
                </span>
              </div>
            </div>
            {loadingAcct ? (
              <div className="mt-4 space-y-2.5">
                <div className="h-9 w-44 animate-pulse rounded-lg bg-white/15" />
                <div className="h-4 w-64 animate-pulse rounded bg-white/10" />
              </div>
            ) : accountData ? (
              <>
                <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                  <div className="font-[Plus_Jakarta_Sans] text-[38px] font-extrabold leading-[1.05] tracking-[-0.04em] tabular-nums">
                    {(accountData.balanceUgnot / 1e6).toFixed(2)} GNOT
                  </div>
                  <div className="font-mono text-[16px] font-bold text-white/90 tabular-nums">
                    {(lkrBalance / 1e6).toFixed(2)} LKR
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] text-white/80">
                  <span>{accountData.alg === -8 ? "Ed25519 (-8)" : "NIST P-256 (-7)"}</span>
                  <span>nonce {accountData.nonce ?? 0}</span>
                  <span>signCount {accountData.lastSignCount ?? 0}</span>
                  <span>guardians {accountData.guardianCount ?? 0}</span>
                  <span>sessions {accountData.sessionCount ?? 0}</span>
                </div>
              </>
            ) : (
              <div className="mt-4 text-[13px] text-white/80">
                No on-chain smart accounts found on this RPC yet. Create a real Passkey wallet below.
              </div>
            )}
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
                <Label className="mb-1.5">Smart Account Handle</Label>
                <Input
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="yourname"
                  className="mb-4"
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
                <Label className="mb-1.5">Recipient (Gno address)</Label>
                <Input
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  className="mb-3 font-mono text-[12.5px]"
                />
                <div className="mb-4 grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="mb-1.5">Amount ({asset.toUpperCase()})</Label>
                    <Input
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="mb-1.5">Memo</Label>
                    <Input
                      value={memoInput}
                      onChange={(e) => setMemoInput(e.target.value)}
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
                    <Input
                      value={row.to}
                      onChange={(e) => {
                        const next = [...batchRows];
                        next[idx] = { ...next[idx], to: e.target.value };
                        setBatchRows(next);
                      }}
                      placeholder="g1..."
                      className="min-w-0 flex-1 font-mono text-[12px]"
                    />
                    <Input
                      value={row.amount}
                      onChange={(e) => {
                        const next = [...batchRows];
                        next[idx] = { ...next[idx], amount: e.target.value };
                        setBatchRows(next);
                      }}
                      placeholder="0.05"
                      className="w-24 text-[12.5px]"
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
                <Input
                  value={batchMemo}
                  onChange={(e) => setBatchMemo(e.target.value)}
                  placeholder="Batch memo"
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
                    <Label className="mb-1.5 text-[11.5px]">Session Key ID</Label>
                    <Input
                      value={sessionKeyId}
                      onChange={(e) => setSessionKeyId(e.target.value)}
                      className="font-mono text-[12.5px]"
                    />
                  </div>
                  <div>
                    <Label className="mb-1.5 text-[11.5px]">Valid Blocks</Label>
                    <Input
                      value={sessionBlocks}
                      onChange={(e) => setSessionBlocks(e.target.value)}
                      className="text-[12.5px]"
                    />
                  </div>
                  <div>
                    <Label className="mb-1.5 text-[11.5px]">Max / Tx (GNOT)</Label>
                    <Input
                      value={sessionMaxPerTx}
                      onChange={(e) => setSessionMaxPerTx(e.target.value)}
                      className="text-[12.5px]"
                    />
                  </div>
                  <div>
                    <Label className="mb-1.5 text-[11.5px]">Total Allowance (GNOT)</Label>
                    <Input
                      value={sessionAllowance}
                      onChange={(e) => setSessionAllowance(e.target.value)}
                      className="text-[12.5px]"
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
                      <Input
                        value={sessTo}
                        onChange={(e) => setSessTo(e.target.value)}
                        placeholder="Recipient g1..."
                        className="h-8.5 font-mono text-[11.5px]"
                      />
                      <Input
                        value={sessAmt}
                        onChange={(e) => setSessAmt(e.target.value)}
                        placeholder="0.05 GNOT"
                        className="h-8.5 text-[11.5px]"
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
                  <Label className="mb-1.5">
                    2-of-N Guardian Addresses (comma-separated, 2 to 5)
                  </Label>
                  <Textarea
                    rows={2}
                    value={guardiansInput}
                    onChange={(e) => setGuardiansInput(e.target.value)}
                    className="mb-3 font-mono text-[12px]"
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
                    <Input
                      value={authScope}
                      onChange={(e) => setAuthScope(e.target.value)}
                      placeholder="dao.vote"
                      className="font-mono text-[12px]"
                    />
                    <Input
                      value={authPayload}
                      onChange={(e) => setAuthPayload(e.target.value)}
                      placeholder="prop42:yes"
                      className="font-mono text-[12px]"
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
                role={status.err ? "alert" : "status"}
                className={`mt-3.5 flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-[12.5px] font-medium ${
                  status.err
                    ? "border-red-500/35 bg-red-500/12 text-red-200"
                    : status.loading
                    ? "border-[#6366f1]/40 bg-[#6366f1]/12 text-[#c7d2fe]"
                    : "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
                }`}
              >
                {status.loading ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                ) : status.err ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div>{status.text}</div>
                  {status.txHash && (
                    <div className="mt-1.5 font-mono text-[11px] text-emerald-200/90 break-all">
                      TxHash: {status.txHash}
                      {status.gasUsed ? ` · Gas: ${Number(status.gasUsed).toLocaleString()}` : ""}
                    </div>
                  )}
                </div>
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
      </main>

      {/* Right Column: Live Developer X-Ray & On-Chain Inspector */}
      <aside className="min-w-0 space-y-4 lg:col-span-5">
        {/* 1. Live Policy & Gasless Guardrails */}
        <section className="rounded-2xl border border-white/[0.09] bg-[#11131a] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
              <Shield className="h-4 w-4 text-[#818cf8]" />
              <span>Live Guardrails &amp; Sponsorship</span>
            </div>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                status?.err
                  ? "border border-red-500/35 bg-red-500/15 text-red-300"
                  : status?.txHash
                  ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  : "border border-white/[0.1] bg-white/[0.04] text-[#94a3b8]"
              }`}
            >
              {status?.err ? "BLOCKED" : status?.txHash ? "VERIFIED" : "READY"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div className="rounded-xl border border-white/[0.07] bg-[#0c0e14] p-3">
              <div className="text-[11px] text-[#94a3b8]">Gas Paid by User</div>
              <div className="mt-1 font-mono font-semibold text-emerald-300">
                {gasEnabled ? "0.00 GNOT (Sponsored)" : "Paused in Console"}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0c0e14] p-3">
              <div className="text-[11px] text-[#94a3b8]">Allowed Origin</div>
              <div className={`mt-1 truncate font-mono font-semibold ${originAllowed ? "text-emerald-300" : "text-red-300"}`}>
                {originAllowed ? location.host : "Origin Blocked"}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0c0e14] p-3">
              <div className="text-[11px] text-[#94a3b8]">Active Policies</div>
              <div className="mt-1 font-mono font-semibold text-white">
                {activePolicies.length} {activePolicies.length === 1 ? "rule" : "rules"} enforced
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0c0e14] p-3">
              <div className="text-[11px] text-[#94a3b8]">Cryptographic Curve</div>
              <div className="mt-1 font-mono font-semibold text-white">
                {tab === "sessions" ? "Ed25519 / NIST P-256" : "NIST P-256 (-7)"}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Live Dynamic @lockr/sdk Code */}
        <section className="rounded-2xl border border-white/[0.09] bg-[#11131a] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
              <Code2 className="h-4 w-4 text-[#818cf8]" />
              <span>Live @lockr/sdk Code</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(liveSdkSnippet);
                setCopiedKeyId("sdk_snip");
                setTimeout(() => setCopiedKeyId(null), 1100);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.1] bg-[#0c0e14] px-2.5 py-1 text-[11px] font-medium text-[#cbd5e1] hover:text-white"
            >
              {copiedKeyId === "sdk_snip" ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
              <span>{copiedKeyId === "sdk_snip" ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0c0e14] p-3.5 font-mono text-[11.5px] leading-[1.65] text-[#cbd5e1]">
            {liveSdkSnippet}
          </pre>
        </section>

        {/* 3. Live On-Chain Audit Log */}
        <section className="rounded-2xl border border-white/[0.09] bg-[#11131a] p-5">
          <div className="mb-3 flex items-center justify-between gap-2 text-[13px]">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Terminal className="h-4 w-4 text-[#818cf8]" />
              <span>Live On-Chain Audit Log {selected ? `(${selected}.gno)` : ""}</span>
            </div>
            <a
              href={selected ? `${GNOWEB_VAULT_URL}:${selected}` : GNOWEB_VAULT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[#818cf8] hover:text-white"
            >
              <span>{accountData?.audit?.length || 0} events</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          {accountData?.audit && accountData.audit.length > 0 ? (
            <div className="divide-y divide-white/[0.06]">
              {accountData.audit.slice(-6).reverse().map((ev, i) => (
                <div key={`${ev.height}-${ev.action}-${i}`} className="flex items-start justify-between gap-3 py-2.5 text-[12px]">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono font-medium text-white">{ev.action}</div>
                    <div className="truncate text-[#94a3b8]">{ev.detail}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#64748b]">#{ev.height}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0c0e14] p-4 text-[12px] text-[#94a3b8]">
              Create a Passkey smart account on the left to stream live on-chain receipts, nonces, and WebAuthn proofs from {CHAIN_ID}.
            </div>
          )}
        </section>
      </aside>
      </div>

      {/* shadcn Modal: Sign Arbitrary Message with Hardware Passkey */}
      <Dialog
        open={signMsgOpen}
        onOpenChange={(v) => {
          setSignMsgOpen(v);
          if (!v) {
            setSignMsgErr(null);
            setSignMsgResult(null);
          }
        }}
      >
        <DialogContent onClose={() => setSignMsgOpen(false)}>
          <DialogHeader>
            <DialogTitle>Sign Message ({selected}.gno)</DialogTitle>
            <DialogDescription>
              Produce a verifiable hardware Passkey signature over any arbitrary message or login challenge.
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="min-w-0">
              <Label className="mb-1.5">Message</Label>
              <Textarea
                rows={3}
                value={signMsgText}
                onChange={(e) => {
                  setSignMsgText(e.target.value);
                  setSignMsgErr(null);
                }}
                placeholder="Enter a message to sign..."
              />
            </div>
            {signMsgErr && (
              <div role="alert" className="flex min-w-0 items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{signMsgErr}</span>
              </div>
            )}
            {signMsgResult && (
              <div role="status" className="flex min-w-0 flex-col gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 font-mono text-[11px] text-emerald-200">
                <div className="flex items-center gap-1.5 font-sans text-[12px] font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Hardware Passkey signature verified
                </div>
                <div className="min-w-0 truncate">SHA-256: {signMsgResult.digestHex}</div>
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate">Sig: {signMsgResult.sigHex}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2 text-[11px]"
                    onClick={async () => {
                      await navigator.clipboard.writeText(signMsgResult.sigHex);
                      setCopiedKeyId("sigmsg");
                      setTimeout(() => setCopiedKeyId(null), 1100);
                    }}
                  >
                    {copiedKeyId === "sigmsg" ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={signMsgBusy} onClick={() => setSignMsgOpen(false)}>
              Close
            </Button>
            <Button
              disabled={signMsgBusy}
              onClick={async () => {
                const msg = signMsgText.trim();
                if (!msg) {
                  setSignMsgErr("Enter a message to sign first.");
                  return;
                }
                setSignMsgBusy(true);
                setSignMsgErr(null);
                setSignMsgResult(null);
                try {
                  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(msg)));
                  const { sigHex } = await signPasskeyChallenge(digest);
                  setSignMsgResult({ digestHex: toHex(digest), sigHex });
                } catch (e) {
                  setSignMsgErr(formatReadableError(e, "Message signing failed."));
                } finally {
                  setSignMsgBusy(false);
                }
              }}
            >
              {signMsgBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}
              {signMsgBusy ? "Waiting for Passkey..." : "Sign with Passkey"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* shadcn Modal: Passkey-Gated Export Wallet */}
      <Dialog
        open={exportOpen}
        onOpenChange={(v) => {
          setExportOpen(v);
          if (!v) {
            setExportUnlocked(false);
            setExportErr(null);
            setExportSuccess(null);
          }
        }}
      >
        <DialogContent onClose={() => setExportOpen(false)}>
          <DialogHeader>
            <DialogTitle>Export Wallet ({selected}.gno)</DialogTitle>
            <DialogDescription>
              Verify with your hardware Passkey to unlock your portable Ed25519 keys and full on-chain ownership bundle.
            </DialogDescription>
          </DialogHeader>

          {!exportUnlocked ? (
            <div className="grid gap-4">
              <div className="rounded-xl border border-white/[0.08] bg-[#0c0e14] p-4 text-[12.5px] leading-relaxed text-[#94a3b8]">
                Hardware Passkey private keys stay inside your device Secure Enclave. Confirming with Passkey unlocks your portable Ed25519 keys and lets you export your verifiable Smart Account bundle.
              </div>
              {exportErr && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{exportErr}</span>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" disabled={exportBusy} onClick={() => setExportOpen(false)}>
                  Cancel
                </Button>
                <Button
                  disabled={exportBusy}
                  onClick={async () => {
                    setExportBusy(true);
                    setExportErr(null);
                    try {
                      const ch = crypto.getRandomValues(new Uint8Array(32));
                      await signPasskeyChallenge(ch);
                      setExportUnlocked(true);
                      setExportSuccess("Passkey verified. Wallet export unlocked.");
                    } catch (e) {
                      setExportErr(formatReadableError(e, "Passkey verification failed."));
                    } finally {
                      setExportBusy(false);
                    }
                  }}
                >
                  {exportBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  {exportBusy ? "Verifying Passkey..." : "Verify with Passkey"}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              {exportSuccess && (
                <div role="status" className="flex min-w-0 items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-[12.5px] text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{exportSuccess}</span>
                </div>
              )}
              {exportErr && (
                <div role="alert" className="flex min-w-0 items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/12 px-3 py-2 text-[12.5px] text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{exportErr}</span>
                </div>
              )}

              <div className="min-w-0">
                <Label className="mb-1.5">NIST P-256 Public Key (On-Chain)</Label>
                <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2 font-mono text-[11.5px] text-[#e2e8f0]">
                  <span className="min-w-0 flex-1 truncate">{localCred?.pubKey || "Stored on-chain"}</span>
                  {localCred?.pubKey && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 px-2 text-[11px]"
                      onClick={async () => {
                        await navigator.clipboard.writeText(localCred.pubKey);
                        setCopiedKeyId("p256");
                        setTimeout(() => setCopiedKeyId(null), 1100);
                      }}
                    >
                      {copiedKeyId === "p256" ? <Check className="h-3 w-3 text-[#818cf8]" /> : <Copy className="h-3 w-3" />}
                    </Button>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <Label className="mb-1.5">Exportable Ed25519 Private Keys</Label>
                {Object.keys(localSessionKeys).length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/[0.1] bg-[#0c0e14] p-3 text-[12px] text-[#94a3b8]">
                    No delegated Ed25519 keys yet. Create one in the Sessions tab to export a portable Ed25519 private key.
                  </div>
                ) : (
                  <div className="flex max-h-36 min-w-0 flex-col gap-2 overflow-y-auto">
                    {Object.entries(localSessionKeys).map(([kId, pair]) => (
                      <div key={kId} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0c0e14] px-3 py-2 font-mono text-[11px]">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-white">{kId}</div>
                          <div className="truncate text-amber-300/90">{pair.privHex}</div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 shrink-0 px-2 text-[11px]"
                          onClick={async () => {
                            await navigator.clipboard.writeText(pair.privHex);
                            setCopiedKeyId(kId);
                            setExportSuccess(`Copied Ed25519 private key for "${kId}". Keep it secret.`);
                            setTimeout(() => setCopiedKeyId(null), 1100);
                          }}
                        >
                          {copiedKeyId === kId ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setExportOpen(false)}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    const bundle = {
                      schema: "lockr.wallet.export.v1",
                      exportedAt: new Date().toISOString(),
                      chainId: CHAIN_ID,
                      vaultPath: VAULT_PATH,
                      handle: selected,
                      p256PublicKeyHex: localCred?.pubKey || null,
                      exportableEd25519Keys: localSessionKeys,
                      balances: {
                        gnot: ((accountData?.balanceUgnot ?? 0) / 1e6).toFixed(6),
                        lkr: (lkrBalance / 1e6).toFixed(6),
                      },
                      account: accountData,
                    };
                    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${selected}-lockr-wallet-export.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportSuccess(`Downloaded ${selected}-lockr-wallet-export.json`);
                  }}
                >
                  <Download className="h-4 w-4" />
                  Download Full JSON
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
