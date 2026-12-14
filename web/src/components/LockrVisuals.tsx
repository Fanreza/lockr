import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/**
 * Hero Animated SVG Pipeline:
 * Device Passkey -> Cryptographic Verification -> Embedded Smart Account
 */
export function HeroPasskeyPipelineSvg() {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();

  const matrixNodes = Array.from({ length: 30 }, (_, i) => ({
    col: i % 6,
    row: Math.floor(i / 6),
    idx: i,
  }));

  return (
    <div className="relative mx-auto mt-12 w-full overflow-hidden rounded-[22px] border border-white/[0.1] bg-[#0c0e15]/95 p-3 shadow-[0_32px_96px_rgba(0,0,0,0.65)] sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(520px 240px at 50% 48%, rgba(99,102,241,0.18), transparent 72%), radial-gradient(320px 180px at 14% 50%, rgba(56,189,248,0.11), transparent 70%), radial-gradient(320px 180px at 86% 50%, rgba(52,211,153,0.10), transparent 70%)",
        }}
      />

      <svg
        viewBox="0 0 1040 300"
        className="relative z-10 h-auto w-full select-none"
        role="img"
        aria-label="Lockr Passkey authentication to verification engine to smart account pipeline"
      >
        <defs>
          <linearGradient id={`bus1-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#818cf8" stopOpacity="1" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id={`bus2-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#a78bfa" stopOpacity="1" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={`scan-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`curve-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
          <clipPath id={`fp-clip-${uid}`}>
            <rect x="64" y="80" width="128" height="128" rx="22" />
          </clipPath>
          <filter id={`glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <line x1="24" y1="28" x2="1016" y2="28" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <line x1="24" y1="274" x2="1016" y2="274" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

        {/* Stage headers */}
        <text x="128" y="18" textAnchor="middle" fill="#94a3b8" fontSize="11.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
          Device Passkey
        </text>
        <text x="520" y="18" textAnchor="middle" fill="#a5b4fc" fontSize="11.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
          Signature Verification
        </text>
        <text x="902" y="18" textAnchor="middle" fill="#6ee7b7" fontSize="11.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
          Smart Account
        </text>

        {/* Bus 1: Device -> Verification */}
        <path d="M 214 144 C 266 144, 286 108, 344 108" fill="none" stroke="rgba(129,140,248,0.22)" strokeWidth="1.5" />
        <path d="M 214 144 C 266 144, 286 180, 344 180" fill="none" stroke="rgba(56,189,248,0.2)" strokeWidth="1.5" />
        <path d="M 214 144 L 344 144" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" strokeDasharray="4 5" />

        {!reduce && (
          <>
            <path
              d="M 214 144 C 266 144, 286 108, 344 108"
              fill="none"
              stroke={`url(#bus1-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="24 140"
              filter={`url(#glow-${uid})`}
              className="lockr-svg-flow"
            />
            <path
              d="M 214 144 C 266 144, 286 180, 344 180"
              fill="none"
              stroke={`url(#bus1-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="20 144"
              filter={`url(#glow-${uid})`}
              className="lockr-svg-flow-slow"
            />
          </>
        )}

        <text x="278" y="95" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
          Passkey Assertion
        </text>
        <text x="278" y="201" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
          Origin Bound
        </text>

        {/* Bus 2: Verification -> Smart Account */}
        <path d="M 696 144 C 742 144, 756 104, 804 104" fill="none" stroke="rgba(167,139,250,0.22)" strokeWidth="1.5" />
        <path d="M 696 144 L 804 144" fill="none" stroke="rgba(52,211,153,0.24)" strokeWidth="1.5" />
        <path d="M 696 144 C 742 144, 756 184, 804 184" fill="none" stroke="rgba(129,140,248,0.2)" strokeWidth="1.5" />

        {!reduce && (
          <>
            <path
              d="M 696 144 C 742 144, 756 104, 804 104"
              fill="none"
              stroke={`url(#bus2-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="22 130"
              filter={`url(#glow-${uid})`}
              className="lockr-svg-flow"
            />
            <path
              d="M 696 144 L 804 144"
              fill="none"
              stroke={`url(#bus2-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="18 110"
              filter={`url(#glow-${uid})`}
              className="lockr-svg-flow-fast"
            />
            <path
              d="M 696 144 C 742 144, 756 184, 804 184"
              fill="none"
              stroke={`url(#bus2-${uid})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="20 135"
              filter={`url(#glow-${uid})`}
              className="lockr-svg-flow-slow"
            />
          </>
        )}

        <text x="750" y="90" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
          Transfers
        </text>
        <text x="750" y="203" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
          Policies
        </text>

        {/* Module 1: Hardware Enclave + Biometric Scanner */}
        <g>
          {[92, 116, 140, 164, 188].map((y) => (
            <g key={y}>
              <line x1="48" y1={y} x2="62" y2={y} stroke="rgba(148,163,184,0.35)" strokeWidth="2" strokeLinecap="round" />
              <line x1="194" y1={y} x2="210" y2={y} stroke="rgba(129,140,248,0.45)" strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}

          <rect x="62" y="78" width="132" height="132" rx="24" fill="#121521" stroke="rgba(129,140,248,0.42)" strokeWidth="1.5" />
          <rect x="72" y="88" width="112" height="112" rx="16" fill="#0b0d14" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

          <g clipPath={`url(#fp-clip-${uid})`}>
            {[
              "M 100 172 C 92 152, 94 122, 114 110 C 134 98, 158 110, 162 134 C 164 148, 160 162, 154 172",
              "M 108 174 C 102 154, 104 130, 118 120 C 134 110, 150 120, 152 138 C 154 152, 148 164, 144 174",
              "M 116 174 C 112 158, 112 138, 122 130 C 132 124, 142 130, 143 144 C 144 156, 138 166, 134 174",
              "M 124 172 C 122 160, 122 144, 128 140 C 134 138, 136 146, 134 158 C 132 166, 128 170, 126 174",
              "M 92 156 C 88 132, 98 108, 120 101 C 142 94, 166 108, 170 136",
            ].map((d, i) => (
              <motion.path
                key={i}
                d={d}
                fill="none"
                stroke={i % 2 === 0 ? "#818cf8" : "#38bdf8"}
                strokeWidth="2.4"
                strokeLinecap="round"
                initial={reduce ? { pathLength: 1, opacity: 0.9 } : { pathLength: 0, opacity: 0.2 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                transition={{ duration: 0.9, delay: 0.15 + i * 0.1, ease: EASE_OUT }}
              />
            ))}

            {!reduce && (
              <motion.rect
                x="72"
                y="86"
                width="112"
                height="26"
                fill={`url(#scan-${uid})`}
                animate={{ y: [86, 180, 86] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
          </g>

          <text x="128" y="232" textAnchor="middle" fill="#e2e8f0" fontSize="12.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            TouchID / FaceID / YubiKey
          </text>
          <text x="128" y="250" textAnchor="middle" fill="#64748b" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            Key stays inside hardware
          </text>
        </g>

        {/* Module 2: Signature Verification Engine */}
        <g>
          <rect x="344" y="50" width="352" height="194" rx="22" fill="#121522" stroke="rgba(99,102,241,0.48)" strokeWidth="1.5" />
          <line x1="538" y1="70" x2="538" y2="224" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

          <g transform="translate(440, 142)">
            <circle r="68" fill="none" stroke="rgba(99,102,241,0.18)" strokeWidth="1" />
            <g className={reduce ? "" : "lockr-svg-spin-slow"}>
              <circle r="62" fill="none" stroke="rgba(129,140,248,0.45)" strokeWidth="1.5" strokeDasharray="6 8" />
            </g>
            <g className={reduce ? "" : "lockr-svg-spin-reverse"}>
              <circle r="50" fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.5" strokeDasharray="18 14" />
            </g>

            <motion.path
              d="M -38 20 C -36 -26, -12 -32, 0 -10 C 12 12, 24 22, 42 -26"
              fill="none"
              stroke={`url(#curve-${uid})`}
              strokeWidth="3"
              strokeLinecap="round"
              filter={`url(#glow-${uid})`}
              initial={reduce ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.15, delay: 0.25, ease: EASE_OUT }}
            />
            <motion.path
              d="M -38 -20 C -36 26, -12 32, 0 10 C 12 -12, 24 -22, 42 26"
              fill="none"
              stroke="rgba(129,140,248,0.32)"
              strokeWidth="1.4"
              strokeDasharray="3 4"
            />
            <circle cx="-22" cy="-16" r="4" fill="#38bdf8" filter={`url(#glow-${uid})`} />
            <circle cx="0" cy="-10" r="4" fill="#818cf8" filter={`url(#glow-${uid})`} />
            <circle cx="28" cy="-4" r="4.5" fill="#c084fc" filter={`url(#glow-${uid})`} />
          </g>

          <text x="440" y="228" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono, monospace">
            WebAuthn P-256 & Ed25519
          </text>

          <text x="556" y="80" fill="#e2e8f0" fontSize="11.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            On-Chain Verifier
          </text>
          <text x="556" y="96" fill="#818cf8" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            Deterministic proof check
          </text>

          <g transform="translate(556, 110)">
            {matrixNodes.map((n) => (
              <motion.rect
                key={n.idx}
                x={n.col * 20}
                y={n.row * 16}
                width="14"
                height="10"
                rx="3"
                fill="#6366f1"
                initial={{ opacity: 0.2 }}
                animate={reduce ? { opacity: 0.55 } : { opacity: [0.18, 0.95, 0.22] }}
                transition={
                  reduce
                    ? undefined
                    : {
                        duration: 2.2,
                        repeat: Infinity,
                        delay: (n.col * 0.14 + n.row * 0.08) % 1.4,
                        ease: "easeInOut",
                      }
                }
              />
            ))}
          </g>

          <rect x="556" y="200" width="120" height="24" rx="6" fill="rgba(52,211,153,0.12)" stroke="rgba(52,211,153,0.35)" strokeWidth="1" />
          <text x="616" y="216" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontFamily="JetBrains Mono, monospace">
            NON-CUSTODIAL
          </text>
        </g>

        {/* Module 3: Smart Account Vault */}
        <g>
          <rect x="804" y="58" width="196" height="174" rx="22" fill="#121521" stroke="rgba(52,211,153,0.38)" strokeWidth="1.5" />

          <line x1="902" y1="92" x2="854" y2="138" stroke="rgba(129,140,248,0.45)" strokeWidth="1.6" />
          <line x1="902" y1="92" x2="950" y2="138" stroke="rgba(52,211,153,0.5)" strokeWidth="1.6" />
          <line x1="854" y1="138" x2="830" y2="184" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />
          <line x1="854" y1="138" x2="878" y2="184" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />
          <line x1="950" y1="138" x2="926" y2="184" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />
          <line x1="950" y1="138" x2="974" y2="184" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />

          <circle cx="902" cy="92" r="14" fill="#1b2135" stroke="#6ee7b7" strokeWidth="1.8" />
          <text x="902" y="96" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            ACCT
          </text>

          <circle cx="854" cy="138" r="11" fill="#181c2c" stroke="#818cf8" strokeWidth="1.5" />
          <text x="854" y="141" textAnchor="middle" fill="#c7d2fe" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            PAY
          </text>

          <circle cx="950" cy="138" r="11" fill="#181c2c" stroke="#34d399" strokeWidth="1.5" />
          <text x="950" y="141" textAnchor="middle" fill="#a7f3d0" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            KEY
          </text>

          {[
            { x: 830, label: "GNOT" },
            { x: 878, label: "Tokens" },
            { x: 926, label: "Sess" },
            { x: 974, label: "Guard" },
          ].map((leaf, i) => (
            <g key={leaf.label}>
              <motion.rect
                x={leaf.x - 19}
                y={174}
                width="38"
                height="22"
                rx="6"
                fill="#0b0e15"
                stroke={i < 2 ? "rgba(129,140,248,0.45)" : "rgba(52,211,153,0.45)"}
                strokeWidth="1.2"
                animate={reduce ? undefined : { opacity: [0.75, 1, 0.75] }}
                transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.4 }}
              />
              <text x={leaf.x} y={188} textAnchor="middle" fill="#e2e8f0" fontSize="8" fontFamily="JetBrains Mono, monospace">
                {leaf.label}
              </text>
            </g>
          ))}

          <text x="902" y="252" textAnchor="middle" fill="#e2e8f0" fontSize="12.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            Smart Account Vault
          </text>
          <text x="902" y="268" textAnchor="middle" fill="#64748b" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            Instant gasless execution
          </text>
        </g>

        <text x="520" y="292" textAnchor="middle" fill="#64748b" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
          Hardware-backed signing · Scoped session keys · Atomic batches · 2-of-N social recovery
        </text>
      </svg>
    </div>
  );
}

/**
 * Kinetic Security Shield SVG for Landing Page Security Section
 */
export function SecurityShieldSvg() {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0c0e15] p-6">
      <svg
        viewBox="0 0 420 260"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Hardware-bound Passkey security architecture"
      >
        <defs>
          <linearGradient id={`shield-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>

        <path d="M 36 62 L 122 62 L 154 94" fill="none" stroke="rgba(129,140,248,0.28)" strokeWidth="1.5" />
        <path d="M 36 198 L 122 198 L 154 166" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1.5" />
        <path d="M 384 62 L 298 62 L 266 94" fill="none" stroke="rgba(52,211,153,0.3)" strokeWidth="1.5" />
        <path d="M 384 198 L 298 198 L 266 166" fill="none" stroke="rgba(129,140,248,0.28)" strokeWidth="1.5" />

        {!reduce && (
          <>
            <path d="M 36 62 L 122 62 L 154 94" fill="none" stroke="#818cf8" strokeWidth="2.2" strokeDasharray="16 120" className="lockr-svg-flow" />
            <path d="M 384 62 L 298 62 L 266 94" fill="none" stroke="#34d399" strokeWidth="2.2" strokeDasharray="16 120" className="lockr-svg-flow-slow" />
          </>
        )}

        <g transform="translate(210, 130)">
          <g className={reduce ? "" : "lockr-svg-spin-slow"}>
            <circle r="76" fill="none" stroke="rgba(129,140,248,0.28)" strokeWidth="1.2" strokeDasharray="5 7" />
          </g>
          <g className={reduce ? "" : "lockr-svg-spin-reverse"}>
            <circle r="60" fill="none" stroke="rgba(56,189,248,0.34)" strokeWidth="1.4" strokeDasharray="24 14" />
          </g>

          <motion.path
            d="M 0 -42 L 36 -26 L 32 14 C 28 32, 14 44, 0 50 C -14 44, -28 32, -32 14 L -36 -26 Z"
            fill="#141827"
            stroke={`url(#shield-${uid})`}
            strokeWidth="2.2"
            initial={reduce ? { scale: 1 } : { scale: 0.94, opacity: 0.7 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
          />

          <rect x="-12" y="-4" width="24" height="20" rx="5" fill="#6366f1" />
          <path d="M -7 -4 V -12 C -7 -17, 7 -17, 7 -12 V -4" fill="none" stroke="#c7d2fe" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="0" cy="6" r="2.6" fill="#0c0e15" />
        </g>

        <g fontFamily="JetBrains Mono, monospace" fontSize="9.5">
          <rect x="14" y="48" width="96" height="26" rx="7" fill="#131724" stroke="rgba(255,255,255,0.12)" />
          <text x="62" y="65" textAnchor="middle" fill="#cbd5e1">Secure Enclave</text>

          <rect x="14" y="185" width="96" height="26" rx="7" fill="#131724" stroke="rgba(255,255,255,0.12)" />
          <text x="62" y="202" textAnchor="middle" fill="#cbd5e1">Replay Guard</text>

          <rect x="310" y="48" width="96" height="26" rx="7" fill="#131724" stroke="rgba(255,255,255,0.12)" />
          <text x="358" y="65" textAnchor="middle" fill="#6ee7b7">2-of-N Guard</text>

          <rect x="310" y="185" width="96" height="26" rx="7" fill="#131724" stroke="rgba(255,255,255,0.12)" />
          <text x="358" y="202" textAnchor="middle" fill="#c7d2fe">One-Way Hash</text>
        </g>
      </svg>
    </div>
  );
}

/**
 * Compact animated SVG Sparkline for Dashboard KPI Cards
 */
export function KpiSparklineSvg({
  points,
  color = "#818cf8",
}: {
  points: number[];
  color?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);
  const coords = points.map((v, i) => {
    const x = (i / Math.max(points.length - 1, 1)) * 120;
    const y = 30 - ((v - min) / range) * 22 - 4;
    return [x, y] as const;
  });
  const lineD = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L 120 34 L 0 34 Z`;

  return (
    <svg viewBox="0 0 120 34" className="h-8 w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`spk-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#spk-${uid})`} />
      <motion.path
        d={lineD}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduce ? { pathLength: 1 } : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.75, ease: EASE_OUT }}
      />
      <circle cx={coords[coords.length - 1][0]} cy={coords[coords.length - 1][1]} r="3" fill={color} />
    </svg>
  );
}

/**
 * Rich Full-Width Dashboard Telemetry & Signing Flow SVG Panel
 */
export function DashboardTelemetrySvg({
  accounts,
  transactions,
  activePolicies,
  volumeGnot = 0,
}: {
  accounts: number;
  transactions: number;
  activePolicies: number;
  volumeGnot?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();

  const metrics = [
    { label: "Registered Smart Accounts", value: String(accounts), color: "#6366f1" },
    { label: "Verified On-Chain Transactions", value: String(transactions), color: "#38bdf8" },
    { label: "Settled Vault Volume", value: `${volumeGnot.toFixed(2)} GNOT`, color: "#34d399" },
    { label: "Active Spend Guardrails", value: String(activePolicies), color: "#a78bfa" },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_0.75fr]">
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#11131a] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[Plus_Jakarta_Sans] text-[15px] font-bold text-white">
              Signing & Settlement Pipeline
            </h2>
            <p className="text-[12px] text-[#94a3b8]">
              Live Passkey assertions routed through your smart account vault
            </p>
          </div>
          <span className="rounded-md border border-[#6366f1]/30 bg-[#6366f1]/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#a5b4fc]">
            {accounts} accounts · {transactions} txs
          </span>
        </div>

        <svg viewBox="0 0 640 128" className="h-auto w-full select-none" aria-label="Signing and settlement pipeline">
          <defs>
            <linearGradient id={`dash-flow-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>

          <line x1="100" y1="64" x2="540" y2="64" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
          {!reduce && (
            <line
              x1="100"
              y1="64"
              x2="540"
              y2="64"
              stroke={`url(#dash-flow-${uid})`}
              strokeWidth="2.5"
              strokeDasharray="28 160"
              strokeLinecap="round"
              className="lockr-svg-flow-fast"
            />
          )}

          {[
            { x: 64, title: "Passkey", sub: "TouchID / Hello", stroke: "#38bdf8" },
            { x: 234, title: "Paymaster", sub: "Gasless Relay", stroke: "#818cf8" },
            { x: 406, title: "Verifier", sub: "P-256 / Ed25519", stroke: "#a78bfa" },
            { x: 576, title: "Smart Vault", sub: `${activePolicies} Policies`, stroke: "#34d399" },
          ].map((node) => (
            <g key={node.title} transform={`translate(${node.x}, 64)`}>
              <rect
                x="-54"
                y="-30"
                width="108"
                height="60"
                rx="13"
                fill="#0b0d14"
                stroke={node.stroke}
                strokeOpacity="0.55"
                strokeWidth="1.4"
              />
              <text x="0" y="-4" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
                {node.title}
              </text>
              <text x="0" y="14" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {node.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[#11131a] p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="font-[Plus_Jakarta_Sans] text-[15px] font-bold text-white">
            Live Vault State
          </h2>
          <span className="font-mono text-[11px] font-semibold text-emerald-300">On-Chain RPC</span>
        </div>

        <div className="divide-y divide-white/[0.08]">
          {metrics.map((m) => (
            <div key={m.label} className="flex items-center justify-between py-2.5 text-[12.5px]">
              <span className="text-[#94a3b8]">{m.label}</span>
              <span className="font-mono font-semibold tabular-nums text-white">{m.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
