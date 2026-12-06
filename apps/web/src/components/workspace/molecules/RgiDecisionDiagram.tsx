'use client';

import { useId, useState } from 'react';
import { GitBranch } from 'lucide-react';
import type {
  A2UIComparisonCandidate,
  A2UIRejectedAlternative,
  A2UIRgiPathStep,
} from '@tariffos/shared-types';
import { buildRgiSvgLayout } from '@/lib/workspace/rgi-diagram-layout';
import { buildRgiDiagramModel } from '@/lib/workspace/rgi-diagram-model';
import { RgiSelectedNodeBar, type SelectedRgiGraphNode } from './RgiSelectedNodeBar';
import { RgiSvgGraphNodes } from './RgiSvgGraphNodes';

export interface RgiDecisionDiagramProps {
  hsCode: string;
  confidencePct?: number;
  rgiSteps: readonly A2UIRgiPathStep[];
  candidates?: readonly A2UIComparisonCandidate[];
  rejectedAlternatives?: readonly A2UIRejectedAlternative[];
  flagsCount?: number;
  unresolvedCount?: number;
  variant?: 'compact' | 'detailed';
  onOpenRgi?: () => void;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
  embedded?: boolean;
}

const MAX_COMPACT_STEPS = 4;
const MAX_COMPACT_BRANCHES = 2;
const MAX_DETAILED_BRANCHES = 4;

export function RgiDecisionDiagram({
  hsCode,
  confidencePct,
  rgiSteps,
  candidates,
  rejectedAlternatives,
  flagsCount = 0,
  unresolvedCount = 0,
  variant = 'compact',
  onOpenRgi,
  onAdoptCandidate,
  embedded = false,
}: RgiDecisionDiagramProps) {
  const uid = useId().replace(/:/g, '');
  const [selectedId, setSelectedId] = useState<string>('terminal-winning');
  const [diagramExpanded, setDiagramExpanded] = useState(false);

  if (rgiSteps.length === 0) return null;

  const isDetailed = variant === 'detailed';
  const collapsibleEmbedded = embedded && !isDetailed;
  const showGraph = !collapsibleEmbedded || diagramExpanded;
  const compactSteps = rgiSteps.slice(0, MAX_COMPACT_STEPS);
  const rgiChainLabel = compactSteps.map((s) => s.rule).join(' → ');
  const model = buildRgiDiagramModel({
    hsCode,
    confidencePct,
    rgiSteps: isDetailed ? rgiSteps : rgiSteps.slice(0, MAX_COMPACT_STEPS),
    candidates,
    rejectedAlternatives,
  });
  const layout = buildRgiSvgLayout(model, isDetailed ? MAX_DETAILED_BRANCHES : MAX_COMPACT_BRANCHES);
  const glowId = `rgi-glow-${uid}`;
  const winArrowId = `rgi-arrow-win-${uid}`;
  const divArrowId = `rgi-arrow-div-${uid}`;

  const allNodes: SelectedRgiGraphNode[] = [
    ...layout.stepNodes,
    layout.terminalNode,
    ...layout.branchNodes,
  ];
  const selectedNode = allNodes.find((n) => n.id === selectedId) ?? layout.terminalNode;

  return (
    <section className={embedded ? (showGraph ? 'px-5 py-4' : 'px-5 py-3') : 'rounded-xl border border-border-subtle bg-surface-panel p-4 shadow-xs'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
            <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {isDetailed ? 'Recorrido RGI (1 → 6)' : collapsibleEmbedded && !showGraph ? 'Recorrido RGI:' : 'Diagrama de decisión RGI'}
          </h3>
          {collapsibleEmbedded && !showGraph ? (
            <span className="truncate font-mono text-[11px] font-medium text-ink-primary">{rgiChainLabel}</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]" aria-hidden="true" />
              Ruta óptima iluminada
            </span>
          )}
        </div>
        <div className="no-print flex shrink-0 items-center gap-1.5">
          {collapsibleEmbedded ? (
            <button
              type="button"
              aria-expanded={diagramExpanded}
              onClick={() => setDiagramExpanded((p) => !p)}
              className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              {diagramExpanded ? 'Ocultar diagrama' : 'Ver diagrama'}
            </button>
          ) : null}
          {onOpenRgi ? (
            <button
              type="button"
              onClick={onOpenRgi}
              className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-accent-ink transition-colors hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              Ver comparador completo
            </button>
          ) : null}
        </div>
      </div>

      {showGraph ? (
        <>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border-hairline bg-surface-muted/45 p-2 [background-image:radial-gradient(color-mix(in_srgb,var(--color-border-strong)_45%,transparent)_1px,transparent_1px)] [background-size:14px_14px]">
            <svg
              role="img"
              aria-label={`Diagrama de decisión RGI de ${model.winningCode}`}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              style={isDetailed ? { minWidth: `${Math.min(layout.width, 620)}px` } : undefined}
              className="block h-auto w-full select-none"
            >
              <defs>
                <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <marker id={winArrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#10b981" />
                </marker>
                <marker id={divArrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M 0 2 L 8 5 L 0 8 z" className="fill-ink-subtle" />
                </marker>
              </defs>

              {layout.edges.map((edge) => (
                <path
                  key={edge.id}
                  d={edge.d}
                  fill="none"
                  data-winning-edge={edge.isWinningPath ? 'true' : 'false'}
                  stroke={edge.isWinningPath ? '#10b981' : undefined}
                  strokeWidth={edge.isWinningPath ? 2.5 : 1.3}
                  strokeDasharray={edge.isWinningPath ? undefined : '4 3'}
                  markerEnd={`url(#${edge.isWinningPath ? winArrowId : divArrowId})`}
                  className={edge.isWinningPath ? '' : 'stroke-border-strong opacity-80'}
                />
              ))}

              <RgiSvgGraphNodes
                layout={layout}
                selectedId={selectedNode.id}
                glowId={glowId}
                onSelect={setSelectedId}
              />
            </svg>
          </div>

          <RgiSelectedNodeBar
            node={selectedNode}
            flagsCount={flagsCount}
            unresolvedCount={unresolvedCount}
            onAdoptCandidate={onAdoptCandidate}
          />
        </>
      ) : null}
    </section>
  );
}
