import type { HTMLAttributes } from 'react';

export type LupiState = 'idle' | 'scanning' | 'hitl';
export type LupiSize = 'sm' | 'md' | 'lg';

export interface LupiMascotProps extends HTMLAttributes<HTMLSpanElement> {
  state?: LupiState;
  size?: LupiSize;
  label?: string;
}

const DEFAULT_LABELS: Record<LupiState, string> = {
  idle: 'Lupi, asistente de Haforis',
  scanning: 'Lupi analizando RGI 1–6',
  hitl: 'Lupi solicitando confirmación',
};

const VISOR_SIZE: Record<LupiSize, string> = {
  sm: 'h-6 px-2 gap-1.5',
  md: 'h-8 px-2.5 gap-2',
  lg: 'h-10 px-3.5 gap-2.5',
};

const EYE_SIZE: Record<LupiSize, string> = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
};

/** Lupi: Haforis's minimal pill-visor agent mascot derived from the brand mark. */
export function LupiMascot({
  state = 'idle',
  size = 'md',
  label,
  className = '',
  ...rest
}: LupiMascotProps) {
  const ariaLabel = label ?? DEFAULT_LABELS[state];
  const rightEyeColor =
    state === 'hitl'
      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
      : state === 'scanning'
        ? 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.85)]'
        : 'bg-accent-brand dark:bg-sky-400';

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      data-lupi-state={state}
      className={`inline-flex items-center justify-center rounded-full bg-surface-inverted text-ink-on-inverted shadow-elev-1 transition-transform duration-300 ${
        VISOR_SIZE[size]
      } ${state === 'hitl' ? '-rotate-6' : 'rotate-0'} ${className}`}
      {...rest}
    >
      <span className={`${EYE_SIZE[size]} rounded-full bg-current shrink-0`} aria-hidden="true" />
      <span className="relative inline-flex items-center justify-center shrink-0" aria-hidden="true">
        {state === 'scanning' ? (
          <span
            data-lupi-scan-ring=""
            className="absolute -inset-1.5 rounded-full border border-sky-400/70 motion-safe:animate-ping"
          />
        ) : null}
        <span
          className={`${EYE_SIZE[size]} rounded-full transition-colors duration-300 ${rightEyeColor}`}
        />
      </span>
    </span>
  );
}
