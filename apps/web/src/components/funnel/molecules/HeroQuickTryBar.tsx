'use client';

import { Search } from 'lucide-react';
import { HERO_SAMPLE_CASES, type HeroSampleCase } from '@/lib/funnel/hero-samples';

export interface HeroQuickTryBarProps {
  morphProgress: number;
  onSelectSample: (sample: HeroSampleCase) => void;
}

export function HeroQuickTryBar({ morphProgress, onSelectSample }: HeroQuickTryBarProps) {
  const tryOpacity = Math.max(0, 1 - morphProgress * 2.4);
  const isPanelHidden = tryOpacity < 0.15;
  const showFormedChip = morphProgress > 0.86;
  const primarySample = HERO_SAMPLE_CASES[0];

  return (
    <div className="relative z-10 w-full max-w-[690px] mx-auto px-2 min-h-[144px] flex flex-col items-center justify-center">
      <div
        aria-hidden={isPanelHidden}
        inert={isPanelHidden || undefined}
        style={{
          opacity: tryOpacity,
          transform: `translateY(${-morphProgress * 14}px) scale(${1 - morphProgress * 0.03})`,
          pointerEvents: isPanelHidden ? 'none' : 'auto',
        }}
        className="w-full rounded-[22px] border border-border-subtle bg-surface-panel/92 backdrop-blur-md p-3.5 shadow-[0_22px_48px_-32px_oklch(20%_0.05_264/0.42)] transition-opacity duration-200"
      >
        <div className="flex items-center gap-2.5 pb-2.5 px-1.5 border-b border-border-hairline text-sm text-ink-secondary min-w-0">
          <Search className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
          <span className="flex-1 min-w-0 truncate text-left">
            {primarySample.merchandise}
          </span>
          <a
            href="#demo"
            onClick={(e) => {
              e.preventDefault();
              onSelectSample(primarySample);
            }}
            className="shrink-0 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-brand hover:text-ink-on-accent transition-colors whitespace-nowrap"
          >
            Ver dictamen en vivo
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 px-1 text-xs text-ink-muted">
          <span className="mr-0.5">Probar con:</span>
          {HERO_SAMPLE_CASES.map((sample) => (
            <button
              key={sample.key}
              type="button"
              onClick={() => onSelectSample(sample)}
              className="rounded-full border border-border-hairline bg-surface-muted px-3 py-1.5 min-h-[32px] font-medium text-ink-secondary hover:bg-surface-inverted hover:text-ink-on-inverted hover:border-surface-inverted transition-colors cursor-pointer whitespace-nowrap"
            >
              {sample.shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div
        aria-live="polite"
        className={`pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 transition-opacity duration-300 w-max max-w-[calc(100vw-32px)] ${
          showFormedChip ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-border-subtle bg-surface-panel px-4 py-1.5 text-xs sm:text-sm text-ink-secondary shadow-sm">
          <span>Bomba centrífuga sumergible 2 HP</span>
          <strong className="font-semibold text-accent-ink">RGI 1 y 6</strong>
          <span>Subpartida nacional en azul</span>
        </span>
      </div>
    </div>
  );
}
