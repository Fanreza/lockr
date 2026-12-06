import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Fingerprint, Check, Copy, ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

type FlowKey = "login" | "tx" | "session";
type FeatKey = "auth" | "sessions" | "batch" | "recovery";
type LangKey = "ts" | "gno";

const FLOWS: Record<
  FlowKey,
  {
    label: string;
    app: string;
    meta: string;
    title: string;
    sub: string;
    cta: string;
    doneTitle: string;
    doneSub: string;
    doneCta: string;
    summary?: [string, string];
  }
> = {
  login: {
    label: "Sign In",
    app: "Acme App",
    meta: "Passkey",
    title: "Sign in with Passkey",
    sub: "Create a wallet instantly with your device biometrics.",
    cta: "Continue with TouchID",
    doneTitle: "Wallet ready",
    doneSub: "Signed in as alex.gno with zero seed phrases.",
    doneCta: "Open Full Wallet Demo",
  },
  tx: {
    label: "Approve Tx",
    app: "Acme Pay",
    meta: "Batch transfer",
    title: "Confirm transfer",
    sub: "Approve multiple payouts in a single biometric tap.",
    cta: "Confirm with TouchID",
    doneTitle: "Transfer confirmed",
    doneSub: "Completed in one tap.",
    doneCta: "Try in Live Demo",
    summary: ["Total amount", "2.50 GNOT"],
  },
  session: {
    label: "Session Key",
    app: "Arena Game",
    meta: "1-click session",
    title: "Enable 1-click play",
    sub: "Set a spend limit once and play without popups.",
    cta: "Authorize Session",
    doneTitle: "Session active",
    doneSub: "1-click actions enabled up to 5.00 GNOT.",
    doneCta: "Test Sessions in Demo",
    summary: ["Spend limit", "5.00 GNOT · 24h"],
  },
};

const FEATURES: Array<{ key: FeatKey; num: string; title: string; desc: string }> = [
  {
    key: "auth",
    num: "01",
    title: "Passkey Login",
    desc: "Onboard users with TouchID, FaceID, or Windows Hello and create a wallet automatically.",
  },
  {
    key: "sessions",
    num: "02",
    title: "1-Click Sessions",
    desc: "Approve a spending cap once so games and AI agents can transact with zero popups.",
  },
  {
    key: "batch",
    num: "03",
    title: "Batch Transactions",
    desc: "Send to multiple recipients or chain actions in a single biometric confirmation.",
  },
  {
    key: "recovery",
    num: "04",
    title: "Social Recovery",
    desc: "Let trusted guardians restore access to a new device if a user loses their phone.",
  },
];

const CODE: Record<FeatKey, Record<LangKey, string>> = {
  auth: {
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({
  appId: "sig_live_acme01",
  loginMethods: ["passkey", "email", "wallet"],
  embeddedWallets: { createOnLogin: "all-users" },
});

const { user, wallets } = await signet.loginWithHandle("alex");`,
    gno: `import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn"

// Verify a user's passkey login directly in your app contract
parsed, err := webauthn.VerifyP256Assertion(
    nil, nil, userKey, assertion, webauthn.VerifyOptions{
        ExpectedRPID:      "app.example.com",
        ExpectedOrigin:    "https://app.example.com",
        ExpectedChallenge: challenge,
        RequireUV:         true,
    },
)`,
  },
  sessions: {
    ts: `import { SignetServerClient, createPolicy } from "@signet/sdk";

const signet = new SignetServerClient({
  appId: "sig_live_acme01",
  appSecret: process.env.SIGNET_APP_SECRET!,
});

const policy = signet.attachPolicy(createPolicy({
  name: "Game Session Cap",
  maxPerTxUgnot: 500_000,
  maxSessionAllowanceUgnot: 5_000_000,
}));`,
    gno: `// Enable a capped session key once
vault.AddSessionKey(
    cross, "alex", "game-session-1",
    sessionKey, 5_000_000, expiryHeight,
    authData, clientData, sig,
)

// Every in-game or agent action runs silently
vault.ExecuteSessionTransfer(
    cross, "alex", "game-session-1",
    recipient, 100_000, sessionSig,
)`,
  },
  batch: {
    ts: `import { SignetClient } from "@signet/sdk";

const signet = new SignetClient();

// Bundle multiple payouts into one TouchID confirmation
const challenge = await signet.computeBatchTransferChallenge(
  "alex",
  "g1abc...,g1def...",
  "250000,250000",
);`,
    gno: `// Execute multiple transfers in a single confirmation
vault.ExecuteBatchTransfer(
    cross, "alex",
    "g1abc...,g1def...",
    "250000,250000",
    authData, clientData, sig,
)`,
  },
  recovery: {
    ts: `import { SignetClient } from "@signet/sdk";

const signet = new SignetClient();

// Assign trusted guardians to recover a lost device
const challenge = await signet.computeGuardiansChallenge(
  "alex",
  "g1guardian1...,g1guardian2...",
);`,
    gno: `// Guardians approve moving the wallet to a new passkey
vault.ApproveRecovery(cross, "alex", newPasskey, -7)

// Finalize recovery after the safety delay
vault.ExecuteRecovery(cross, "alex")`,
  },
};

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
      "Developer Console access",
      "Open-source self-hosting",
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
      "Custom login modal branding",
      "Policy Engine guardrails",
      "Server & Agent Wallets",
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
      "Gas sponsorship & paymaster",
      "Multi-guardian recovery",
      "Role-based team access",
      "Priority engineering support",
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
      "Dedicated SLA & uptime",
      "Enterprise SSO / SAML",
      "Custom deployment support",
    ],
  },
];

export function LandingPage({ navigate }: { navigate: (path: string) => void }) {
  const [flow, setFlow] = useState<FlowKey>("login");
  const [flowDone, setFlowDone] = useState(false);
  const [feat, setFeat] = useState<FeatKey>("auth");
  const [lang, setLang] = useState<LangKey>("ts");
  const [copied, setCopied] = useState(false);

  const curFlow = FLOWS[flow];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CODE[feat][lang]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#0c0d10]">
      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-[#eaeae6] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-5 px-7 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2.5 font-[Space_Grotesk] text-[18px] font-bold tracking-[-0.03em] text-[#0c0d10] cursor-pointer"
          >
            <BrandMark size={24} />
            Signet
          </button>

          <nav className="hidden items-center gap-7 text-[14px] font-medium text-[#4b5260] md:flex">
            <a href="#platform" className="transition-colors hover:text-[#0c0d10]">Products</a>
            <a href="#usecases" className="transition-colors hover:text-[#0c0d10]">Use Cases</a>
            <a href="#pricing" className="transition-colors hover:text-[#0c0d10]">Pricing</a>
            <button type="button" onClick={() => navigate("/demo")} className="cursor-pointer transition-colors hover:text-[#0c0d10]">
              Demo
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-lg px-3.5 py-2 text-[13.5px] font-semibold text-[#0c0d10] transition-colors hover:bg-[#f8f8f6]"
            >
              Try Demo
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="cursor-pointer rounded-lg bg-[#0c0d10] px-4 py-2 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Open Dashboard
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <div
        className="border-b border-[#eaeae6]"
        style={{
          background:
            "radial-gradient(900px 420px at 78% 18%, rgba(15, 118, 110, 0.06), transparent 70%), #ffffff",
        }}
      >
        <section className="mx-auto grid max-w-[1120px] grid-cols-1 items-center gap-12 px-7 py-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:py-22">
          <div>
            <h1 className="font-[Space_Grotesk] text-[clamp(2.75rem,5vw,4.1rem)] font-bold leading-[1.02] tracking-[-0.04em] text-[#0c0d10]">
              Embedded passkey wallets, ready to ship.
            </h1>
            <p className="mt-5 max-w-[460px] text-[17.5px] leading-[1.55] text-[#4b5260]">
              Give your users TouchID and FaceID login, instant wallets, 1-click sessions, and account recovery with one SDK.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[9px] bg-[#0c0d10] px-5 py-3 text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate("/demo")}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[9px] border border-[#d6d6d0] bg-white px-5 py-3 text-[14px] font-semibold text-[#0c0d10] transition-colors hover:border-[#0c0d10]"
              >
                Try Live Demo
              </button>
            </div>
            <div className="mt-10 flex flex-wrap gap-5 text-[13px] font-medium text-[#7d8594]">
              <span>Hosted Cloud or Self-Hosted</span>
              <span>5-minute setup</span>
              <span>Non-custodial</span>
            </div>
          </div>

          {/* Interactive Privy-Style Preview */}
          <div className="rounded-[20px] border border-[#eaeae6] bg-[#f8f8f6] p-4.5 shadow-[0_24px_64px_rgba(12,13,16,0.08),0_2px_6px_rgba(12,13,16,0.04)]">
            <div className="mb-3.5 flex items-center justify-between px-1">
              <div className="inline-flex gap-0.5 rounded-[9px] bg-[#ecece7] p-0.5">
                {(Object.keys(FLOWS) as FlowKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setFlow(k);
                      setFlowDone(false);
                    }}
                    className={`cursor-pointer rounded-[7px] px-3 py-1.5 text-[12.5px] font-semibold transition-all ${
                      flow === k
                        ? "bg-white text-[#0c0d10] shadow-[0_1px_3px_rgba(12,13,16,0.08)]"
                        : "text-[#4b5260] hover:text-[#0c0d10]"
                    }`}
                  >
                    {FLOWS[k].label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11.5px] text-[#7d8594]">app.example.com</span>
            </div>

            <div className="flex min-h-[320px] flex-col justify-between rounded-[15px] border border-[#eaeae6] bg-white p-7">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-[Space_Grotesk] text-[14.5px] font-semibold">
                  <BrandMark size={22} />
                  {curFlow.app}
                </span>
                <span className="font-mono text-[11.5px] text-[#7d8594]">{curFlow.meta}</span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${flow}-${flowDone}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="py-4 text-center"
                >
                  <div
                    className={`mx-auto mb-3.5 grid h-14 w-14 place-items-center rounded-2xl transition-colors ${
                      flowDone ? "bg-[#0f766e] text-white" : "bg-[#0e1015] text-[#5eead4]"
                    }`}
                  >
                    {flowDone ? <Check className="h-6 w-6" /> : <Fingerprint className="h-6 w-6" />}
                  </div>
                  <h3 className="font-[Space_Grotesk] text-[20px] font-semibold tracking-[-0.02em]">
                    {flowDone ? curFlow.doneTitle : curFlow.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] text-[#4b5260]">
                    {flowDone ? curFlow.doneSub : curFlow.sub}
                  </p>
                  {curFlow.summary && (
                    <div className="mx-auto mt-3.5 flex max-w-[320px] items-center justify-between rounded-[10px] border border-[#eaeae6] bg-[#f8f8f6] px-3.5 py-2.5 text-[13px]">
                      <span className="text-[#4b5260]">{curFlow.summary[0]}</span>
                      <strong className="font-mono text-[12.5px] text-[#0c0d10]">{curFlow.summary[1]}</strong>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <div>
                <button
                  type="button"
                  onClick={() => (flowDone ? navigate("/demo") : setFlowDone(true))}
                  className={`w-full cursor-pointer rounded-[10px] py-3 text-[14px] font-semibold text-white transition-all hover:opacity-90 ${
                    flowDone ? "bg-[#0f766e]" : "bg-[#0c0d10]"
                  }`}
                >
                  {flowDone ? `${curFlow.doneCta} →` : curFlow.cta}
                </button>
                <div className="mt-3 text-center text-[11.5px] text-[#7d8594]">Protected by Signet</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Interactive SDK Split */}
      <section id="platform" className="border-b border-[#eaeae6] bg-[#f8f8f6] py-20">
        <div className="mx-auto max-w-[1120px] px-7">
          <h2 className="mb-9 max-w-[560px] font-[Space_Grotesk] text-[clamp(1.85rem,3vw,2.35rem)] font-bold leading-[1.12] tracking-[-0.03em]">
            One SDK from biometric sign-in to on-chain execution.
          </h2>

          <div className="grid grid-cols-1 items-start gap-11 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="border-t border-[#eaeae6]">
              {FEATURES.map((item) => {
                const active = feat === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFeat(item.key)}
                    className={`w-full cursor-pointer border-b border-[#eaeae6] px-3.5 py-5 text-left transition-colors ${
                      active ? "bg-white" : "hover:bg-black/[0.02]"
                    }`}
                  >
                    <h3
                      className={`flex items-center justify-between font-[Space_Grotesk] text-[17px] font-semibold ${
                        active ? "text-[#0c0d10]" : "text-[#4b5260]"
                      }`}
                    >
                      {item.title}
                      <span className="font-mono text-[12px] text-[#7d8594]">{item.num}</span>
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-[1.5] text-[#4b5260]">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-[14px] border border-[#252a36] bg-[#0e1015] shadow-[0_24px_64px_rgba(12,13,16,0.08)]">
              <div className="flex items-center justify-between border-b border-[#252a36] px-4 py-3">
                <div className="flex gap-1">
                  {(["ts", "gno"] as LangKey[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLang(l)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors ${
                        lang === l ? "bg-white/10 text-white" : "text-[#8b94a6] hover:text-white"
                      }`}
                    >
                      {l === "ts" ? "TypeScript" : "Gno"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#2e3444] px-2.5 py-1 font-mono text-[11.5px] text-[#d6dce6] hover:border-[#5b6478]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#5eead4]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="min-h-[290px] overflow-x-auto p-5.5 font-mono text-[12.5px] leading-[1.7] text-[#e6ebf2]">
                {CODE[feat][lang]}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section id="usecases" className="border-b border-[#eaeae6] py-20">
        <div className="mx-auto max-w-[1120px] px-7">
          <h2 className="mb-9 max-w-[560px] font-[Space_Grotesk] text-[clamp(1.85rem,3vw,2.35rem)] font-bold leading-[1.12] tracking-[-0.03em]">
            Built for apps users actually want to sign into.
          </h2>
          <div className="grid grid-cols-1 gap-9 border-t border-[#eaeae6] pt-8 md:grid-cols-3">
            <div>
              <h3 className="mb-2 font-[Space_Grotesk] text-[19px] font-semibold tracking-[-0.02em]">Consumer Apps</h3>
              <p className="text-[14.5px] leading-[1.6] text-[#4b5260]">
                Replace browser extensions and 12-word seed phrases with a native biometric prompt that works across iOS, macOS, Windows, and Android.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-[Space_Grotesk] text-[19px] font-semibold tracking-[-0.02em]">On-Chain Games</h3>
              <p className="text-[14.5px] leading-[1.6] text-[#4b5260]">
                Approve a capped session key once at login. Every turn, trade, or mint executes silently without interrupting gameplay.
              </p>
            </div>
            <div>
              <h3 className="mb-2 font-[Space_Grotesk] text-[19px] font-semibold tracking-[-0.02em]">Autonomous Agents</h3>
              <p className="text-[14.5px] leading-[1.6] text-[#4b5260]">
                Provision programmable agent wallets with strict per-session balance limits, recipient rules, and instant owner revocation.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights */}
      <section className="mx-auto grid max-w-[1120px] grid-cols-1 gap-8 border-b border-[#eaeae6] px-7 py-14 md:grid-cols-3">
        <div>
          <div className="font-[Space_Grotesk] text-[32px] font-bold tracking-[-0.03em]">5 minutes</div>
          <p className="mt-1.5 text-[14px] text-[#4b5260]">From install to working biometric login and embedded wallets in your app.</p>
        </div>
        <div>
          <div className="font-[Space_Grotesk] text-[32px] font-bold tracking-[-0.03em]">All-in-one</div>
          <p className="mt-1.5 text-[14px] text-[#4b5260]">Passkey auth, batching, session keys, policy engine, and social recovery out of the box.</p>
        </div>
        <div>
          <div className="font-[Space_Grotesk] text-[32px] font-bold tracking-[-0.03em]">Non-custodial</div>
          <p className="mt-1.5 text-[14px] text-[#4b5260]">Users own their keys on their own devices with zero seed phrases to manage.</p>
        </div>
      </section>

      {/* SaaS Pricing + Self-Hosted */}
      <section id="pricing" className="border-b border-[#eaeae6] bg-[#f8f8f6] py-20">
        <div className="mx-auto max-w-[1120px] px-7">
          <h2 className="mb-9 max-w-[600px] font-[Space_Grotesk] text-[clamp(1.85rem,3vw,2.35rem)] font-bold leading-[1.12] tracking-[-0.03em]">
            Start free. Scale on hosted cloud or self-host anytime.
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className={`flex flex-col justify-between gap-5 rounded-[14px] border bg-white p-6 ${
                  p.featured
                    ? "border-[#0c0d10] shadow-[0_24px_64px_rgba(12,13,16,0.08)]"
                    : "border-[#eaeae6]"
                }`}
              >
                <div>
                  <div className="font-[Space_Grotesk] text-[16px] font-semibold">{p.name}</div>
                  <div className="mt-2.5 font-[Space_Grotesk] text-[32px] font-bold tracking-[-0.03em]">
                    {p.price}
                    {p.suffix && <span className="text-[14px] font-medium text-[#7d8594]">{p.suffix}</span>}
                  </div>
                  <div className="text-[13px] text-[#4b5260]">{p.cap}</div>
                  <ul className="mt-4 grid gap-2 border-t border-[#eaeae6] pt-3.5 text-[13px] text-[#4b5260]">
                    {p.items.map((it) => (
                      <li key={it} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f766e]" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className={`w-full cursor-pointer rounded-[9px] py-2.5 text-[13.5px] font-semibold transition-all ${
                    p.featured
                      ? "bg-[#0c0d10] text-white hover:opacity-90"
                      : "border border-[#d6d6d0] bg-white text-[#0c0d10] hover:border-[#0c0d10]"
                  }`}
                >
                  {p.cta}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-6 text-[13.5px] text-[#4b5260]">
            Want full infrastructure ownership? Install <strong className="font-semibold text-[#0c0d10]">@signet/sdk</strong> and self-host the open-source stack with zero vendor lock-in.
          </p>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-6 px-7 py-20">
        <h2 className="font-[Space_Grotesk] text-[clamp(1.75rem,3vw,2.3rem)] font-bold tracking-[-0.03em]">
          Launch passkey wallets in your app today.
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="cursor-pointer rounded-[9px] bg-[#0c0d10] px-5 py-3 text-[14px] font-semibold text-white hover:opacity-90"
          >
            Open Developer Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate("/demo")}
            className="cursor-pointer rounded-[9px] border border-[#d6d6d0] bg-white px-5 py-3 text-[14px] font-semibold text-[#0c0d10] hover:border-[#0c0d10]"
          >
            Try Live Wallet Demo
          </button>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 border-t border-[#eaeae6] px-7 py-8 text-[13px] text-[#7d8594]">
        <span>Signet</span>
        <div className="flex gap-5 text-[#4b5260]">
          <a href="#platform" className="hover:text-[#0c0d10]">Products</a>
          <a href="#pricing" className="hover:text-[#0c0d10]">Pricing</a>
          <button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-[#0c0d10]">Dashboard</button>
          <button type="button" onClick={() => navigate("/demo")} className="cursor-pointer hover:text-[#0c0d10]">Demo App</button>
        </div>
      </footer>
    </div>
  );
}
