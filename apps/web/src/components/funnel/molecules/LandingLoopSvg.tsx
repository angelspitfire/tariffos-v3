'use client';

import {
  FrostedInfinityTrack,
  LandingLoopDefs,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

export { FIGURE_EIGHT_PATH, LOOP_STAGES, type LandingLoopSvgProps, type LoopStage } from './LandingLoopStages';

/** Haforis Hero Loop: monumental frosted H and S (Harmonized System) flanking the 36px infinity loop. */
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
        data-loop-flank="H"
        x="108"
        y="274"
        textAnchor="middle"
        className="fill-white/90 dark:fill-white/[0.11] font-sans font-semibold tracking-[-0.04em]"
        style={{ fontSize: '285px' }}
        aria-hidden="true"
      >
        H
      </text>
      <text
        data-loop-flank="S"
        x="1092"
        y="274"
        textAnchor="middle"
        className="fill-white/90 dark:fill-white/[0.11] font-sans font-semibold tracking-[-0.04em]"
        style={{ fontSize: '285px' }}
        aria-hidden="true"
      >
        S
      </text>
      <FrostedInfinityTrack idPrefix="haforis" runner="lupi" {...props} />
    </svg>
  );
}
