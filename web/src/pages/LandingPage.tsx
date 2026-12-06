import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Fingerprint, Check, Copy, ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

type FlowKey = "create" | "sign";
type FeatKey = "auth" | "wallet" | "sign";
type LangKey = "ts" | "gno";

const FLOWS: Record<
  FlowKey,
  {
    label: string;
    title: string;
    cta: string;
    doneTitle: string;
    doneCta: string;
    payload?: [string, string];
  }
> = {
  create: {
    label: "Create Wallet",
    title: "Sign in with Passkey",
    cta: "Continue with TouchID",
    doneTitle: "Wallet created",
    doneCta: "Try in Live Demo",
  },
  sign: {
    label: "Sign Request",
    title: "Approve signature",
    cta: "Sign with TouchID",
    doneTitle: "Signature verified",
    doneCta: "Try in Live Demo",
    payload: ["Action", "Sign message"],
  },
};

const FEATURES: Array<{ key: FeatKey; num: string; title: string; desc: string }> = [
  {
    key: "auth",
    num: "01",
    title: "Authenticate",
    desc: "Onboard users with TouchID, FaceID, Windows Hello, or email.",
  },
  {
    key: "wallet",
    num: "02",
    title: "Create Wallet",
    desc: "Provision a non-custodial embedded wallet automatically on login.",
  },
  {
    key: "sign",
    num: "03",
    title: "Sign Anything",
    desc: "Sign any message or transaction your application requires.",
  },
];

const CODE: Record<FeatKey, Record<LangKey, string>> = {
  auth: {
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({
  appId: "sig_live_acme01",
  loginMethods: ["passkey", "email", "wallet"],
});

const { user } = await signet.loginWithHandle("alex");`,
    gno: `import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/webauthn"

parsed, err := webauthn.VerifyP256Assertion(
    nil, nil, userKey, assertion, opts,
)`,
  },
  wallet: {
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({
  appId: "sig_live_acme01",
  embeddedWallets: { createOnLogin: "all-users" },
});

const { pubKeyHex } = await signet.registerPasskey({ handle: "alex" });`,
    gno: `import "gno.land/p/g1ww8skjy9zvn6wg4pcky8r6pktk3jmhw8xw0u38/signet/v3/p256"

pk, ok := p256.ParsePubKey(rawPubBytes)
comb, ok := p256.BuildCombTable(pk.X, pk.Y)`,
  },
  sign: {
    ts: `import { SignetApp } from "@signet/sdk";

const signet = new SignetApp({ appId: "sig_live_acme01" });

const payload = await signet.prepareTransfer({
  handle: "alex",
  to: recipient,
  amountUgnot: 500_000,
});`,
    gno: `// Verify any passkey signature inside your own realm
if err != nil {
    panic("invalid signature")
}
// Execute your custom application logic here`,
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

export function LandingPage({
  navigate,
  onOpenCookies,
}: {
  navigate: (path: string) => void;
  onOpenCookies: () => void;
}) {
  const [flow, setFlow] = useState<FlowKey>("create");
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
        <div className="mx-auto flex max-w-[1140px] items-center justify-between gap-5 px-7 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Space_Grotesk] text-[18px] font-bold tracking-[-0.03em] text-[#0c0d10]"
          >
            <BrandMark size={24} />
            Signet
          </button>

          <nav className="hidden items-center gap-7 text-[14px] font-medium text-[#4b5260] md:flex">
            <a href="#platform" className="transition-colors hover:text-[#0c0d10]">SDK</a>
            <a href="#pricing" className="transition-colors hover:text-[#0c0d10]">Pricing</a>
            <button type="button" onClick={() => navigate("/demo")} className="cursor-pointer transition-colors hover:text-[#0c0d10]">
              Demo
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-lg px-3.5 py-2 text-[13.5px] font-semibold text-[#0c0d10] transition-colors hover:bg-[#f6f6f3]"
            >
              Live Demo
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="cursor-pointer rounded-lg bg-[#0c0d10] px-4 py-2 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Dashboard
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-[1140px] grid-cols-1 items-center gap-12 px-7 pt-16 pb-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:pt-24 lg:pb-24">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <h1 className="font-[Space_Grotesk] text-[clamp(2.9rem,5.2vw,4.35rem)] font-bold leading-[1.0] tracking-[-0.045em] text-[#0c0d10]">
            Wallet infrastructure for modern apps.
          </h1>
          <p className="mt-6 max-w-[440px] text-[18px] leading-[1.55] text-[#4b5260]">
            Let users create wallets and sign anything with a passkey. One SDK, zero seed phrases.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] bg-[#0c0d10] px-6 py-3.5 text-[14.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              Start Building
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#d6d6d0] bg-white px-6 py-3.5 text-[14.5px] font-semibold text-[#0c0d10] transition-colors hover:border-[#0c0d10]"
            >
              Try Demo
            </button>
          </div>
        </motion.div>

        {/* High-Contrast Dark Studio Interactive Stage */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06, ease: "easeOut" }}
          className="rounded-[24px] border border-[#1f232d] bg-[#0e1015] p-5 shadow-[0_32px_80px_rgba(12,13,16,0.18)]"
          style={{
            backgroundImage:
              "radial-gradient(420px 260px at 82% 8%, rgba(94, 234, 212, 0.14), transparent 70%)",
          }}
        >
          <div className="mb-4 flex items-center justify-between px-1">
            <div className="inline-flex gap-1 rounded-[10px] bg-white/[0.06] p-1">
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
                      ? "bg-white text-[#0c0d10]"
                      : "text-[#9ba3b4] hover:text-white"
                  }`}
                >
                  {FLOWS[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-[300px] flex-col justify-between rounded-[16px] bg-white p-7 text-[#0c0d10]">
            <div className="flex items-center gap-2 font-[Space_Grotesk] text-[14.5px] font-semibold">
              <BrandMark size={22} />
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
                    flowDone ? "bg-[#0f766e] text-white" : "bg-[#0e1015] text-[#5eead4]"
                  }`}
                >
                  {flowDone ? <Check className="h-6 w-6" /> : <Fingerprint className="h-6 w-6" />}
                </div>
                <h3 className="font-[Space_Grotesk] text-[21px] font-semibold tracking-[-0.02em]">
                  {flowDone ? curFlow.doneTitle : curFlow.title}
                </h3>
                {curFlow.payload && (
                  <div className="mx-auto mt-4 flex max-w-[300px] items-center justify-between rounded-[10px] border border-[#eaeae6] bg-[#f8f8f6] px-3.5 py-2.5 text-[13px]">
                    <span className="text-[#4b5260]">{curFlow.payload[0]}</span>
                    <strong className="font-mono text-[12.5px] text-[#0c0d10]">{curFlow.payload[1]}</strong>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              onClick={() => (flowDone ? navigate("/demo") : setFlowDone(true))}
              className={`w-full cursor-pointer rounded-[10px] py-3.5 text-[14px] font-semibold text-white transition-all hover:opacity-90 ${
                flowDone ? "bg-[#0f766e]" : "bg-[#0c0d10]"
              }`}
            >
              {flowDone ? `${curFlow.doneCta} →` : curFlow.cta}
            </button>
          </div>
        </motion.div>
      </section>

      {/* Pure Infrastructure Primitives + SDK */}
      <section id="platform" className="border-y border-[#eaeae6] bg-[#f8f8f6] py-22">
        <div className="mx-auto max-w-[1140px] px-7">
          <h2 className="mb-10 max-w-[540px] font-[Space_Grotesk] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.03em]">
            Create wallets and sign anything. You decide the rest.
          </h2>

          <div className="grid grid-cols-1 items-start gap-11 lg:grid-cols-[0.88fr_1.12fr]">
            <div className="border-t border-[#e2e2dc]">
              {FEATURES.map((item) => {
                const active = feat === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFeat(item.key)}
                    className={`w-full cursor-pointer border-b border-[#e2e2dc] px-4 py-5 text-left transition-colors ${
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
                    <p className="mt-1.5 text-[14px] text-[#4b5260]">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-[16px] border border-[#232732] bg-[#0e1015] shadow-[0_24px_64px_rgba(12,13,16,0.12)]">
              <div className="flex items-center justify-between border-b border-[#232732] px-4 py-3">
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
              <pre className="min-h-[250px] overflow-x-auto p-6 font-mono text-[12.5px] leading-[1.7] text-[#e6ebf2]">
                {CODE[feat][lang]}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b border-[#eaeae6] bg-white py-22">
        <div className="mx-auto max-w-[1140px] px-7">
          <h2 className="mb-10 max-w-[560px] font-[Space_Grotesk] text-[clamp(1.9rem,3.2vw,2.5rem)] font-bold leading-[1.1] tracking-[-0.03em]">
            Simple pricing that scales with your users.
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className={`flex flex-col justify-between gap-6 rounded-[14px] border bg-white p-6 ${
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
                  <ul className="mt-4 grid gap-2 border-t border-[#eaeae6] pt-4 text-[13px] text-[#4b5260]">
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
        </div>
      </section>

      {/* Dark Final CTA Band */}
      <section className="bg-[#0e1015] text-white">
        <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-6 px-7 py-20">
          <h2 className="font-[Space_Grotesk] text-[clamp(1.85rem,3.2vw,2.5rem)] font-bold tracking-[-0.03em]">
            Ship passkey wallets in minutes.
          </h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="cursor-pointer rounded-[10px] bg-white px-6 py-3.5 text-[14px] font-semibold text-[#0c0d10] hover:opacity-90"
            >
              Open Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate("/demo")}
              className="cursor-pointer rounded-[10px] border border-[#2f3545] px-6 py-3.5 text-[14px] font-semibold text-white hover:border-white"
            >
              Try Demo
            </button>
          </div>
        </div>
      </section>

      {/* Real 4-Column SaaS Footer */}
      <footer className="border-t border-[#1e222c] bg-[#0e1015] text-[#9ba3b4]">
        <div className="mx-auto max-w-[1140px] px-7 py-14">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <div className="inline-flex items-center gap-2.5 font-[Space_Grotesk] text-[17px] font-bold text-white">
                <BrandMark size={22} />
                Signet
              </div>
              <p className="mt-3 text-[13px] leading-[1.6] text-[#8b94a6]">
                Wallet and passkey signing infrastructure for developers.
              </p>
            </div>

            <div>
              <div className="font-[Space_Grotesk] text-[13.5px] font-semibold text-white">Product</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><a href="#platform" className="hover:text-white">SDK</a></li>
                <li><a href="#pricing" className="hover:text-white">Pricing</a></li>
                <li><button type="button" onClick={() => navigate("/dashboard")} className="cursor-pointer hover:text-white">Developer Console</button></li>
                <li><button type="button" onClick={() => navigate("/demo")} className="cursor-pointer hover:text-white">Live Demo</button></li>
              </ul>
            </div>

            <div>
              <div className="font-[Space_Grotesk] text-[13.5px] font-semibold text-white">Developers</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><a href="#platform" className="hover:text-white">Authenticate</a></li>
                <li><a href="#platform" className="hover:text-white">Create Wallet</a></li>
                <li><a href="#platform" className="hover:text-white">Sign Anything</a></li>
              </ul>
            </div>

            <div>
              <div className="font-[Space_Grotesk] text-[13.5px] font-semibold text-white">Legal</div>
              <ul className="mt-3 grid gap-2.5 text-[13px]">
                <li><button type="button" onClick={() => navigate("/terms")} className="cursor-pointer hover:text-white">Terms of Service</button></li>
                <li><button type="button" onClick={() => navigate("/privacy")} className="cursor-pointer hover:text-white">Privacy Policy</button></li>
                <li><button type="button" onClick={() => navigate("/cookies")} className="cursor-pointer hover:text-white">Cookie Policy</button></li>
                <li><button type="button" onClick={() => navigate("/security")} className="cursor-pointer hover:text-white">Security</button></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#1e222c] pt-6 text-[12.5px] text-[#7d8594]">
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
