import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Fingerprint,
  KeyRound,
  Layers,
  Loader2,
  ShieldCheck,
  Terminal,
  Users,
  Zap,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { HeroPasskeyPipelineSvg, SecurityShieldSvg } from "@/components/LockrVisuals";
import { Button } from "@/components/ui/button";
import { formatReadableError } from "@/lib/errors";

type FlowKey = "create" | "sign";
type LangKey = "ts" | "gno";

const EASE = [0.23, 1, 0.32, 1] as const;

const FLOWS: Record<
  FlowKey,
  {
    label: string;
    title: string;
    cta: string;
    doneTitle: string;
    doneCta: string;
    payload?: [string, string];
    ts: string;
    gno: string;
  }
> = {
  create: {
    label: "Create Wallet",
    title: "Sign in with Passkey",
    cta: "Continue with TouchID",
    doneTitle: "Wallet created",
    doneCta: "Open Live Demo",
    ts: `import { LockrApp } from "@lockr/sdk";

const lockr = new LockrApp({
  appId: "lk_live_acme01",
  loginMethods: ["passkey", "email", "wallet"],
  embeddedWallets: { createOnLogin: "all-users" },
});

const { user, wallets } = await lockr.loginWithHandle("alex");`,
    gno: `// Verify hardware passkey public key on-chain
pk, ok := p256.ParsePubKey(rawPubBytes)
if !ok {
    panic("invalid passkey key")
}
vault.CreateAccount(cur, "alex", pk)`,
  },
  sign: {
    label: "Sign Request",
    title: "Approve signature",
    cta: "Sign with TouchID",
    doneTitle: "Signature verified",
    doneCta: "Open Live Demo",
    payload: ["Request", "Transfer 0.50 GNOT"],
    ts: `import { LockrApp } from "@lockr/sdk";

const lockr = new LockrApp({ appId: "lk_live_acme01" });

const receipt = await lockr.transfer({
  handle: "alex",
  to: recipient,
  amountUgnot: 500_000,
  sponsored: true,
});`,
    gno: `// Single-line cross-realm passkey authorization
ok := vault.AuthorizeAction(
    cur, "alex", "checkout.pay", payload, assertion,
)
if !ok {
    panic("unauthorized action")
}`,
  },
};

const CAPABILITIES = [
  {
    icon: Fingerprint,
    title: "Passkey Embedded Wallets",
    desc: "Users create non-custodial smart accounts in seconds with TouchID, FaceID, Windows Hello, or YubiKey. Zero browser extensions or seed phrases.",
  },
  {
    icon: Zap,
    title: "Gasless Sponsored Transactions",
    desc: "Sponsor network fees automatically through your app paymaster so first-time users can transact immediately without buying gas first.",
  },
  {
    icon: KeyRound,
    title: "Scoped Session Keys",
    desc: "Issue temporary session keys with strict per-transaction caps, total allowances, and block expiries for 1-click gameplay and autonomous AI agents.",
  },
  {
    icon: Layers,
    title: "Atomic Batch Execution",
    desc: "Bundle multiple token transfers or contract calls into a single biometric confirmation so multi-step workflows succeed or revert together.",
  },
  {
    icon: Users,
    title: "2-of-N Social Recovery",
    desc: "Protect accounts against lost hardware with trusted guardians, configurable timelocks, and automatic session revocation during recovery.",
  },
  {
    icon: ShieldCheck,
    title: "Cross-App Authorization",
    desc: "Verify hardware-signed user approvals across connected apps and smart contracts with strict domain and origin binding.",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Configure your workspace",
    desc: "Set login methods, modal branding, and spending guardrails in the Developer Console to get your App ID and server credentials.",
  },
  {
    num: "02",
    title: "Drop in the SDK",
    desc: "Initialize Lockr in your web app, backend service, or AI agent workflow with a few lines of TypeScript.",
  },
  {
    num: "03",
    title: "Users create & sign",
    desc: "Every user gets a hardware-backed smart account on first sign-in and approves transfers, batches, or sessions with one tap.",
  },
];

const USE_CASES = [
  {
    title: "Consumer Apps",
    desc: "Onboard mainstream users with native biometric login instead of forcing wallet downloads or 12-word recovery phrases.",
    example: "1-tap sign-in -> instant embedded wallet -> sponsored first action",
  },
  {
    title: "Fintech & Payments",
    desc: "Embed non-custodial custody into checkout flows, global payouts, and multi-recipient batch payroll.",
    example: "Passkey approval -> atomic multi-recipient payout -> verifiable receipt",
  },
  {
    title: "Games & Social",
    desc: "Let players sign once to open a capped session key, then execute hundreds of in-game actions with zero popups.",
    example: "Session key cap -> instant 1-click moves -> instant revoke anytime",
  },
  {
    title: "AI Agents & Backends",
    desc: "Provision server-side agent wallets bound to strict spending policies, allowance ceilings, and immutable audit logs.",
    example: "Policy guardrail -> scoped agent key -> automated treasury execution",
  },
];

const ECOSYSTEM_TOOLS = [
  {
    icon: Terminal,
    name: "@lockr/sdk",
    desc: "Zero-dependency TypeScript client for browser Passkey flows, session keys, batch transfers, and server-side policy automation.",
  },
  {
    icon: Terminal,
    name: "@lockr/cli",
    desc: "Inspect smart account state, verify balances, manage session policies, and test signing flows directly from your terminal.",
  },
  {
    icon: Bot,
    name: "@lockr/mcp",
    desc: "Model Context Protocol server giving AI coding and research agents structured read and policy-checked wallet tooling.",
  },
  {
    icon: ShieldCheck,
    name: "Developer Console",
    desc: "Visual dashboard for multi-app management, login modal customization, spending limits, and instant API secret rotation.",
  },
];

const PLANS = [
  {
    name: "Open Source",
    price: "$0",
    suffix: " MIT",
    cap: "Self-host smart accounts & SDK",
    cta: "Open Console",
    featured: true,
    items: [
      "Passkey & session smart accounts",
      "Full @lockr/sdk, CLI & MCP server",
      "Atomic batch & social recovery",
      "Zero protocol fees",
    ],
  },
  {
    name: "Hosted Relayer",
    price: "Paymaster",
    suffix: "",
    cap: "Managed gasless UX",
    cta: "Try Live Demo",
    featured: false,
    items: [
      "Sponsored user onboarding",
      "Native & token transfer relaying",
      "Automatic fee reimbursement",
      "Per-IP & daily spend guards",
    ],
  },
  {
    name: "Enterprise",
    price: "Dedicated",
    suffix: "",
    cap: "High-volume apps & games",
    cta: "Configure Policies",
    featured: false,
    items: [
      "Custom guardian timelocks",
      "Dedicated policy engine & SLAs",
      "Team roles & audit exports",
      "Priority integration support",
    ],
  },
];

const FAQS = [
  {
    q: "Do my users need a browser extension or seed phrase?",
    a: "No. Users sign in with TouchID, FaceID, Windows Hello, or YubiKey, and their smart account is provisioned automatically.",
  },
  {
    q: "Is Lockr custodial or non-custodial?",
    a: "Non-custodial. End-user private keys remain inside their own device hardware authenticator. Lockr never sees or stores user private keys.",
  },
  {
    q: "Can I self-host Lockr instead of using a hosted relayer?",
    a: "Yes. Lockr's smart contracts, @lockr/sdk, CLI, and gasless relayer handler are open source so any team can self-host end to end.",
  },
  {
    q: "What happens if a user loses their phone or laptop?",
    a: "Passkeys sync across Apple iCloud Keychain, Google Password Manager, or 1Password. Accounts can also configure 2-of-N guardians for timelocked key rotation.",
  },
  {
    q: "How do Session Keys work for AI agents and games?",
    a: "A user signs once with their Passkey to authorize a scoped session key with a per-transaction cap, total allowance, and expiry, enabling instant actions without repeated biometric prompts.",
  },
];

export function LandingPage({
  navigate,
  onOpenCookies,
}: {
  navigate: (path: string) => void;
  onOpenCookies: () => void;
}) {
  const [flow, setFlow] = useState<FlowKey>("create");
  const [flowDone, setFlowDone] = useState(false);
  const [flowBusy, setFlowBusy] = useState(false);
  const [flowNote, setFlowNote] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [lang, setLang] = useState<LangKey>("ts");
  const [copied, setCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const curFlow = FLOWS[flow];

  const runRealPasskeyCheck = async () => {
    if (flowDone) {
      navigate("/demo");
      return;
    }
    setFlowBusy(true);
    setFlowNote(null);
    try {
      if (!window.PublicKeyCredential) {
        throw new Error("Hardware Passkeys require a WebAuthn-capable browser.");
      }
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Lockr", id: location.hostname },
          user: { id: userId, name: "passkey@lockr.app", displayName: "Lockr Passkey" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) throw new Error("Passkey prompt canceled.");
      setFlowNote({ kind: "success", text: `Hardware credential ${cred.id.slice(0, 14)}... verified.` });
      setFlowDone(true);
    } catch (e) {
      setFlowNote({ kind: "error", text: formatReadableError(e, "Passkey verification failed.") });
    } finally {
      setFlowBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(curFlow[lang]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#090a0f] text-[#fafafb]">
      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090a0f]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-5 px-7 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[18px] font-bold tracking-[-0.03em] text-white"
          >
            <BrandMark size={24} />
            Lockr
          </button>

          <nav className="hidden items-center gap-6 text-[14px] font-medium text-[#94a3b8] lg:flex">
            <a href="#capabilities" className="transition-colors hover:text-white">Capabilities</a>
            <a href="#workbench" className="transition-colors hover:text-white">SDK</a>
            <a href="#usecases" className="transition-colors hover:text-white">Use Cases</a>
            <a href="#developers" className="transition-colors hover:text-white">Developers</a>
            <a href="#security" className="transition-colors hover:text-white">Security</a>
            <a href="#pricing" className="transition-colors hover:text-white">Pricing</a>
            <a href="#faq" className="transition-colors hover:text-white">FAQ</a>
            <button type="button" onClick={() => navigate("/docs")} className="cursor-pointer transition-colors hover:text-white">
              Docs
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button variant="ghost" size="sm" onClick={() => navigate("/demo")}>
              Live Demo
            </Button>
            <Button size="sm" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
          </div>
        </div>
      </header>

      {/* Hero + Kinetic Pipeline + Dual Workbench */}
      <div
        className="relative overflow-hidden border-b border-white/[0.08]"
        style={{
          backgroundImage:
            "radial-gradient(880px 440px at 50% -10%, rgba(99, 102, 241, 0.24), transparent 70%)",
        }}
      >
        <section className="mx-auto max-w-[1200px] px-7 pt-20 pb-24 lg:pt-24">
          <div className="mx-auto max-w-[760px] text-center">
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="font-[Plus_Jakarta_Sans] text-[clamp(2.85rem,5.6vw,4.6rem)] font-extrabold leading-[1.03] tracking-[-0.045em] text-white"
            >
              Wallet infrastructure for modern apps.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: EASE }}
              className="mx-auto mt-6 max-w-[560px] text-[18px] leading-[1.6] text-[#94a3b8]"
            >
              Let users create non-custodial wallets and sign anything with TouchID, FaceID, or YubiKey. One SDK, zero seed phrases.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14, ease: EASE }}
              className="mt-9 flex flex-wrap items-center justify-center gap-3"
            >
              <Button size="lg" onClick={() => navigate("/dashboard")}>
                Start Building
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" onClick={() => navigate("/demo")}>
                Try Live Demo
              </Button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease: EASE }}
              className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/[0.08] pt-5 text-[13px] text-[#94a3b8]"
            >
              <span className="text-white/90">Hardware Passkeys</span>
              <span className="text-white/20">/</span>
              <span>Gasless Transactions</span>
              <span className="text-white/20">/</span>
              <span>Scoped Session Keys</span>
              <span className="text-white/20">/</span>
              <span>2-of-N Social Recovery</span>
            </motion.div>
          </div>

          {/* Kinetic Cryptographic SVG Pipeline */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.22, ease: EASE }}
          >
            <HeroPasskeyPipelineSvg />
          </motion.div>

          {/* Interactive Dual Workbench (UI Preview + Live Code) */}
          <motion.div
            id="workbench"
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE }}
            className="mt-14 overflow-hidden rounded-[20px] border border-white/[0.1] bg-[#11131a] shadow-[0_32px_90px_rgba(0,0,0,0.65)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#141722] px-5 py-3">
              <div className="inline-flex gap-1 rounded-[9px] bg-black/30 p-1">
                {(Object.keys(FLOWS) as FlowKey[]).map((k) => {
                  const active = flow === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setFlow(k);
                        setFlowDone(false);
                      }}
                      className={`relative cursor-pointer rounded-[7px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        active ? "text-white" : "text-[#94a3b8] hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="wb-flow-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-[7px] bg-[#6366f1]"
                        />
                      )}
                      <span className="relative z-10">{FLOWS[k].label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex gap-1 rounded-lg bg-black/30 p-1">
                  {(["ts", "gno"] as LangKey[]).map((l) => {
                    const active = lang === l;
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLang(l)}
                        className={`relative cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11.5px] transition-colors ${
                          active ? "text-white" : "text-[#94a3b8] hover:text-white"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="wb-lang-pill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-md bg-white/12"
                          />
                        )}
                        <span className="relative z-10">{l === "ts" ? "TypeScript" : "Contract"}</span>
                      </button>
                    );
                  })}
                </div>
                <Button variant="outline" size="sm" onClick={handleCopy} className="font-mono text-[11.5px]">
                  {copied ? <Check className="h-3.5 w-3.5 text-[#818cf8]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr]">
              <div className="flex items-center justify-center border-b border-white/[0.08] bg-[#0c0e14] p-8 lg:border-r lg:border-b-0">
                <div className="flex min-h-[290px] w-full max-w-[350px] flex-col justify-between rounded-[16px] border border-white/[0.1] bg-[#161923] p-6.5">
                  <div className="flex items-center gap-2 font-[Plus_Jakarta_Sans] text-[14px] font-semibold text-white">
                    <BrandMark size={20} />
                    Your App
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${flow}-${flowDone}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="py-5 text-center"
                    >
                      <div
                        className={`mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl transition-colors ${
                          flowDone
                            ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                            : "bg-[#6366f1]/15 text-[#818cf8] ring-1 ring-[#6366f1]/40"
                        }`}
                      >
                        {flowDone ? <Check className="h-6 w-6" /> : <Fingerprint className="h-6 w-6" />}
                      </div>
                      <h3 className="font-[Plus_Jakarta_Sans] text-[19px] font-bold tracking-[-0.02em] text-white">
                        {flowDone ? curFlow.doneTitle : curFlow.title}
                      </h3>
                      {curFlow.payload && (
                        <div className="mx-auto mt-4 flex items-center justify-between rounded-[10px] border border-white/[0.08] bg-[#0f1118] px-3.5 py-2.5 text-[12.5px]">
                          <span className="text-[#94a3b8]">{curFlow.payload[0]}</span>
                          <strong className="font-mono text-[12px] text-white">{curFlow.payload[1]}</strong>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  <Button
                    disabled={flowBusy}
                    onClick={runRealPasskeyCheck}
                    className={flowDone ? "w-full bg-emerald-600 hover:bg-emerald-500" : "w-full"}
                  >
                    {flowBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {flowBusy ? "Waiting for Passkey..." : flowDone ? `${curFlow.doneCta} →` : curFlow.cta}
                  </Button>
                  {flowNote && (
                    <div
                      role={flowNote.kind === "error" ? "alert" : "status"}
                      className={`mt-2.5 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] ${
                        flowNote.kind === "error"
                          ? "border-red-500/35 bg-red-500/12 text-red-200"
                          : "border-emerald-500/35 bg-emerald-500/12 text-emerald-200"
                      }`}
                    >
                      {flowNote.kind === "error" ? (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{flowNote.text}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between bg-[#0f1118] p-7">
                <div>
                  <div className="mb-4 font-mono text-[12px] text-[#64748b]">
                    {lang === "ts" ? "lockr.ts" : "vault.gno"}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.pre
                      key={`${flow}-${lang}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="overflow-x-auto font-mono text-[13px] leading-[1.75] text-[#e2e8f0]"
                    >
                      {curFlow[lang]}
                    </motion.pre>
                  </AnimatePresence>
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 font-mono text-[12px] text-[#64748b]">
                  <span>npm install @lockr/sdk</span>
                  <button
                    type="button"
                    onClick={() => navigate("/dashboard")}
                    className="cursor-pointer font-sans font-semibold text-[#818cf8] hover:text-white"
                  >
                    Get App ID →
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </section>
      </div>

      {/* Capabilities Grid */}
      <section id="capabilities" className="border-b border-white/[0.08] bg-[#0c0e14] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <div className="max-w-[640px]">
            <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(1.95rem,3.3vw,2.65rem)] font-bold leading-[1.1] tracking-[-0.03em] text-white">
              Everything you need to ship invisible wallets.
            </h2>
            <p className="mt-4 text-[16px] leading-[1.65] text-[#94a3b8]">
              From first-tap onboarding to delegated agent sessions and social recovery, Lockr handles the full wallet lifecycle out of the box.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, desc }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE }}
                className="rounded-2xl border border-white/[0.08] bg-[#11131a] p-6 transition-colors hover:border-[#6366f1]/45"
              >
                <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/12 text-[#a5b4fc]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-[Plus_Jakarta_Sans] text-[17.5px] font-bold tracking-[-0.015em] text-white">
                  {title}
                </h3>
                <p className="mt-2 text-[14px] leading-[1.65] text-[#94a3b8]">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-b border-white/[0.08] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <h2 className="mb-12 max-w-[540px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
            Go live in three steps.
          </h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((s, idx) => (
              <motion.div
                key={s.num}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE }}
                className="rounded-2xl border border-white/[0.08] bg-[#11131a] p-7 transition-colors hover:border-[#6366f1]/40"
              >
                <div className="font-mono text-[13px] font-semibold text-[#818cf8]">{s.num}</div>
                <h3 className="mt-3 font-[Plus_Jakarta_Sans] text-[19px] font-bold tracking-[-0.02em] text-white">
                  {s.title}
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#94a3b8]">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section id="usecases" className="border-b border-white/[0.08] bg-[#0c0e14] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <div className="max-w-[600px]">
            <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
              Flexible enough for whatever you build.
            </h2>
            <p className="mt-3.5 text-[15.5px] leading-[1.6] text-[#94a3b8]">
              Whether you are onboarding everyday consumers or orchestrating autonomous server agents, Lockr adapts to your trust model.
            </p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-6 border-t border-white/[0.08] pt-10 sm:grid-cols-2 lg:grid-cols-4">
            {USE_CASES.map(({ title, desc, example }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.38, delay: idx * 0.06, ease: EASE }}
                className="flex flex-col justify-between gap-5 rounded-2xl border border-white/[0.08] bg-[#11131a] p-6"
              >
                <div>
                  <h3 className="mb-2 font-[Plus_Jakarta_Sans] text-[17.5px] font-bold tracking-[-0.02em] text-white">
                    {title}
                  </h3>
                  <p className="text-[14px] leading-[1.6] text-[#94a3b8]">{desc}</p>
                </div>
                <div className="border-t border-white/[0.08] pt-3.5 font-mono text-[11.5px] leading-[1.55] text-[#a5b4fc]">
                  {example}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Developer Ecosystem */}
      <section id="developers" className="border-b border-white/[0.08] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
                Built for developers and AI agents alike.
              </h2>
              <p className="mt-4 max-w-[520px] text-[15.5px] leading-[1.65] text-[#94a3b8]">
                Every layer of Lockr ships with clean programmatic interfaces: TypeScript SDK, terminal CLI, MCP server for agent workflows, and a full visual Console.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {ECOSYSTEM_TOOLS.map(({ icon: Icon, name, desc }) => (
                  <div key={name} className="rounded-xl border border-white/[0.08] bg-[#11131a] p-5">
                    <div className="mb-2.5 flex items-center gap-2 font-mono text-[13px] font-semibold text-[#a5b4fc]">
                      <Icon className="h-4 w-4" />
                      {name}
                    </div>
                    <p className="text-[13.5px] leading-[1.55] text-[#94a3b8]">{desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0c0e15] shadow-[0_24px_64px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#131724] px-4 py-3 font-mono text-[12px] text-[#94a3b8]">
                <span>terminal · @lockr/cli & @lockr/mcp</span>
                <span className="text-[#818cf8]">TypeScript + Stdio</span>
              </div>
              <pre className="overflow-x-auto p-6 font-mono text-[12.5px] leading-[1.8] text-[#e2e8f0]">
{`$ npm install @lockr/sdk

$ npx @lockr/cli account alex
  handle    alex.gno
  signer    Hardware Passkey (P-256)
  sessions  1 active · cap 5.00 GNOT
  guardians 2 configured (2-of-2 timelock)

$ npx @lockr/mcp
  ready     7 wallet & policy tools exposed`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="border-b border-white/[0.08] bg-[#0c0e14] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-[520px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
              Security built into every layer.
            </h2>
            <button
              type="button"
              onClick={() => navigate("/security")}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-semibold text-[#818cf8] hover:text-white"
            >
              Read security architecture
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
            <SecurityShieldSvg />

            <div className="grid grid-cols-1 gap-4">
              {[
                {
                  title: "Hardware-bound keys",
                  desc: "Private keys never leave the user's Secure Enclave or hardware authenticator. Every signature is verified against origin and replay counters.",
                },
                {
                  title: "Zero exposed secrets",
                  desc: "Console sessions use HttpOnly cookies and server API secrets are stored exclusively as one-way cryptographic hashes.",
                },
                {
                  title: "Audit-ready controls",
                  desc: "Every credential rotation, session allowance, guardian change, and policy update is recorded in an immutable audit trail.",
                },
              ].map(({ title, desc }, idx) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, x: 14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE }}
                  className="rounded-2xl border border-white/[0.08] bg-[#11131a] p-6 transition-colors hover:border-[#6366f1]/40"
                >
                  <h3 className="font-[Plus_Jakarta_Sans] text-[17.5px] font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-[14px] leading-[1.6] text-[#94a3b8]">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b border-white/[0.08] py-24">
        <div className="mx-auto max-w-[1200px] px-7">
          <h2 className="mb-12 max-w-[560px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
            Open-source protocol, deployable anywhere.
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {PLANS.map((p, idx) => (
              <motion.div
                key={p.name}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE }}
                className={`flex flex-col justify-between gap-6 rounded-2xl border p-6 transition-colors ${
                  p.featured
                    ? "border-[#6366f1] bg-[#141726] shadow-[0_24px_64px_rgba(99,102,241,0.14)]"
                    : "border-white/[0.08] bg-[#11131a] hover:border-white/20"
                }`}
              >
                <div>
                  <div className="font-[Plus_Jakarta_Sans] text-[16px] font-bold text-white">{p.name}</div>
                  <div className="mt-2.5 font-[Plus_Jakarta_Sans] text-[32px] font-extrabold tracking-[-0.03em] text-white">
                    {p.price}
                    {p.suffix && <span className="text-[14px] font-medium text-[#94a3b8]">{p.suffix}</span>}
                  </div>
                  <div className="text-[13px] text-[#94a3b8]">{p.cap}</div>
                  <ul className="mt-4 grid gap-2 border-t border-white/[0.08] pt-4 text-[13px] text-[#cbd5e1]">
                    {p.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </div>
                <Button
                  variant={p.featured ? "default" : "outline"}
                  onClick={() => navigate(p.cta === "Try Live Demo" ? "/demo" : "/dashboard")}
                  className="w-full"
                >
                  {p.cta}
                </Button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-b border-white/[0.08] bg-[#0c0e14] py-24">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-7 lg:grid-cols-[0.75fr_1.25fr]">
          <div>
            <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.45rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
              Frequently asked questions.
            </h2>
          </div>

          <div className="border-t border-white/[0.08]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="border-b border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left font-[Plus_Jakarta_Sans] text-[16px] font-semibold text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#94a3b8] transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-[#818cf8]" : ""
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-[14.5px] leading-[1.65] text-[#94a3b8]">{item.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section
        className="border-b border-white/[0.08]"
        style={{
          backgroundImage:
            "radial-gradient(640px 260px at 50% 100%, rgba(99, 102, 241, 0.22), transparent 70%)",
        }}
      >
        <div className="mx-auto flex max-w-[1200px] flex-col items-center px-7 py-24 text-center">
          <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(2rem,3.5vw,2.75rem)] font-bold tracking-[-0.035em] text-white">
            Ship passkey wallets in minutes.
          </h2>
          <p className="mt-3 max-w-[480px] text-[15.5px] text-[#94a3b8]">
            Create your first app in the Console or test a live hardware Passkey flow in the interactive sandbox.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => navigate("/dashboard")}>
              Open Dashboard
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate("/demo")}>
              Try Demo
            </Button>
          </div>
        </div>
      </section>

      {/* 4-Column SaaS Footer */}
      <footer className="bg-[#090a0f] text-[#94a3b8]">
        <div className="mx-auto max-w-[1200px] px-7 py-14">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <div className="inline-flex items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[17px] font-bold text-white">
                <BrandMark size={22} />
                Lockr
              </div>
              <p className="mt-3 text-[13px] leading-[1.6] text-[#64748b]">
                Wallet and passkey signing infrastructure for developers.
              </p>
            </div>

            <div>
              <div className="font-[Plus_Jakarta_Sans] text-[13.5px] font-semibold text-white">Product</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><a href="#capabilities" className="hover:text-white">Capabilities</a></li>
                <li><a href="#workbench" className="hover:text-white">SDK</a></li>
                <li><a href="#usecases" className="hover:text-white">Use Cases</a></li>
                <li><a href="#pricing" className="hover:text-white">Pricing</a></li>
              </ul>
            </div>

            <div>
              <div className="font-[Plus_Jakarta_Sans] text-[13.5px] font-semibold text-white">Developers</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><button type="button" onClick={() => navigate("/docs")} className="cursor-pointer hover:text-white">Documentation</button></li>
                <li><button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-white">Developer Console</button></li>
                <li><button type="button" onClick={() => navigate("/demo")} className="cursor-pointer hover:text-white">Live Demo</button></li>
                <li><button type="button" onClick={() => navigate("/security")} className="cursor-pointer hover:text-white">Security</button></li>
              </ul>
            </div>

            <div>
              <div className="font-[Plus_Jakarta_Sans] text-[13.5px] font-semibold text-white">Legal</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><button type="button" onClick={() => navigate("/terms")} className="cursor-pointer hover:text-white">Terms of Service</button></li>
                <li><button type="button" onClick={() => navigate("/privacy")} className="cursor-pointer hover:text-white">Privacy Policy</button></li>
                <li><button type="button" onClick={() => navigate("/cookies")} className="cursor-pointer hover:text-white">Cookie Policy</button></li>
                <li><button type="button" onClick={() => navigate("/security")} className="cursor-pointer hover:text-white">Security</button></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6 text-[12.5px] text-[#64748b]">
            <span>© 2026 Lockr. All rights reserved.</span>
            <button
              type="button"
              onClick={onOpenCookies}
              className="cursor-pointer hover:text-white"
            >
              Cookie Preferences
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
