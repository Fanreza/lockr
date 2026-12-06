import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export type LegalDocKey = "terms" | "privacy" | "cookies" | "security";

const LEGAL_DOCS: Record<
  LegalDocKey,
  {
    title: string;
    updated: string;
    sections: Array<{ heading: string; body: string }>;
  }
> = {
  terms: {
    title: "Terms of Service",
    updated: "Effective December 2026",
    sections: [
      {
        heading: "1. Scope of Service",
        body: "Signet provides passkey authentication, embedded wallet software development kits, policy controls, and a developer management console. By accessing Signet or integrating our SDK into your application, you agree to these terms.",
      },
      {
        heading: "2. Non-Custodial Architecture",
        body: "Signet never holds, transmits, or recovers end-user private keys. Biometric credentials remain inside each user's hardware authenticator. You remain solely responsible for your application's business logic, compliance, and end-user support.",
      },
      {
        heading: "3. Accounts, API Credentials & Security",
        body: "You are responsible for safeguarding your App Secret and rotating credentials immediately if compromise is suspected. Signet stores only cryptographic hashes of API secrets and cannot recover lost secret values.",
      },
      {
        heading: "4. Plans & Billing",
        body: "The Developer plan is free up to 499 Monthly Active Users (MAUs). Paid plans (Core, Scale, and Enterprise) are billed monthly based on active authenticated users and included usage limits. Open-source self-hosting remains free under the repository license.",
      },
      {
        heading: "5. Acceptable Use",
        body: "You may not use Signet to facilitate illegal activity, phishing, unauthorized account access, or denial-of-service attacks. We reserve the right to suspend API access for verified abuse.",
      },
      {
        heading: "6. Limitation of Liability",
        body: "Signet is provided on an 'as is' and 'as available' basis. To the maximum extent permitted by law, Signet is not liable for indirect, incidental, or consequential damages resulting from network downtime, third-party wallet behavior, or lost user devices.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "Effective December 2026",
    sections: [
      {
        heading: "1. Information We Collect",
        body: "When you create a Signet Console account, we collect your developer email address, application configuration metadata (app name, branding color, policy rules), and security audit events.",
      },
      {
        heading: "2. End-User Privacy",
        body: "End-user biometric data (TouchID, FaceID, Windows Hello) never leaves the user's device and is never sent to Signet servers. Only public cryptographic keys and signed authorization proofs are processed.",
      },
      {
        heading: "3. How We Use Information",
        body: "We use account information strictly to authenticate console sessions, enforce policy guardrails, maintain immutable audit logs, and provide billing and technical support. We do not sell developer or end-user data.",
      },
      {
        heading: "4. Security & Storage",
        body: "Authentication tokens are stored in HttpOnly, SameSite=Lax cookies and never exposed to browser scripts. API secrets are one-way hashed before persistence, and workspace tables enforce strict per-owner access controls.",
      },
      {
        heading: "5. Data Deletion",
        body: "You may delete your applications or request full developer account removal at any time. Deleting an application permanently removes its configuration and associated policy records.",
      },
    ],
  },
  cookies: {
    title: "Cookie Policy",
    updated: "Effective December 2026",
    sections: [
      {
        heading: "1. Essential Cookies",
        body: "Signet uses a strictly necessary HttpOnly session cookie (signet_session) to authenticate your Developer Console requests securely and protect against cross-site request forgery.",
      },
      {
        heading: "2. Preference Storage",
        body: "We store your cookie consent choice and local console workspace preferences in your browser so your branding and policy previews stay synchronized with the Demo App.",
      },
      {
        heading: "3. No Third-Party Ad Trackers",
        body: "Signet does not load third-party advertising networks, cross-site tracking pixels, or behavioral profiling scripts.",
      },
    ],
  },
  security: {
    title: "Security",
    updated: "Updated December 2026",
    sections: [
      {
        heading: "1. Hardware-Backed Credentials",
        body: "Passkeys are bound to the user's device Secure Enclave or TPM. Every signature is cryptographically verified without trusting a centralized custody server.",
      },
      {
        heading: "2. Server-Isolated Environment",
        body: "All backend credentials and database endpoints remain strictly server-side. Zero environment secrets are compiled into browser bundles, and console sessions rely on HttpOnly cookies with same-origin checks.",
      },
      {
        heading: "3. Secret Rotation & Audit Trail",
        body: "App Secrets are displayed once upon generation or rotation and persisted solely as SHA-256 hashes. Every app creation, secret rotation, and policy update is recorded in an append-only audit log.",
      },
      {
        heading: "4. Responsible Disclosure",
        body: "If you discover a vulnerability in Signet's contracts, SDK, or console, please report it privately via our repository security advisory channel before public disclosure.",
      },
    ],
  },
};

export function LegalPage({
  doc,
  navigate,
  onOpenCookies,
}: {
  doc: LegalDocKey;
  navigate: (path: string) => void;
  onOpenCookies: () => void;
}) {
  const data = LEGAL_DOCS[doc];

  return (
    <div className="min-h-screen bg-white text-[#0c0d10]">
      <header className="sticky top-0 z-40 border-b border-[#eaeae6] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[960px] items-center justify-between px-7 py-3.5">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-2.5 font-[Space_Grotesk] text-[18px] font-bold tracking-[-0.03em]"
          >
            <BrandMark size={24} />
            Signet
          </button>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-1.5 text-[13.5px] font-medium text-[#4b5260] hover:text-[#0c0d10]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Signet
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[760px] px-7 py-16">
        <h1 className="font-[Space_Grotesk] text-[clamp(2rem,4vw,2.75rem)] font-bold tracking-[-0.03em]">
          {data.title}
        </h1>
        <div className="mt-2 font-mono text-[12.5px] text-[#7d8594]">{data.updated}</div>

        <div className="mt-10 space-y-8 border-t border-[#eaeae6] pt-10">
          {data.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="font-[Space_Grotesk] text-[18px] font-semibold tracking-[-0.02em]">
                {s.heading}
              </h2>
              <p className="mt-2 text-[15px] leading-[1.7] text-[#4b5260]">{s.body}</p>
            </section>
          ))}
        </div>

        {doc === "cookies" && (
          <div className="mt-10 border-t border-[#eaeae6] pt-8">
            <button
              type="button"
              onClick={onOpenCookies}
              className="cursor-pointer rounded-lg bg-[#0c0d10] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:opacity-90"
            >
              Update Cookie Preferences
            </button>
          </div>
        )}

        <div className="mt-14 flex flex-wrap gap-5 border-t border-[#eaeae6] pt-6 text-[13px] text-[#4b5260]">
          {(
            [
              ["terms", "Terms of Service"],
              ["privacy", "Privacy Policy"],
              ["cookies", "Cookie Policy"],
              ["security", "Security"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => navigate(`/${key}`)}
              className={`cursor-pointer hover:text-[#0c0d10] ${
                doc === key ? "font-semibold text-[#0c0d10]" : ""
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
