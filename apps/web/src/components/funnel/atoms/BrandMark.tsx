import Link from 'next/link';

export interface BrandMarkProps {
  href?: string;
  showBadge?: boolean;
  badgeText?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SEAL_SIZE = {
  sm: 22,
  md: 28,
  lg: 34,
} as const;

const WORDMARK_SIZE = {
  sm: 'text-[17px]',
  md: 'text-[21px]',
  lg: 'text-2xl',
} as const;

/** Haforis logo: open customs seal with a brand-blue check + lowercase `haforis.` wordmark. */
export function BrandMark({
  href = '/',
  showBadge = true,
  badgeText = 'RGI 1–6',
  size = 'md',
}: BrandMarkProps) {
  const iconPx = SEAL_SIZE[size];
  return (
    <Link
      href={href}
      aria-label="Haforis, ir al inicio"
      className="inline-flex items-center gap-2 text-ink-primary whitespace-nowrap shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-brand"
    >
      <svg
        data-brand-seal="true"
        width={iconPx}
        height={iconPx}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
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
      <span
        translate="no"
        className={`font-display ${WORDMARK_SIZE[size]} font-semibold tracking-[-0.035em] text-ink-primary`}
      >
        haforis<span className="text-accent-brand">.</span>
      </span>
      {showBadge ? (
        <>
          {' '}
          <span
            aria-hidden="true"
            className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border border-border-subtle font-mono text-[10px] text-ink-muted"
          >
            {badgeText}
          </span>
        </>
      ) : null}
    </Link>
  );
}
