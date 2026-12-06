export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#0c0d10" />
      <circle cx="16" cy="13" r="4.3" stroke="#5eead4" strokeWidth="2.5" />
      <path d="M16 17.5V24M12.5 24H19.5" stroke="#5eead4" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
