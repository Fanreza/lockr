import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Menu,
  Search,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type DocSlug =
  | "overview"
  | "quickstart"
  | "passkey-wallets"
  | "gas-sponsorship"
  | "session-keys"
  | "batch-transactions"
  | "social-recovery"
  | "wallet-export"
  | "policy-engine"
  | "webhooks"
  | "security-architecture"
  | "sdk"
  | "cli-mcp"
  | "contracts";

interface CodeSnippet {
  label: string;
  code: string;
}

interface DocSectionBlock {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
  snippets?: CodeSnippet[];
  note?: string;
}

interface DocPageDef {
  slug: DocSlug;
  group: string;
  title: string;
  summary: string;
  sections: DocSectionBlock[];
}

export const DOC_PAGES: DocPageDef[] = [
  {
    slug: "overview",
    group: "Getting Started",
    title: "Introduction to Lockr",
    summary:
      "Lockr is non-custodial passkey wallet and account abstraction infrastructure built natively for Gno.land. Provision hardware-backed smart accounts with TouchID, FaceID, Windows Hello, or YubiKey.",
    sections: [
      {
        id: "why-lockr",
        heading: "Why Lockr",
        paragraphs: [
          "Traditional wallet onboarding forces mainstream users to install browser extensions, back up 12-word seed phrases, and acquire native tokens before taking their first action. Lockr eliminates every step of that friction while preserving strict self-custody.",
          "Every Lockr smart account verifies hardware WebAuthn signatures (NIST P-256 and Ed25519) directly on-chain. Private keys never leave the user's device Secure Enclave or TPM.",
        ],
        bullets: [
          "1-tap biometric wallet creation with zero extensions and zero seed phrases",
          "Gasless transaction sponsorship via your app paymaster or relayer fee deduction",
          "Scoped Ed25519 session keys for 1-click gaming, checkout, and autonomous AI agents",
          "Atomic multi-recipient batch transfers signed with a single biometric tap",
          "Timelocked 2-of-N guardian social recovery with automatic session revocation",
        ],
      },
      {
        id: "architecture-at-a-glance",
        heading: "Architecture at a Glance",
        paragraphs: [
          "Lockr separates authentication, policy enforcement, and settlement into clean composable layers so developers can adopt either the hosted Console workflow or self-host the entire stack.",
        ],
        table: {
          headers: ["Layer", "Responsibility", "Component"],
          rows: [
            ["Device Authenticator", "Generates and locks NIST P-256 keys inside hardware", "TouchID, FaceID, Windows Hello, YubiKey"],
            ["Client & Server SDK", "Prepares challenges, session keys, policies, and exports", "@lockr/sdk, @lockr/cli, @lockr/mcp"],
            ["Gasless Paymaster", "Sponsors gas and broadcasts signed assertions", "Relayer API (/api/relay)"],
            ["On-Chain Smart Vault", "Verifies WebAuthn/Ed25519 proofs and settles assets", "Pure-Gno Vault & Token Contracts"],
          ],
        },
      },
    ],
  },
  {
    slug: "quickstart",
    group: "Getting Started",
    title: "Quickstart",
    summary:
      "Integrate embedded passkey wallets, sponsored transfers, and policy-backed session keys in under five minutes.",
    sections: [
      {
        id: "install-sdk",
        heading: "1. Install the SDK",
        paragraphs: [
          "Install the zero-dependency TypeScript SDK in your frontend or backend project.",
        ],
        snippets: [
          { label: "npm", code: "npm install @lockr/sdk" },
          { label: "pnpm", code: "pnpm add @lockr/sdk" },
        ],
      },
      {
        id: "create-app",
        heading: "2. Create an App in the Console",
        paragraphs: [
          "Open the Lockr Developer Console, create an app to obtain your App ID and server App Secret, configure allowed origins, and define default spending guardrails.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `import { LockrApp } from "@lockr/sdk";

export const lockr = new LockrApp({
  appId: "lk_live_your_app_id",
  loginMethods: ["passkey", "email", "wallet"],
  embeddedWallets: { createOnLogin: "all-users" },
});`,
          },
        ],
      },
      {
        id: "login-and-transact",
        heading: "3. Create a Wallet & Send a Sponsored Transfer",
        paragraphs: [
          "Prompt the user's hardware authenticator once to create a smart account, then prepare and broadcast domain-separated transfers.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `// 1. Create or sign in to a Passkey smart account
const { user, wallets } = await lockr.loginWithHandle("alex");

// 2. Prepare a domain-separated transfer challenge
const challengeHex = await lockr.client.computeTransferChallenge(
  "alex",
  recipientAddress,
  500_000, // 0.50 GNOT in ugnot
  "order-42"
);`,
          },
        ],
        note: "Hardware Passkeys require HTTPS in production or http://localhost during local development. Bare IP addresses such as 127.0.0.1 are blocked by browser WebAuthn policies.",
      },
    ],
  },
  {
    slug: "passkey-wallets",
    group: "Core Concepts",
    title: "Passkey Smart Wallets",
    summary:
      "How Lockr turns W3C WebAuthn hardware authenticators into deterministic, non-custodial smart accounts.",
    sections: [
      {
        id: "key-lifecycle",
        heading: "Key Generation & Custody Model",
        paragraphs: [
          "Each smart account handle maps to a unique NIST P-256 (secp256r1) or Ed25519 public key stored on-chain. When a user registers a handle, their device hardware creates a dedicated keypair inside the Secure Enclave or TPM.",
          "One biometric identity (such as your fingerprint or FaceID) can unlock multiple independent smart accounts on the same device, each with its own isolated keypair, balance, session keys, and guardian policy.",
        ],
      },
      {
        id: "verification-checks",
        heading: "On-Chain Verification Guarantees",
        paragraphs: [
          "Every signed assertion is validated against strict W3C WebAuthn rules before state changes are executed:",
        ],
        bullets: [
          "rpIdHash matches the registered Relying Party domain",
          "clientDataJSON origin matches the account origin with crossOrigin: false",
          "User Presence (UP) and User Verification (UV) flags are enforced",
          "Monotonic signCount protects against cloned authenticator replay attacks",
          "Domain-separated SHA-256 challenge binds chain ID, vault path, handle, nonce, and payload",
        ],
      },
    ],
  },
  {
    slug: "gas-sponsorship",
    group: "Core Concepts",
    title: "Gas Sponsorship",
    summary:
      "Eliminate native gas friction by sponsoring user transactions through your app paymaster or deducting fees automatically.",
    sections: [
      {
        id: "sponsorship-modes",
        heading: "App Pays vs. User Pays",
        paragraphs: [
          "Lockr supports two fee settlement models configurable per app in the Console under Domains & Webhooks:",
        ],
        table: {
          headers: ["Mode", "Who Pays Gas", "Best For"],
          rows: [
            ["App Pays (Paymaster)", "Your app relayer sponsors network fees up to a daily GNOT cap", "Consumer onboarding, games, first-time checkout"],
            ["User Pays (Relayer Fee)", "Smart account reimburses relayer fee atomically inside the tx", "High-volume fintech, self-sustaining wallets"],
          ],
        },
      },
      {
        id: "relayer-endpoint",
        heading: "Gasless Relayer API",
        paragraphs: [
          "Submit signed WebAuthn or Ed25519 payloads to POST /api/relay. The relayer validates inputs, enforces per-IP rate limits and daily caps, and returns the finalized transaction hash.",
        ],
        snippets: [
          {
            label: "HTTP",
            code: `POST /api/relay
Content-Type: application/json

{
  "action": "transfer_gnot",
  "accountId": "alex",
  "to": "g1...",
  "amount": "100000",
  "memo": "checkout",
  "authDataHex": "...",
  "clientDataJSON": "{...}",
  "sigHex": "..."
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "session-keys",
    group: "Core Concepts",
    title: "Scoped Session Keys",
    summary:
      "Enable 1-click gameplay, subscriptions, and autonomous AI agent execution with strict on-chain spending ceilings.",
    sections: [
      {
        id: "how-sessions-work",
        heading: "How Session Keys Work",
        paragraphs: [
          "Instead of interrupting users with biometric prompts on every action, a user signs once with their Passkey to authorize a temporary Ed25519 session key.",
          "Every session key is bounded on-chain by three hard invariants: maxPerTx (maximum per transaction), allowance (cumulative spending cap), and expiryHeight (automatic expiration). Sessions can be revoked instantly at any time.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `import { LockrServerClient } from "@lockr/sdk";

const server = new LockrServerClient({
  appId: "lk_live_your_app_id",
  appSecret: process.env.LOCKR_APP_SECRET!,
});

const session = await server.prepareAgentSession({
  accountId: "alex",
  keyId: "game-session-1",
  policyId: "pol_game_cap",
  expiryHeight: currentHeight + 5000,
});`,
          },
        ],
      },
    ],
  },
  {
    slug: "batch-transactions",
    group: "Core Concepts",
    title: "Atomic Batch Transactions",
    summary:
      "Bundle up to 10 recipients or contract actions into one biometric confirmation that succeeds or reverts atomically.",
    sections: [
      {
        id: "atomic-batching",
        heading: "Single-Tap Multi-Recipient Payouts",
        paragraphs: [
          "Batch transfers are ideal for payroll, marketplace splits, and multi-step checkout flows. The smart vault hashes the full recipient list, amounts, and memo into a single WebAuthn challenge so the user signs once.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `const challengeHex = await lockr.client.computeBatchTransferChallenge(
  "alex",
  "g1recipient1...,g1recipient2...",
  "50000,50000",
  "split-payout"
);`,
          },
        ],
      },
    ],
  },
  {
    slug: "social-recovery",
    group: "Core Concepts",
    title: "2-of-N Social Recovery",
    summary:
      "Protect accounts against lost hardware with trusted guardian quorums, timelocks, and automatic session revocation.",
    sections: [
      {
        id: "guardian-quorum",
        heading: "Configuring Guardians",
        paragraphs: [
          "Users can designate 2 to 5 unique guardian addresses with a single Passkey confirmation. If the primary device is lost, a 2-of-N threshold of guardians approves key rotation to a new Passkey.",
          "A mandatory timelock window allows the legitimate owner to cancel any unauthorized recovery attempt, while executing recovery automatically revokes all active session keys.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `const challengeHex = await lockr.client.computeGuardiansChallenge(
  "alex",
  "g1guardian1...,g1guardian2..."
);`,
          },
        ],
      },
    ],
  },
  {
    slug: "wallet-export",
    group: "Core Concepts",
    title: "Wallet & Data Export",
    summary:
      "Give end-users biometric-gated wallet export and give apps programmatic JSON/CSV export across all user accounts.",
    sections: [
      {
        id: "user-wallet-export",
        heading: "Biometric-Gated User Export",
        paragraphs: [
          "Hardware Passkey private keys remain non-extractable inside device hardware by design. When a user invokes Export Wallet, Lockr requires a fresh Passkey verification before unlocking portable delegated Ed25519 keys and generating a verifiable JSON ownership bundle.",
        ],
      },
      {
        id: "programmatic-export",
        heading: "Programmatic App Export",
        paragraphs: [
          "Every app can export single accounts or its entire user directory in JSON or CSV format directly from the Console or via @lockr/sdk.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `// Export a single smart account ownership bundle
const walletBundle = await lockr.client.exportWallet("alex", { format: "json" });

// Export all app users as CSV or JSON
const csvReport = await lockr.client.exportAppUsers(["alex", "maya"], {
  format: "csv",
});`,
          },
        ],
      },
    ],
  },
  {
    slug: "policy-engine",
    group: "Console & Security",
    title: "Policy Engine",
    summary:
      "Define default-DENY spending guardrails, recipient allowlists, denylists, and dry-run transactions before going live.",
    sections: [
      {
        id: "policy-rules",
        heading: "Granular Guardrail Primitives",
        paragraphs: [
          "Policies enforce strict bounds over delegated session keys and agent wallets. Configure rules visually in the Console Policy Engine or programmatically via @lockr/sdk.",
        ],
        bullets: [
          "Default Baseline: DENY by default (strict allowlist) or ALLOW unless blocked",
          "Max Per Transaction: upper bound for any single transfer",
          "Total Allowance: cumulative spending ceiling across the session lifetime",
          "Allowed & Blocked Recipients: explicit address allowlists and denylists",
          "Dry-Run Simulator: test candidate transactions against active rules directly in the Console",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `import { createPolicy, evaluatePolicy } from "@lockr/sdk";

const policy = createPolicy({
  name: "Treasury Cap",
  maxPerTxUgnot: 500_000,
  maxSessionAllowanceUgnot: 2_000_000,
  allowedRecipients: ["g1trusted..."],
});

const verdict = evaluatePolicy(policy, {
  to: "g1trusted...",
  amountUgnot: 250_000,
});`,
          },
        ],
      },
    ],
  },
  {
    slug: "webhooks",
    group: "Console & Security",
    title: "Domains & Webhooks",
    summary:
      "Restrict client origins and stream HMAC-SHA256 signed real-time events to your backend.",
    sections: [
      {
        id: "allowed-origins",
        heading: "Allowed Origins",
        paragraphs: [
          "Lock down your client-side App ID by registering explicit Allowed Origins (e.g. https://app.yourdomain.com) in the Console under Domains & Webhooks.",
        ],
      },
      {
        id: "webhook-signatures",
        heading: "Verifying Webhook Signatures",
        paragraphs: [
          "Every webhook HTTP POST includes X-Lockr-Timestamp and X-Lockr-Signature (sha256=<hex>) computed with HMAC-SHA256 over `${timestamp}.${rawBody}` using your endpoint's whsec_ signing secret.",
        ],
        snippets: [
          {
            label: "TypeScript",
            code: `import crypto from "node:crypto";

export function verifyLockrWebhook(rawBody: string, timestamp: string, signature: string, secret: string) {
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", secret).update(\`\${timestamp}.\${rawBody}\`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "security-architecture",
    group: "Console & Security",
    title: "Security Architecture",
    summary:
      "Defense-in-depth across hardware authenticators, cryptographic verification, secret management, and immutable audit logs.",
    sections: [
      {
        id: "defense-in-depth",
        heading: "Core Security Controls",
        paragraphs: [
          "Lockr is engineered so a compromised frontend or application server cannot forge user signatures or bypass spending limits.",
        ],
        bullets: [
          "Hardware Isolation: End-user Passkey private keys are generated inside Secure Enclave / TPM chips and never touch Lockr servers.",
          "Cryptographic Verification: Pure on-chain NIST P-256 and Ed25519 signature verification validated against 104+ NIST CAVP and Google Wycheproof vectors.",
          "Secret Hashing: Console sessions use HttpOnly cookies and server API secrets are stored exclusively as one-way SHA-256 hashes.",
          "Auditability: Every credential rotation, policy update, origin change, webhook test, and on-chain transfer is recorded in immutable audit logs.",
        ],
      },
    ],
  },
  {
    slug: "sdk",
    group: "Reference",
    title: "TypeScript SDK Reference",
    summary:
      "Complete API reference for LockrClient, LockrApp, LockrServerClient, and Policy Engine helpers.",
    sections: [
      {
        id: "client-methods",
        heading: "LockrClient Methods",
        paragraphs: [
          "Zero-dependency client for reading smart account state, computing WebAuthn challenges, and exporting user data.",
        ],
        table: {
          headers: ["Method", "Returns", "Description"],
          rows: [
            ["getStats()", "Promise<LockrStats>", "Returns protocol account count, tx count, and volume"],
            ["getAccount(id)", "Promise<LockrAccount | null>", "Fetches balance, nonce, sessions, guardians, and audit log"],
            ["listAccountsPaginated(offset, limit)", "Promise<LockrAccount[]>", "Bounded deterministic O(log N) account listing"],
            ["computeTransferChallenge(...)", "Promise<string>", "Computes 32-byte SHA-256 hex challenge for GNOT transfer"],
            ["computeBatchTransferChallenge(...)", "Promise<string>", "Computes challenge for atomic multi-recipient batch"],
            ["exportWallet(id, { format })", "Promise<object | string>", "Exports ownership & recovery bundle in JSON or CSV"],
            ["exportAppUsers(ids, { format })", "Promise<object | string>", "Exports all smart accounts for an app in JSON or CSV"],
          ],
        },
      },
    ],
  },
  {
    slug: "cli-mcp",
    group: "Reference",
    title: "CLI & MCP Server",
    summary:
      "Inspect smart accounts from your terminal with @lockr/cli or connect AI coding and research agents via @lockr/mcp.",
    sections: [
      {
        id: "cli-usage",
        heading: "Terminal CLI (@lockr/cli)",
        paragraphs: [
          "Query smart account state, balances, and challenge hashes directly from scripts or CI pipelines.",
        ],
        snippets: [
          {
            label: "CLI",
            code: `# Inspect protocol metrics
npx @lockr/cli stats

# Inspect a specific smart account
npx @lockr/cli account alex`,
          },
        ],
      },
      {
        id: "mcp-server",
        heading: "AI Agent MCP Server (@lockr/mcp)",
        paragraphs: [
          "Lockr ships a 7-tool Model Context Protocol (MCP) stdio server so AI assistants can inspect accounts, check session guardrails, compute challenges, and build unsigned transactions safely.",
        ],
        snippets: [
          {
            label: "JSON",
            code: `{
  "mcpServers": {
    "lockr": {
      "command": "npx",
      "args": ["@lockr/mcp"]
    }
  }
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "contracts",
    group: "Reference",
    title: "Smart Contracts",
    summary:
      "Composable pure-Gno packages and smart vault realms powering Lockr on Gno.land.",
    sections: [
      {
        id: "contract-modules",
        heading: "Package & Realm Suite",
        paragraphs: [
          "All cryptographic primitives and vault accounting run deterministically on-chain with zero external oracles.",
        ],
        table: {
          headers: ["Module", "Type", "Role"],
          rows: [
            ["p/lockr/v2/p256", "Pure Package", "NIST P-256 (secp256r1) Split-Comb ECDSA verifier"],
            ["p/lockr/v2/webauthn", "Pure Package", "W3C WebAuthn authenticatorData & clientDataJSON verifier"],
            ["p/lockr/v3/avl", "Pure Package", "Self-balancing O(log N) AVL tree storage"],
            ["r/lockr/v2/lkr_token", "Realm", "GRC20 token supporting Passkey token custody & transfers"],
            ["r/lockr/v3/vault", "Realm", "Smart Account Vault (Passkey, Batch, Sessions, Guardians, Cross-Realm Auth)"],
            ["r/lockr/examples/passkey_gate", "Example Realm", "1-line cross-realm AuthorizeAction integration example"],
          ],
        },
      },
      {
        id: "cross-realm-auth",
        heading: "Cross-Realm AuthorizeAction",
        paragraphs: [
          "Any third-party Gno realm can gate sensitive actions behind a user's hardware Passkey in a single line of Gno code. The vault binds the challenge to cur.Previous().PkgPath() so assertions cannot be replayed across different apps.",
        ],
        snippets: [
          {
            label: "Gno",
            code: `ok := vault.AuthorizeAction(
    cur,
    accountID,
    "dao.vote",
    payloadHex,
    authDataHex,
    clientDataJSON,
    sigHex,
)
if !ok {
    panic("passkey authorization failed")
}`,
          },
        ],
      },
    ],
  },
];

function CodeBlock({ snippets }: { snippets: CodeSnippet[] }) {
  const [idx, setIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const active = snippets[idx] || snippets[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopied(true);
      toast.success("Code snippet copied to clipboard.");
      setTimeout(() => setCopied(false), 1200);
    } catch {
      toast.error("Unable to access clipboard.");
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0c0e15]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#131724] px-3.5 py-2">
        <div className="flex items-center gap-1">
          {snippets.map((s, i) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setIdx(i)}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11.5px] font-medium transition-colors ${
                i === idx ? "bg-white/[0.1] text-white" : "text-[#94a3b8] hover:text-white"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/[0.12] px-2.5 py-1 font-mono text-[11px] text-[#cbd5e1] transition-colors hover:border-white/30 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.7] text-[#e2e8f0]">
        {active.code}
      </pre>
    </div>
  );
}

export function DocsPage({
  activeSlug = "overview",
  navigate,
}: {
  activeSlug?: DocSlug;
  navigate: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const currentIdx = Math.max(
    0,
    DOC_PAGES.findIndex((p) => p.slug === activeSlug)
  );
  const page = DOC_PAGES[currentIdx] || DOC_PAGES[0];
  const prevPage = currentIdx > 0 ? DOC_PAGES[currentIdx - 1] : null;
  const nextPage = currentIdx < DOC_PAGES.length - 1 ? DOC_PAGES[currentIdx + 1] : null;

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = !q
      ? DOC_PAGES
      : DOC_PAGES.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.summary.toLowerCase().includes(q) ||
            p.sections.some(
              (s) =>
                s.heading.toLowerCase().includes(q) ||
                s.paragraphs.some((t) => t.toLowerCase().includes(q))
            )
        );
    const map = new Map<string, DocPageDef[]>();
    for (const item of filtered) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [query]);

  const goDoc = (slug: DocSlug) => {
    setMobileNavOpen(false);
    navigate(slug === "overview" ? "/docs" : `/docs/${slug}`);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#090a0f] text-[#fafafb]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090a0f]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-5 lg:px-7">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle docs navigation"
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-white/[0.1] text-[#cbd5e1] lg:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 font-[Plus_Jakarta_Sans] text-[17px] font-bold tracking-[-0.025em] text-white"
            >
              <BrandMark size={22} />
              Lockr
            </button>
            <span className="shrink-0 rounded-md border border-[#6366f1]/35 bg-[#6366f1]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#a5b4fc]">
              Docs
            </span>
          </div>

          <div className="relative hidden max-w-[360px] flex-1 sm:block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documentation... (Ctrl+K)"
              className="h-9 bg-[#11131a] pl-9 text-[13px]"
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => navigate("/demo")}>
              Live Demo
            </Button>
            <Button size="sm" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
          </div>
        </div>
      </header>

      {/* 3-Column Documentation Layout */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[268px_minmax(0,1fr)] xl:grid-cols-[268px_minmax(0,1fr)_230px]">
        {/* Left Sidebar */}
        <aside
          className={`${
            mobileNavOpen ? "block" : "hidden"
          } border-b border-white/[0.08] bg-[#0b0d14] px-5 py-6 lg:sticky lg:top-[57px] lg:block lg:h-[calc(100vh-57px)] lg:overflow-y-auto lg:border-r lg:border-b-0`}
        >
          <div className="mb-4 sm:hidden">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs..."
              className="h-9 bg-[#11131a] text-[13px]"
            />
          </div>

          {grouped.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/[0.1] p-4 text-[12.5px] text-[#94a3b8]">
              No matching documentation pages.
            </div>
          ) : (
            <nav className="grid gap-6">
              {grouped.map(([group, items]) => (
                <div key={group}>
                  <div className="mb-2 px-2.5 text-[12px] font-semibold text-[#64748b]">{group}</div>
                  <div className="grid gap-0.5">
                    {items.map((item) => {
                      const active = item.slug === page.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => goDoc(item.slug)}
                          className={`cursor-pointer rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors ${
                            active
                              ? "bg-[#6366f1]/18 font-semibold text-white"
                              : "font-medium text-[#94a3b8] hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          {item.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          )}
        </aside>

        {/* Main Reading Canvas */}
        <main className="min-w-0 px-6 py-10 sm:px-10 lg:px-12">
          <div className="mx-auto max-w-[780px]">
            <div className="mb-2 flex items-center gap-2 text-[12.5px] font-medium text-[#818cf8]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>{page.group}</span>
            </div>

            <h1 className="font-[Plus_Jakarta_Sans] text-[clamp(2rem,3.4vw,2.65rem)] font-extrabold leading-[1.1] tracking-[-0.035em] text-white">
              {page.title}
            </h1>
            <p className="mt-4 text-[16px] leading-[1.7] text-[#94a3b8]">{page.summary}</p>

            <div className="mt-8 grid gap-10 border-t border-white/[0.08] pt-8">
              {page.sections.map((sec) => (
                <section key={sec.id} id={sec.id} className="scroll-mt-20">
                  <h2 className="font-[Plus_Jakarta_Sans] text-[21px] font-bold tracking-[-0.02em] text-white">
                    {sec.heading}
                  </h2>

                  <div className="mt-3 grid gap-3 text-[15px] leading-[1.75] text-[#cbd5e1]">
                    {sec.paragraphs.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>

                  {sec.bullets && (
                    <ul className="mt-4 grid gap-2 border-t border-white/[0.06] pt-4 text-[14.5px] leading-[1.65] text-[#cbd5e1]">
                      {sec.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6366f1]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {sec.table && (
                    <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.09] bg-[#11131a]">
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-white/[0.08] bg-[#141724] text-[12px] text-[#94a3b8]">
                            {sec.table.headers.map((h) => (
                              <th key={h} className="px-4 py-3 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {sec.table.rows.map((row, ri) => (
                            <tr key={ri}>
                              {row.map((cell, ci) => (
                                <td
                                  key={ci}
                                  className={`px-4 py-3 ${
                                    ci === 0 ? "font-mono font-semibold text-white" : "text-[#cbd5e1]"
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {sec.snippets && <CodeBlock snippets={sec.snippets} />}

                  {sec.note && (
                    <div className="mt-4 rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/10 px-4 py-3 text-[13.5px] leading-[1.65] text-[#c7d2fe]">
                      {sec.note}
                    </div>
                  )}
                </section>
              ))}
            </div>

            {/* Previous / Next Footer Pagination */}
            <div className="mt-14 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-7 sm:grid-cols-2">
              {prevPage ? (
                <button
                  type="button"
                  onClick={() => goDoc(prevPage.slug)}
                  className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-white/[0.09] bg-[#11131a] p-4 text-left transition-colors hover:border-[#6366f1]/45"
                >
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#94a3b8]">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Previous
                  </span>
                  <span className="font-[Plus_Jakarta_Sans] text-[15px] font-bold text-white">
                    {prevPage.title}
                  </span>
                </button>
              ) : (
                <div />
              )}
              {nextPage ? (
                <button
                  type="button"
                  onClick={() => goDoc(nextPage.slug)}
                  className="flex cursor-pointer flex-col items-end gap-1 rounded-xl border border-white/[0.09] bg-[#11131a] p-4 text-right transition-colors hover:border-[#6366f1]/45"
                >
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#94a3b8]">
                    Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-[Plus_Jakarta_Sans] text-[15px] font-bold text-white">
                    {nextPage.title}
                  </span>
                </button>
              ) : (
                <div />
              )}
            </div>
          </div>
        </main>

        {/* Right Sticky Table of Contents */}
        <aside className="hidden border-l border-white/[0.08] px-5 py-10 xl:sticky xl:top-[57px] xl:block xl:h-[calc(100vh-57px)] xl:overflow-y-auto">
          <div className="mb-3 text-[12px] font-semibold text-[#94a3b8]">On this page</div>
          <ul className="grid gap-2 text-[13px]">
            {page.sections.map((sec) => (
              <li key={sec.id}>
                <a
                  href={`#${sec.id}`}
                  className="block text-[#94a3b8] transition-colors hover:text-white"
                >
                  {sec.heading}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
