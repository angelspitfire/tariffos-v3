'use client';

import type { RefObject } from 'react';
import {
  LandingLoopDefs,
  type LandingLoopSvgProps,
  type LoopStage,
} from './LandingLoopStages';

const NEURAL_COMET_PATH =
  'M 180 180 ' +
  'C 290 180, 320 96, 440 96 ' +
  'C 560 96, 610 180, 740 180 ' +
  'C 860 180, 910 120, 1020 180 ' +
  'C 910 245, 860 264, 740 264 ' +
  'C 610 264, 560 180, 440 264 ' +
  'C 320 264, 290 180, 180 180 Z';

export const NEURAL_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'FACTURA',
    x: 180,
    y: 236,
    dotX: 180,
    dotY: 180,
    peak: 0.0,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'FILTRA',
    labelBottom: 'CAPÍTULOS SA',
    x: 440,
    y: 52,
    dotX: 440,
    dotY: 96,
    peak: 0.1569,
    align: 'start',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'RGI 1–6',
    x: 740,
    y: 136,
    dotX: 740,
    dotY: 180,
    peak: 0.3351,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'NCM 10 DÍGITOS',
    x: 1020,
    y: 236,
    dotX: 1020,
    dotY: 180,
    peak: 0.4977,
    align: 'end',
  },
];

const SECONDARY_EDGES = [
  'M 180 180 C 290 180, 320 180, 440 180',
  'M 180 180 C 290 180, 320 264, 440 264',
  'M 440 96 C 560 96, 610 96, 740 96',
  'M 440 180 C 560 180, 610 96, 740 96',
  'M 440 180 C 560 180, 610 264, 740 264',
  'M 740 96 C 860 96, 910 180, 1020 180',
  'M 740 264 C 860 264, 910 180, 1020 180',
] as const;

const NODES = [
  { x: 180, y: 180, r: 16, stageIdx: 0 },
  { x: 440, y: 96, r: 14, stageIdx: 1 },
  { x: 440, y: 180, r: 11, stageIdx: -1 },
  { x: 440, y: 264, r: 11, stageIdx: -1 },
  { x: 590, y: 138, r: 9, stageIdx: -1 },
  { x: 590, y: 222, r: 9, stageIdx: -1 },
  { x: 740, y: 96, r: 11, stageIdx: -1 },
  { x: 740, y: 180, r: 15, stageIdx: 2 },
  { x: 740, y: 264, r: 11, stageIdx: -1 },
  { x: 890, y: 146, r: 9, stageIdx: -1 },
  { x: 1020, y: 180, r: 17, stageIdx: 3 },
] as const;

/** Striking Option A: Animated RGI neural decision graph with glowing winning route. */
export function LandingNeuralGraphSvg({
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="group"
      aria-label="Grafo neural RGI de Haforis: ruta de decisión del Sistema Armonizado"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-neural" />

      {SECONDARY_EDGES.map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          className="stroke-white/65 dark:stroke-white/[0.08]"
          strokeWidth="6"
          strokeLinecap="round"
          aria-hidden="true"
        />
      ))}

      <path
        d={NEURAL_COMET_PATH}
        fill="none"
        className="stroke-black/[0.04] dark:stroke-black/30"
        strokeWidth="16"
        strokeLinecap="round"
        transform="translate(0, 4)"
      />
      <path
        ref={pathRef}
        d={NEURAL_COMET_PATH}
        fill="none"
        className="stroke-white/95 dark:stroke-white/[0.14]"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        ref={trailRef}
        d={NEURAL_COMET_PATH}
        fill="none"
        stroke="url(#haforis-neural-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-neural-blur)"
      />

      {NODES.map((node, idx) => {
        const isActive = node.stageIdx === activeStageIndex;
        const stage = node.stageIdx >= 0 ? NEURAL_STAGES[node.stageIdx] : undefined;
        const circles = (
          <>
            {isActive ? (
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r + 10}
                className="fill-blue-600/15 dark:fill-sky-400/20"
              />
            ) : null}
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              className={`transition-colors duration-300 ${
                isActive
                  ? 'fill-white dark:fill-slate-900 stroke-blue-600 dark:stroke-sky-400'
                  : 'fill-white/90 dark:fill-white/[0.10] stroke-black/[0.06] dark:stroke-white/[0.12]'
              }`}
              strokeWidth={isActive ? 2.5 : 1}
            />
            {stage ? (
              <circle
                cx={node.x}
                cy={node.y}
                r={4.5}
                className={isActive ? 'fill-blue-600 dark:fill-sky-400' : 'fill-ink-muted/40'}
              />
            ) : null}
          </>
        );

        if (!stage) {
          return (
            <g key={`${node.x}-${node.y}-${idx}`} data-neural-node={idx} aria-hidden="true">
              {circles}
            </g>
          );
        }

        return (
          <g
            key={stage.id}
            data-neural-node={idx}
            role="button"
            tabIndex={0}
            aria-label={`${stage.labelTop} ${stage.labelBottom}`}
            onClick={() => onJumpToStage(node.stageIdx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onJumpToStage(node.stageIdx);
              }
            }}
            className="cursor-pointer focus-visible:outline-2 focus-visible:outline-accent-brand focus-visible:outline-offset-4"
          >
            {circles}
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

      <circle
        ref={glowRef}
        cx="180"
        cy="180"
        r="44"
        fill="url(#haforis-neural-dot-glow)"
        className="pointer-events-none"
        aria-hidden="true"
      />
      <circle
        ref={dotRef as RefObject<SVGCircleElement | null>}
        cx="180"
        cy="180"
        r="5.5"
        className="pointer-events-none fill-ink-primary"
        aria-hidden="true"
      />
    </svg>
  );
}
