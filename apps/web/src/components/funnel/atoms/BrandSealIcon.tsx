export interface BrandSealIconProps {
  size?: number;
  className?: string;
  brandSealAttr?: boolean;
  footerSealAttr?: boolean;
}

/** Open customs seal SVG mark shared by BrandMark, footer display wordmark, and signed dossier cards. */
export function BrandSealIcon({
  size,
  className = 'shrink-0',
  brandSealAttr,
  footerSealAttr,
}: BrandSealIconProps) {
  return (
    <svg
      data-brand-seal={brandSealAttr ? 'true' : undefined}
      data-footer-seal={footerSealAttr ? 'true' : undefined}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="24"
        cy="24"
        r="17"
        stroke="currentColor"
        strokeWidth="5"
        strokeDasharray="86 21"
        strokeLinecap="round"
        transform="rotate(-30 24 24)"
      />
      <path
        d="M16 25l6 6 11-13"
        stroke="var(--accent-brand)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
