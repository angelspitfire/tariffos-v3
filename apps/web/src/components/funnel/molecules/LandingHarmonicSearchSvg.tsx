'use client';

import {
  FrostedInfinityTrack,
  LandingLoopDefs,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

const HS_BRANCHES = [
  { id: 'upper', d: 'M 118 82 C 260 82, 410 132, 600 180' },
  { id: 'lower', d: 'M 118 278 C 260 278, 410 228, 600 180' },
] as const;

const HS_DIGIT_PILLS = [
  { x: 942, w: 22 },
  { x: 970, w: 22 },
  { x: 998, w: 22 },
  { x: 1026, w: 38 },
] as const;

/** Abstract HS search & taxonomy convergence: wide frosted branches -> focal ring -> 10-digit output. */
export function LandingHarmonicSearchSvg(props: LandingLoopSvgProps) {
  const focalActive = props.activeStageIndex === 1 || props.activeStageIndex === 2;

  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Búsqueda armónica de Haforis: convergencia del Sistema Armonizado hacia partida verificada"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-harmonic" />

      {HS_BRANCHES.map((branch) => (
        <path
          key={branch.id}
          data-hs-branch={branch.id}
          d={branch.d}
          fill="none"
          className="stroke-white/80 dark:stroke-white/[0.10]"
          strokeWidth="16"
          strokeLinecap="round"
          aria-hidden="true"
        />
      ))}

      <line
        x1="895"
        y1="180"
        x2="1074"
        y2="180"
        className="stroke-white/75 dark:stroke-white/[0.10]"
        strokeWidth="2"
        strokeDasharray="4 6"
        aria-hidden="true"
      />

      {HS_DIGIT_PILLS.map((pill, idx) => (
        <rect
          key={pill.x}
          x={pill.x}
          y="171"
          width={pill.w}
          height="18"
          rx="9"
          className={
            props.activeStageIndex === 3 && idx === HS_DIGIT_PILLS.length - 1
              ? 'fill-blue-600/20 dark:fill-sky-400/25 stroke-blue-600/50 dark:stroke-sky-400/50 transition-colors duration-300'
              : 'fill-white/90 dark:fill-white/[0.11] stroke-black/[0.05] dark:stroke-white/[0.10] transition-colors duration-300'
          }
          strokeWidth="1"
          aria-hidden="true"
        />
      ))}

      <g data-focal="haforis-search" aria-hidden="true">
        <circle
          cx="600"
          cy="180"
          r="34"
          className={
            focalActive
              ? 'fill-blue-600/10 dark:fill-sky-400/15 stroke-blue-600/45 dark:stroke-sky-400/45 transition-colors duration-300'
              : 'fill-white/60 dark:fill-white/[0.06] stroke-white/90 dark:stroke-white/[0.14] transition-colors duration-300'
          }
          strokeWidth="1.5"
        />
        <circle
          cx="600"
          cy="180"
          r="21"
          className="fill-none stroke-white/90 dark:stroke-white/[0.14]"
          strokeWidth="1"
        />
      </g>

      <FrostedInfinityTrack idPrefix="haforis-harmonic" {...props} />
    </svg>
  );
}
