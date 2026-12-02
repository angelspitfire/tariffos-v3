'use client';

import type { RefObject } from 'react';
import { NEURAL_STAGES, type LandingLoopSvgProps } from './landing-loop-data';

const NEURAL_COMET_PATH =
  'M 180 180 ' +
  'C 290 180, 320 96, 440 96 ' +
  'C 560 96, 610 180, 740 180 ' +
  'C 860 180, 910 120, 1020 180 ' +
  'C 910 245, 860 264, 740 264 ' +
  'C 610 264, 560 180, 440 264 ' +
  'C 320 264, 290 180, 180 180 Z';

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
      <defs>
        <linearGradient id="haforis-neural-comet" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--accent-brand)" stopOpacity="0" />
          <stop offset="55%" stopColor="var(--accent-brand)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--ink-primary)" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="haforis-neural-dot-glow">
          <stop offset="0%" stopColor="var(--accent-brand)" stopOpacity="0.55" />
          <stop offset="55%" stopColor="var(--accent-brand)" stopOpacity="0.2" />
          <stop offset="100%" stopColor="var(--accent-brand)" stopOpacity="0" />
        </radialGradient>
        <filter id="haforis-neural-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      {SECONDARY_EDGES.map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          className="stroke-border-subtle"
          strokeWidth="4"
          strokeLinecap="round"
          aria-hidden="true"
        />
      ))}

      <path
        d={NEURAL_COMET_PATH}
        fill="none"
        className="stroke-border-hairline"
        strokeWidth="14"
        strokeLinecap="round"
        transform="translate(0, 3)"
      />
      <path
        ref={pathRef}
        d={NEURAL_COMET_PATH}
        fill="none"
        className="stroke-surface-panel"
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
                className="fill-accent-soft"
              />
            ) : null}
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              className={`transition-colors duration-300 ${
                isActive
                  ? 'fill-surface-panel stroke-accent-brand'
                  : 'fill-surface-panel stroke-border-strong'
              }`}
              strokeWidth={isActive ? 2.5 : 1}
            />
            {stage ? (
              <circle
                cx={node.x}
                cy={node.y}
                r={4.5}
                className={isActive ? 'fill-accent-brand' : 'fill-ink-muted'}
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
              className={`font-mono text-[14px] transition-colors duration-200 ${
                isActive ? 'fill-ink-primary font-semibold' : 'fill-ink-secondary font-medium'
              }`}
            >
              <tspan x={stage.x} dy="0">{stage.labelTop}</tspan>
              {' '}
              <tspan x={stage.x} dy="15">{stage.labelBottom}</tspan>
            </text>
          </g>
        );
      })}

      <circle ref={glowRef} cx="180" cy="180" r="44" fill="url(#haforis-neural-dot-glow)" className="pointer-events-none" aria-hidden="true" />
      <circle ref={dotRef as RefObject<SVGCircleElement | null>} cx="180" cy="180" r="5.5" className="pointer-events-none fill-ink-primary" aria-hidden="true" />
    </svg>
  );
}
