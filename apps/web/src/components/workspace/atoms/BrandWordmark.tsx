import React from 'react';
import Link from 'next/link';

export type BrandWordmarkSize = 'sm' | 'md' | 'lg';

export interface BrandWordmarkProps {
  href?: string;
  badgeText?: string;
  size?: BrandWordmarkSize;
  onClick?: () => void;
  ariaLabel?: string;
}

const WRAPPER_CLASS =
  'group inline-flex items-center gap-2 text-ink-primary whitespace-nowrap shrink-0 rounded-lg py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-brand';

const SIZE_CLASSES: Record<
  BrandWordmarkSize,
  {
    outerGap: string;
    markBox: string;
    pillar: string;
    crossbar: string;
    word: string;
  }
> = {
  sm: {
    outerGap: 'gap-[1.25px]',
    markBox: 'h-[11px] gap-[1px]',
    pillar: 'w-[2px]',
    crossbar: 'w-[4.5px] h-[2px]',
    word: 'text-[14px]',
  },
  md: {
    outerGap: 'gap-[1.5px]',
    markBox: 'h-[13px] gap-[1.25px]',
    pillar: 'w-[2.5px]',
    crossbar: 'w-[5.25px] h-[2.5px]',
    word: 'text-[16px]',
  },
  lg: {
    outerGap: 'gap-[2px]',
    markBox: 'h-[17px] gap-[2px]',
    pillar: 'w-[3.25px]',
    crossbar: 'w-[7px] h-[3.25px]',
    word: 'text-[20px]',
  },
};

/** Haforis wordmark with stylized H mark, electric-blue crossbar, and optional badge. */
export const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  href,
  badgeText,
  size = 'md',
  onClick,
  ariaLabel,
}) => {
  const resolvedAriaLabel =
    ariaLabel ?? (href ? 'Haforis, ir al inicio' : 'Haforis, volver al espacio de trabajo');
  const scale = SIZE_CLASSES[size];

  const content = (
    <>
      <span
        aria-hidden="true"
        translate="no"
        className={`inline-flex items-baseline ${scale.outerGap} select-none`}
      >
        <span className={`inline-flex items-center ${scale.markBox} shrink-0`}>
          <span className={`${scale.pillar} h-full rounded-[1px] bg-ink-primary`} />
          <span
            className={`${scale.crossbar} rounded-[1px] bg-blue-600 dark:bg-sky-400 transition-colors duration-150 group-hover:bg-blue-500 dark:group-hover:bg-sky-300`}
          />
          <span className={`${scale.pillar} h-full rounded-[1px] bg-ink-primary`} />
        </span>
        <span
          className={`${scale.word} font-semibold tracking-[-0.02em] leading-none text-ink-primary`}
        >
          aforis
        </span>
      </span>
      {badgeText ? (
        <span
          aria-hidden="true"
          className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border border-border-subtle font-mono text-[10px] text-ink-muted"
        >
          {badgeText}
        </span>
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} aria-label={resolvedAriaLabel} className={WRAPPER_CLASS}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={resolvedAriaLabel}
      className={WRAPPER_CLASS}
    >
      {content}
    </button>
  );
};
