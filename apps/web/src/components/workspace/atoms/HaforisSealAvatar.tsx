'use client';

import type { HTMLAttributes } from 'react';
import { BrandSealIcon } from '@/components/funnel/atoms/BrandSealIcon';

export type HaforisSealState = 'idle' | 'thinking';
export type HaforisSealSize = 'xs' | 'sm' | 'md' | 'lg';

export interface HaforisSealAvatarProps extends HTMLAttributes<HTMLSpanElement> {
  state?: HaforisSealState;
  size?: HaforisSealSize;
  label?: string;
}

const BOX_SIZE: Record<HaforisSealSize, string> = {
  xs: 'h-5 w-5',
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
};

const ICON_PX: Record<HaforisSealSize, number> = {
  xs: 14,
  sm: 18,
  md: 24,
  lg: 32,
};

/** Official `haforis.` open customs seal mark with subtle cobalt animation while thinking. */
export function HaforisSealAvatar({
  state = 'idle',
  size = 'sm',
  label,
  className = '',
  ...rest
}: HaforisSealAvatarProps) {
  const isThinking = state === 'thinking';
  const ariaLabel = label ?? (isThinking ? 'haforis. analizando consulta' : 'haforis.');

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      data-haforis-seal-state={state}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border bg-surface-panel text-ink-primary transition-colors ${
        isThinking
          ? 'border-accent-border shadow-[0_0_12px_-2px_color-mix(in_oklab,var(--accent-brand)_45%,transparent)]'
          : 'border-border-subtle shadow-xs'
      } ${BOX_SIZE[size]} ${className}`}
      {...rest}
    >
      {isThinking ? (
        <span
          data-haforis-thinking-ring=""
          aria-hidden="true"
          className="pointer-events-none absolute -inset-0.5 rounded-full border border-dashed border-accent-brand/75 motion-safe:animate-[spin_4s_linear_infinite] motion-reduce:animate-none"
        />
      ) : null}
      <BrandSealIcon size={ICON_PX[size]} className="shrink-0" />
    </span>
  );
}
