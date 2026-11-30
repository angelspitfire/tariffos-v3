'use client';

import {
  FIGURE_EIGHT_PATH,
  LOOP_STAGES,
  LandingLoopDefs,
  LandingLoopStageNodes,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

/** Option 4: Infinity loop flanked by ink-primary logo pillars + animated magnifying glass. */
export function LandingHaforisHybridSvg({
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps) {
  const activeStage = LOOP_STAGES[activeStageIndex] ?? LOOP_STAGES[0];
  const lensX = activeStage ? activeStage.dotX : 600;
  const lensY = activeStage ? activeStage.dotY : 180;
  const centerActive = activeStageIndex === 1 || activeStageIndex === 2;

  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Ciclo híbrido de Haforis: pilares del logo, infinito animado y lupa de inspección RGI"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-hybrid" />

      <rect
        data-pillar="haforis-ink"
        x="104"
        y="76"
        width="36"
        height="208"
        rx="14"
        className="fill-ink-primary/90 dark:fill-ink-primary/85"
        aria-hidden="true"
      />
      <rect
        data-pillar="haforis-ink"
        x="1060"
        y="76"
        width="36"
        height="208"
        rx="14"
        className="fill-ink-primary/90 dark:fill-ink-primary/85"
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
        stroke="url(#haforis-hybrid-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-hybrid-blur)"
      />

      <circle
        ref={glowRef}
        cx="600"
        cy="180"
        r="46"
        fill="url(#haforis-hybrid-dot-glow)"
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

      <g
        data-lens="haforis-hybrid"
        style={{
          transform: `translate(${lensX}px, ${lensY}px)`,
          transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        aria-hidden="true"
      >
        <circle cx="0" cy="0" r="30" className="fill-blue-600/12 dark:fill-sky-400/15" />
        <circle
          cx="0"
          cy="0"
          r="24"
          className="fill-white/40 dark:fill-slate-900/40 stroke-blue-600 dark:stroke-sky-400"
          strokeWidth="3.5"
        />
        <line
          x1="17"
          y1="17"
          x2="34"
          y2="34"
          className="stroke-ink-primary"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
      </g>

      <LandingLoopStageNodes activeStageIndex={activeStageIndex} onJumpToStage={onJumpToStage} />
    </svg>
  );
}
