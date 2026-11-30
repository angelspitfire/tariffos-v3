'use client';

import {
  FIGURE_EIGHT_PATH,
  LandingLoopDefs,
  LandingLoopStageNodes,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

export { FIGURE_EIGHT_PATH, LOOP_STAGES, type LandingLoopSvgProps, type LoopStage } from './LandingLoopStages';

/** Option 1: Haforis |-| pillars flanking the animated infinity flow with central crossbar pulse. */
export function LandingLoopSvg({
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps) {
  const centerActive = activeStageIndex === 1 || activeStageIndex === 2;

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

      <path
        d={FIGURE_EIGHT_PATH}
        fill="none"
        className="stroke-black/[0.04] dark:stroke-black/30"
        strokeWidth="44"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 6)"
      />
      <path
        ref={pathRef}
        d={FIGURE_EIGHT_PATH}
        fill="none"
        className="stroke-white/95 dark:stroke-white/[0.14]"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={FIGURE_EIGHT_PATH}
        fill="none"
        className="stroke-black/[0.05] dark:stroke-white/[0.10]"
        strokeWidth="1"
      />

      <path
        ref={trailRef}
        d={FIGURE_EIGHT_PATH}
        fill="none"
        stroke="url(#haforis-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-blur)"
      />

      <circle
        ref={glowRef}
        cx="600"
        cy="180"
        r="46"
        fill="url(#haforis-dot-glow)"
        aria-hidden="true"
      />
      <circle ref={dotRef} cx="600" cy="180" r="5.5" className="fill-ink-primary" aria-hidden="true" />

      <rect
        x="581"
        y="175"
        width="38"
        height="10"
        rx="5"
        className={
          centerActive
            ? 'fill-blue-600 dark:fill-sky-400 transition-all duration-300'
            : 'fill-blue-600/50 dark:fill-sky-400/45 transition-all duration-300'
        }
        aria-hidden="true"
      />

      <LandingLoopStageNodes activeStageIndex={activeStageIndex} onJumpToStage={onJumpToStage} />
    </svg>
  );
}
