'use client';

import { FrostedInfinityTrack, LandingLoopDefs } from './LandingLoopStages';
import type { LandingLoopSvgProps } from './landing-loop-data';

/** Haforis Hero Loop: monumental frosted HAF and RIS flanks around the 36px infinity loop. */
export function LandingLoopSvg(props: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Ciclo continuo de Haforis: Ingesta de expediente, Validación pericial, Motor RGI y Dictamen PDF"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis" />
      <text
        data-loop-flank="HAF"
        x="276"
        y="222"
        textAnchor="end"
        className="fill-ink-primary/[0.09] dark:fill-white/[0.12] font-sans font-extrabold tracking-[-0.04em]"
        style={{ fontSize: '126px' }}
        aria-hidden="true"
      >
        HAF
      </text>
      <text
        data-loop-flank="RIS"
        x="924"
        y="222"
        textAnchor="start"
        className="fill-ink-primary/[0.09] dark:fill-white/[0.12] font-sans font-extrabold tracking-[-0.04em]"
        style={{ fontSize: '126px' }}
        aria-hidden="true"
      >
        RIS
      </text>
      <FrostedInfinityTrack idPrefix="haforis" runner="lupi" {...props} />
    </svg>
  );
}
