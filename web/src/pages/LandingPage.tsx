import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Fingerprint, Check, Copy, ArrowRight, ChevronDown } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

type FlowKey = "create" | "sign";
type LangKey = "ts" | "gno";

const EASE = [0.22, 1, 0.36, 1] as const;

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
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({
  appId: "sig_live_acme01",
  loginMethods: ["passkey", "email", "wallet"],
  embeddedWallets: { createOnLogin: "all-users" },
});

const { user, wallets } = await signet.loginWithHandle("alex");`,
    gno: `import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/p256"

pk, ok := p256.ParsePubKey(rawPubBytes)
comb, ok := p256.BuildCombTable(pk.X, pk.Y)`,
  },
  sign: {
    label: "Sign Request",
    title: "Approve signature",
    cta: "Sign with TouchID",
    doneTitle: "Signature verified",
    doneCta: "Open Live Demo",
    payload: ["Request", "Sign payload"],
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({ appId: "sig_live_acme01" });

const payload = await signet.prepareTransfer({
  handle: "alex",
  to: recipient,
  amountUgnot: 500_000,
});`,
    gno: `import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn"

parsed, err := webauthn.VerifyP256Assertion(
    nil, nil, userKey, assertion, opts,
)`,
  },
};

const STEPS = [
  {
    num: "01",
    title: "Create an app",
    desc: "Configure login methods, modal branding, and wallet policies in the Console to get your App ID.",
  },
  {
    num: "02",
    title: "Install the SDK",
    desc: "Initialize Signet in your frontend or backend with a few lines of TypeScript.",
  },
  {
    num: "03",
    title: "Users create & sign",
    desc: "Users spin up a hardware-backed wallet with TouchID or FaceID and sign any action your app needs.",
  },
];

const USE_CASES = [
  {
    title: "Consumer Apps",
    desc: "Replace browser extensions and seed phrases with native biometric sign-in.",
  },
  {
    title: "Fintech & Payments",
    desc: "Embed non-custodial wallets inside checkout, payouts, and treasury flows.",
  },
  {
    title: "Games & Social",
    desc: "Onboard mainstream players in seconds with zero external wallet installs.",
  },
  {
    title: "AI Agents & Backends",
    desc: "Provision server wallets with strict policy guardrails and instant revocation.",
  },
];

const PLANS = [
  {
    name: "Developer",
    price: "$0",
    suffix: "/mo",
    cap: "Up to 499 MAUs",
    cta: "Start Free",
    featured: false,
    items: [
      "Embedded passkey wallets",
      "50,000 monthly signatures",
      "Developer Console",
      "Self-hosted SDK",
    ],
  },
  {
    name: "Core",
    price: "$299",
    suffix: "/mo",
    cap: "Up to 2,499 MAUs",
    cta: "Get Started",
    featured: true,
    items: [
      "Custom modal branding",
      "Policy controls",
      "Server API keys",
      "Webhooks & analytics",
    ],
  },
  {
    name: "Scale",
    price: "$499",
    suffix: "/mo",
    cap: "Up to 9,999 MAUs",
    cta: "Choose Scale",
    featured: false,
    items: [
      "Higher signature limits",
      "Team roles & permissions",
      "Audit log retention",
      "Priority support",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    suffix: "",
    cap: "10,000+ MAUs",
    cta: "Contact Sales",
    featured: false,
    items: [
      "Volume MAU pricing",
      "Dedicated SLA",
      "Enterprise SSO / SAML",
      "Custom deployment",
    ],
  },
];

const FAQS = [
  {
    q: "Do my users need a browser extension or seed phrase?",
    a: "No. Users sign in with TouchID, FaceID, Windows Hello, or email, and their wallet is created automatically inside your app.",
  },
  {
    q: "Is Signet custodial or non-custodial?",
    a: "Non-custodial. End-user private keys remain inside their own device hardware authenticator. Signet never sees or stores user private keys.",
  },
  {
    q: "Can I self-host Signet instead of using the hosted cloud?",
    a: "Yes. Start on Signet Cloud for instant setup, or install the open-source @signet/sdk and deploy on your own infrastructure anytime.",
  },
  {
    q: "What happens if a user loses their phone or laptop?",
    a: "Passkeys sync via Apple iCloud Keychain, Google Password Manager, or 1Password. Apps can also enable guardian recovery to rotate a wallet to a new device.",
  },
  {
    q: "How is Monthly Active User (MAU) pricing calculated?",
    a: "An MAU is any unique user who authenticates or signs at least once within a 30-day cycle. Your first 499 MAUs are free every month.",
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
  const [lang, setLang] = useState<LangKey>("ts");
  const [copied, setCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const curFlow = FLOWS[flow];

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
    <div className="min-h-screen bg-[#090a0f] text-[#fafafb]">
      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090a0f]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-5 px-7 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[18px] font-bold tracking-[-0.03em] text-white"
          >
            <BrandMark size={24} />
            Signet
          </button>

          <nav className="hidden items-center gap-7 text-[14px] font-medium text-[#94a3b8] md:flex">
            <a href="#workbench" className="transition-colors hover:text-white">SDK</a>
            <a href="#usecases" className="transition-colors hover:text-white">Use Cases</a>
            <a href="#security" className="transition-colors hover:text-white">Security</a>
            <a href="#pricing" className="transition-colors hover:text-white">Pricing</a>
            <a href="#faq" className="transition-colors hover:text-white">FAQ</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-lg px-3.5 py-2 text-[13.5px] font-semibold text-[#cbd5e1] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Live Demo
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="cursor-pointer rounded-lg bg-[#6366f1] px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#5558e6]"
            >
              Dashboard
            </button>
          </div>
        </div>
      </header>

      {/* Centered Linear/Resend-Style Hero */}
      <div
        className="relative overflow-hidden border-b border-white/[0.08]"
        style={{
          backgroundImage:
            "radial-gradient(800px 420px at 50% -10%, rgba(99, 102, 241, 0.22), transparent 70%)",
        }}
      >
        <section className="mx-auto max-w-[1160px] px-7 pt-20 pb-22 lg:pt-26">
          <div className="mx-auto max-w-[740px] text-center">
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
              className="mx-auto mt-6 max-w-[520px] text-[18px] leading-[1.6] text-[#94a3b8]"
            >
              Let users create wallets and sign anything with a passkey. One SDK, zero seed phrases.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15, ease: EASE }}
              className="mt-9 flex flex-wrap items-center justify-center gap-3"
            >
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate("/dashboard")}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#6366f1] px-6 py-3.5 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#5558e6]"
              >
                Start Building
                <ArrowRight className="h-4 w-4" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate("/demo")}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-white/[0.14] bg-white/[0.03] px-6 py-3.5 text-[14.5px] font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/[0.06]"
              >
                Try Live Demo
              </motion.button>
            </motion.div>
          </div>

          {/* Full-Width Interactive Dual Workbench (UI Preview + Live Code) */}
          <motion.div
            id="workbench"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.22, ease: EASE }}
            className="mt-16 overflow-hidden rounded-[20px] border border-white/[0.1] bg-[#11131a] shadow-[0_32px_90px_rgba(0,0,0,0.65)]"
          >
            {/* Workbench Header Bar */}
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
                        <span className="relative z-10">{l === "ts" ? "TypeScript" : "Gno"}</span>
                      </button>
                    );
                  })}
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={handleCopy}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 py-1.5 font-mono text-[11.5px] text-[#cbd5e1] hover:border-white/30"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#818cf8]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </motion.button>
              </div>
            </div>

            {/* Split Stage: Interactive Modal Left | Code Right */}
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

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => (flowDone ? navigate("/demo") : setFlowDone(true))}
                    className={`w-full cursor-pointer rounded-[10px] py-3 text-[13.5px] font-semibold text-white transition-colors ${
                      flowDone
                        ? "bg-emerald-600 hover:bg-emerald-500"
                        : "bg-[#6366f1] hover:bg-[#5558e6]"
                    }`}
                  >
                    {flowDone ? `${curFlow.doneCta} →` : curFlow.cta}
                  </motion.button>
                </div>
              </div>

              <div className="flex flex-col justify-between bg-[#0f1118] p-7">
                <div>
                  <div className="mb-4 font-mono text-[12px] text-[#64748b]">
                    {lang === "ts" ? "signet.ts" : "realm.gno"}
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
                  <span>npm install @signet/sdk</span>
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

      {/* How It Works */}
      <section className="border-b border-white/[0.08] py-22">
        <div className="mx-auto max-w-[1160px] px-7">
          <h2 className="mb-12 max-w-[520px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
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
                whileHover={{ y: -4 }}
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
      <section id="usecases" className="border-b border-white/[0.08] bg-[#0c0e14] py-22">
        <div className="mx-auto max-w-[1160px] px-7">
          <h2 className="mb-12 max-w-[560px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
            Flexible enough for whatever you build.
          </h2>
          <div className="grid grid-cols-1 gap-10 border-t border-white/[0.08] pt-10 sm:grid-cols-2 lg:grid-cols-4">
            {USE_CASES.map(({ title, desc }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.38, delay: idx * 0.06, ease: EASE }}
              >
                <h3 className="mb-2 font-[Plus_Jakarta_Sans] text-[17.5px] font-bold tracking-[-0.02em] text-white">
                  {title}
                </h3>
                <p className="text-[14px] leading-[1.6] text-[#94a3b8]">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="border-b border-white/[0.08] py-22">
        <div className="mx-auto max-w-[1160px] px-7">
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

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                title: "Hardware-bound keys",
                desc: "Private keys never leave the user's Secure Enclave or hardware authenticator.",
              },
              {
                title: "Zero exposed secrets",
                desc: "Console sessions use HttpOnly cookies and API secrets are stored exclusively as one-way hashes.",
              },
              {
                title: "Audit-ready controls",
                desc: "Every credential rotation, app change, and policy update is tracked in an immutable audit log.",
              },
            ].map(({ title, desc }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE }}
                whileHover={{ y: -4 }}
                className="rounded-2xl border border-white/[0.08] bg-[#11131a] p-7 transition-colors hover:border-[#6366f1]/40"
              >
                <h3 className="font-[Plus_Jakarta_Sans] text-[18px] font-bold text-white">{title}</h3>
                <p className="mt-2.5 text-[14px] leading-[1.6] text-[#94a3b8]">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b border-white/[0.08] bg-[#0c0e14] py-22">
        <div className="mx-auto max-w-[1160px] px-7">
          <h2 className="mb-12 max-w-[560px] font-[Plus_Jakarta_Sans] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-white">
            Simple pricing that scales with your users.
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p, idx) => (
              <motion.div
                key={p.name}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE }}
                whileHover={{ y: -4 }}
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
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigate("/dashboard")}
                  className={`w-full cursor-pointer rounded-[10px] py-2.5 text-[13.5px] font-semibold transition-colors ${
                    p.featured
                      ? "bg-[#6366f1] text-white hover:bg-[#5558e6]"
                      : "border border-white/[0.14] bg-white/[0.03] text-white hover:border-white/30"
                  }`}
                >
                  {p.cta}
                </motion.button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-b border-white/[0.08] py-22">
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-10 px-7 lg:grid-cols-[0.75fr_1.25fr]">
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
            "radial-gradient(600px 260px at 50% 100%, rgba(99, 102, 241, 0.2), transparent 70%)",
        }}
      >
        <div className="mx-auto flex max-w-[1160px] flex-col items-center px-7 py-22 text-center">
          <h2 className="font-[Plus_Jakarta_Sans] text-[clamp(2rem,3.5vw,2.75rem)] font-bold tracking-[-0.035em] text-white">
            Ship passkey wallets in minutes.
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="cursor-pointer rounded-[10px] bg-[#6366f1] px-6 py-3.5 text-[14.5px] font-semibold text-white hover:bg-[#5558e6]"
            >
              Open Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-[10px] border border-white/[0.14] bg-white/[0.03] px-6 py-3.5 text-[14.5px] font-semibold text-white hover:border-white/30"
            >
              Try Demo
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column SaaS Footer */}
      <footer className="bg-[#090a0f] text-[#94a3b8]">
        <div className="mx-auto max-w-[1160px] px-7 py-14">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <div className="inline-flex items-center gap-2.5 font-[Plus_Jakarta_Sans] text-[17px] font-bold text-white">
                <BrandMark size={22} />
                Signet
              </div>
              <p className="mt-3 text-[13px] leading-[1.6] text-[#64748b]">
                Wallet and passkey signing infrastructure for developers.
              </p>
            </div>

            <div>
              <div className="font-[Plus_Jakarta_Sans] text-[13.5px] font-semibold text-white">Product</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><a href="#workbench" className="hover:text-white">SDK</a></li>
                <li><a href="#usecases" className="hover:text-white">Use Cases</a></li>
                <li><a href="#pricing" className="hover:text-white">Pricing</a></li>
                <li><a href="#faq" className="hover:text-white">FAQ</a></li>
              </ul>
            </div>

            <div>
              <div className="font-[Plus_Jakarta_Sans] text-[13.5px] font-semibold text-white">Developers</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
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
            <span>© 2026 Signet. All rights reserved.</span>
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
