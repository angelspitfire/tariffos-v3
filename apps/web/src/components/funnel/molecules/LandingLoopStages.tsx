'use client';

import type { RefObject } from 'react';

export interface LoopStage {
  readonly id: string;
  readonly labelTop: string;
  readonly labelBottom: string;
  readonly x: number;
  readonly y: number;
  readonly dotX: number;
  readonly dotY: number;
  readonly peak: number;
  readonly align: 'start' | 'end';
}

export interface LandingLoopSvgProps {
  pathRef: RefObject<SVGPathElement | null>;
  trailRef: RefObject<SVGPathElement | null>;
  glowRef: RefObject<SVGCircleElement | null>;
  dotRef: RefObject<SVGCircleElement | SVGGElement | null>;
  activeStageIndex: number;
  onJumpToStage: (idx: number) => void;
}

export const FIGURE_EIGHT_PATH =
  'M 600 180 ' +
  'C 645 92, 710 55, 765 55 ' +
  'C 835 55, 890 110, 890 180 ' +
  'C 890 250, 835 305, 765 305 ' +
  'C 710 305, 645 268, 600 180 ' +
  'C 555 92, 490 55, 435 55 ' +
  'C 365 55, 310 110, 310 180 ' +
  'C 310 250, 365 305, 435 305 ' +
  'C 490 305, 555 268, 600 180 Z';

export const LOOP_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'EXPEDIENTE',
    x: 342,
    y: 174,
    dotX: 310,
    dotY: 180,
    peak: 0.75,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'DETECTA',
    labelBottom: 'VACÍOS TÉCNICOS',
    x: 560,
    y: 174,
    dotX: 590,
    dotY: 180,
    peak: 0.0,
    align: 'end',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'MOTOR RGI 1–6',
    x: 640,
    y: 174,
    dotX: 755,
    dotY: 55,
    peak: 0.125,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'DICTAMEN Y SÁBANA',
    x: 858,
    y: 174,
    dotX: 890,
    dotY: 180,
    peak: 0.25,
    align: 'end',
  },
] as const;

export function LandingLoopDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      <linearGradient id={`${idPrefix}-comet`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="var(--accent-brand)" stopOpacity="0" />
        <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.85" />
        <stop offset="100%" stopColor="var(--accent-brand)" stopOpacity="1" />
      </linearGradient>
      <radialGradient id={`${idPrefix}-dot-glow`}>
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
        <stop offset="55%" stopColor="var(--accent-brand)" stopOpacity="0.22" />
        <stop offset="100%" stopColor="var(--accent-brand)" stopOpacity="0" />
      </radialGradient>
      <filter id={`${idPrefix}-blur`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>
  );
}

export function LandingLoopStageNodes({
  stages = LOOP_STAGES,
  activeStageIndex,
  onJumpToStage,
}: {
  stages?: readonly LoopStage[];
  activeStageIndex: number;
  onJumpToStage: (idx: number) => void;
}) {
  return (
    <>
      {stages.map((stage, idx) => {
        const isActive = idx === activeStageIndex;
        return (
          <g
            key={stage.id}
            role="button"
            tabIndex={0}
            aria-label={`${stage.labelTop} ${stage.labelBottom}`}
            onClick={() => onJumpToStage(idx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onJumpToStage(idx);
              }
            }}
            className="cursor-pointer focus-visible:outline-2 focus-visible:outline-accent-brand focus-visible:outline-offset-4"
          >
            <circle
              cx={stage.dotX}
              cy={stage.dotY}
              r={isActive ? 4 : 2.5}
              className={
                isActive
                  ? 'fill-accent-brand transition-colors duration-200'
                  : 'fill-ink-muted/60 transition-colors duration-200'
              }
            />
            <text
              x={stage.x}
              y={stage.y}
              textAnchor={stage.align}
              className={`font-mono text-[12px] tracking-[0.05em] transition-opacity duration-200 ${
                isActive
                  ? 'fill-ink-primary font-semibold opacity-100'
                  : 'fill-ink-secondary opacity-50 hover:opacity-80'
              }`}
            >
              <tspan x={stage.x} dy="0">
                {stage.labelTop}
              </tspan>
              <tspan x={stage.x} dy="15">
                {stage.labelBottom}
              </tspan>
            </text>
          </g>
        );
      })}
    </>
  );
}

/** Shared frosted figure-eight track, comet glow, central Haforis crossbar, and stage nodes. */
export function FrostedInfinityTrack({
  idPrefix,
  runner = 'dot',
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps & { idPrefix: string; runner?: 'dot' | 'lupi' }) {
  const centerActive = activeStageIndex === 1 || activeStageIndex === 2;
  const isHitl = activeStageIndex === 1;
  const isRgi = activeStageIndex === 2;

  return (
    <>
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
        stroke={`url(#${idPrefix}-comet)`}
        strokeWidth="4.5"
        strokeLinecap="round"
        filter={`url(#${idPrefix}-blur)`}
      />
      <circle
        ref={glowRef}
        cx="600"
        cy="180"
        r="46"
        fill={`url(#${idPrefix}-dot-glow)`}
        aria-hidden="true"
      />
      <rect
        x="581"
        y="175"
        width="38"
        height="10"
        rx="5"
        className={
          centerActive
            ? 'fill-blue-600 dark:fill-sky-400 transition-colors duration-300'
            : 'fill-blue-600/50 dark:fill-sky-400/45 transition-colors duration-300'
        }
        aria-hidden="true"
      />
      {runner === 'lupi' ? (
        <g
          ref={dotRef as RefObject<SVGGElement | null>}
          data-lupi-runner="haforis"
          transform="translate(600, 180)"
          aria-hidden="true"
        >
          <g
            className={`transition-transform duration-300 ${isHitl ? '-rotate-6' : 'rotate-0'}`}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <rect
              x="-20"
              y="-10"
              width="40"
              height="20"
              rx="10"
              className="fill-surface-inverted stroke-white/25 dark:stroke-white/20"
              strokeWidth="1"
            />
            <circle cx="-7" cy="0" r="3.5" className="fill-white" />
            <circle
              cx="7"
              cy="0"
              r="3.5"
              className={`transition-colors duration-300 ${
                isHitl
                  ? 'fill-amber-400'
                  : isRgi
                    ? 'fill-sky-400'
                    : 'fill-accent-brand dark:fill-sky-400'
              }`}
            />
          </g>
        </g>
      ) : (
        <circle
          ref={dotRef as RefObject<SVGCircleElement | null>}
          cx="600"
          cy="180"
          r="5.5"
          className="fill-ink-primary"
          aria-hidden="true"
        />
      )}
      <LandingLoopStageNodes activeStageIndex={activeStageIndex} onJumpToStage={onJumpToStage} />
    </>
  );
}
