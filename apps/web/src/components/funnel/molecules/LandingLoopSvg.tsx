'use client';

import {
  FrostedInfinityTrack,
  LandingLoopDefs,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

export { FIGURE_EIGHT_PATH, LOOP_STAGES, type LandingLoopSvgProps, type LoopStage } from './LandingLoopStages';

/** Proposal 1: Frosted Haforis |-| pillars flanking the infinity loop. */
export function LandingLoopSvg(props: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Ciclo continuo de Haforis: Ingesta de expediente, Validación pericial, Motor RGI y Dictamen PDF"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis" />
      <rect
        data-pillar="haforis"
        x="104"
        y="76"
        width="36"
        height="208"
        rx="14"
        className="fill-white/90 dark:fill-white/[0.11] stroke-black/[0.04] dark:stroke-white/[0.08]"
        strokeWidth="1"
        aria-hidden="true"
      />
      <rect
        data-pillar="haforis"
        x="1060"
        y="76"
        width="36"
        height="208"
        rx="14"
        className="fill-white/90 dark:fill-white/[0.11] stroke-black/[0.04] dark:stroke-white/[0.08]"
        strokeWidth="1"
        aria-hidden="true"
      />
      <FrostedInfinityTrack idPrefix="haforis" {...props} />
    </svg>
  );
}
