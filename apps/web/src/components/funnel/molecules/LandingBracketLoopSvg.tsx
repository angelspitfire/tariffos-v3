'use client';

import {
  FrostedInfinityTrack,
  LandingLoopDefs,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

/** Proposal 3: Frosted architectural brackets framing the infinity loop. */
export function LandingBracketLoopSvg(props: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Ciclo enmarcado de Haforis: Ingesta de expediente, Validación pericial, Motor RGI y Dictamen PDF"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-brackets" />
      <path
        data-bracket="haforis"
        d="M 164 78 H 124 A 18 18 0 0 0 106 96 V 264 A 18 18 0 0 0 124 282 H 164"
        fill="none"
        className="stroke-white/90 dark:stroke-white/[0.12]"
        strokeWidth="26"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      />
      <path
        data-bracket="haforis"
        d="M 1036 78 H 1076 A 18 18 0 0 1 1094 96 V 264 A 18 18 0 0 1 1076 282 H 1036"
        fill="none"
        className="stroke-white/90 dark:stroke-white/[0.12]"
        strokeWidth="26"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      />
      <FrostedInfinityTrack idPrefix="haforis-brackets" {...props} />
    </svg>
  );
}
