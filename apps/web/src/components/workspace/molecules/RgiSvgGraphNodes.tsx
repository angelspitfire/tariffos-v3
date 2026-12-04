'use client';

import { truncateSvgText, type RgiSvgGraphLayout } from '@/lib/workspace/rgi-diagram-layout';
import type { RgiDiagramStepNode } from '@/lib/workspace/rgi-diagram-model';

const HS_OR_HEADING_RE = /\b(?:\d{4}\.\d{2}(?:\.\d{2}(?:\.\d{2})?)?|(?:Subpartida|Partida|Capítulo)\s+\d{2,4}(?:\.\d{2})*)\b/i;
const RGI_TAG_RE = /^(RGI\s*[1-6](?:\s*[a-c])?)/i;

function resolveStepHeading(step: RgiDiagramStepNode): string {
  const fromConclusion = step.conclusion?.match(HS_OR_HEADING_RE)?.[0];
  if (fromConclusion) return fromConclusion;
  const fromApp = step.application.match(HS_OR_HEADING_RE)?.[0];
  if (fromApp) return fromApp;
  return truncateSvgText(step.conclusion ?? step.application, 18);
}

function resolveRgiTag(rule: string): string {
  const match = RGI_TAG_RE.exec(rule.trim());
  return match?.[1]?.toUpperCase() ?? truncateSvgText(rule, 14);
}

export interface RgiSvgGraphNodesProps {
  layout: RgiSvgGraphLayout;
  selectedId: string;
  glowId: string;
  onSelect: (id: string) => void;
}

/** Interactive SVG node boxes for the illuminated winning RGI path and diverging branches. */
export function RgiSvgGraphNodes({
  layout,
  selectedId,
  glowId,
  onSelect,
}: RgiSvgGraphNodesProps) {
  const t = layout.terminalNode;
  const probPct = t.winningProbabilityPct;
  const probWidth =
    probPct !== undefined
      ? Math.round(((t.width - 28) * Math.max(8, Math.min(100, probPct))) / 100)
      : 0;

  return (
    <>
      {layout.stepNodes.map((node) => {
        const active = selectedId === node.id;
        const summary = node.step.conclusion ?? node.step.application;
        const headingLabel = resolveStepHeading(node.step);
        const rawSubtitle = node.step.application || summary;
        const subtitle =
          rawSubtitle.trim().toLowerCase() === headingLabel.trim().toLowerCase()
            ? (node.step.note ?? 'Ruta óptima')
            : rawSubtitle;
        const rgiTag = resolveRgiTag(node.step.rule);
        const tagWidth = Math.max(40, rgiTag.length * 6.4 + 12);
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            data-winning-path="true"
            aria-label={`${headingLabel} (${rgiTag}): ${summary}`}
            onClick={() => onSelect(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(node.id);
              }
            }}
            className="cursor-pointer outline-none"
          >
            <title>{`${node.step.rule} — ${summary}`}</title>
            <rect
              x={node.x}
              y={node.y}
              width={node.width}
              height={node.height}
              rx={10}
              filter={active ? `url(#${glowId})` : undefined}
              className="fill-surface-panel stroke-emerald-500/80 dark:stroke-emerald-400/80"
              strokeWidth={active ? 2.2 : 1.5}
            />
            <circle cx={node.x + 18} cy={node.y + 19} r={8.5} fill="#10b981" />
            <text x={node.x + 18} y={node.y + 22.5} textAnchor="middle" className="fill-white font-mono text-[9.5px] font-bold">
              {node.step.index + 1}
            </text>
            <text x={node.x + 33} y={node.y + 23} className="fill-ink-primary font-mono text-[11px] font-bold">
              {truncateSvgText(headingLabel, 18)}
            </text>
            <text x={node.x + 12} y={node.y + 41} className="fill-ink-secondary text-[10px]">
              {truncateSvgText(subtitle, 25)}
            </text>
            <rect
              x={node.x + 12}
              y={node.y + 51}
              width={tagWidth}
              height={16}
              rx={4}
              className="fill-emerald-500/12 stroke-emerald-500/35"
              strokeWidth={0.8}
            />
            <text
              x={node.x + 12 + tagWidth / 2}
              y={node.y + 62}
              textAnchor="middle"
              className="fill-emerald-800 font-mono text-[9px] font-semibold dark:fill-emerald-300"
            >
              {rgiTag}
            </text>
          </g>
        );
      })}

      {layout.branchNodes.map((node) => {
        const active = selectedId === node.id;
        const isCand = node.branch.probabilityPct !== undefined;
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            data-winning-path="false"
            aria-label={`Rama alterna ${node.branch.hsCode}`}
            onClick={() => onSelect(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(node.id);
              }
            }}
            className="cursor-pointer outline-none"
          >
            <title>{`${node.branch.hsCode} (${node.branch.rule}): ${node.branch.reason}`}</title>
            <rect
              x={node.x}
              y={node.y}
              width={node.width}
              height={node.height}
              rx={8}
              strokeDasharray={isCand ? undefined : '3 2'}
              className={active ? 'fill-surface-panel stroke-accent-brand' : 'fill-surface-panel/85 stroke-border-strong'}
              strokeWidth={active ? 1.8 : 1.1}
            />
            <text x={node.x + 10} y={node.y + 19} className="fill-ink-primary font-mono text-[10.5px] font-semibold">
              {node.branch.hsCode}
            </text>
            {isCand ? (
              <text x={node.x + node.width - 10} y={node.y + 19} textAnchor="end" className="fill-amber-700 font-mono text-[9.5px] font-semibold dark:fill-amber-300">
                {node.branch.probabilityPct}%
              </text>
            ) : (
              <text x={node.x + node.width - 10} y={node.y + 19} textAnchor="end" className="fill-ink-subtle font-mono text-[9px]">
                ×
              </text>
            )}
            <text x={node.x + 10} y={node.y + 36} className="fill-ink-muted text-[9.5px]">
              {truncateSvgText(node.branch.title ?? node.branch.reason, 22)}
            </text>
          </g>
        );
      })}

      <g
        role="button"
        tabIndex={0}
        data-winning-path="true"
        aria-label={`Partida recomendada ${t.winningCode}`}
        onClick={() => onSelect(t.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(t.id);
          }
        }}
        className="cursor-pointer outline-none"
      >
        <title>{`Partida óptima ${t.winningCode}`}</title>
        <rect
          x={t.x}
          y={t.y}
          width={t.width}
          height={t.height}
          rx={11}
          filter={`url(#${glowId})`}
          className="fill-emerald-500/12 stroke-emerald-500 dark:fill-emerald-500/15 dark:stroke-emerald-400"
          strokeWidth={selectedId === t.id ? 2.5 : 2}
        />
        <text x={t.x + 14} y={t.y + 23} className="fill-emerald-900 font-mono text-[12.5px] font-bold dark:fill-emerald-100">
          {t.winningCode}
        </text>
        <text x={t.x + 14} y={t.y + 39} className="fill-emerald-800 text-[9.5px] font-semibold dark:fill-emerald-300">
          {probPct !== undefined ? `Mayor probabilidad · ${probPct}%` : 'Mayor probabilidad'}
        </text>
        <rect x={t.x + 14} y={t.y + 49} width={t.width - 28} height={6} rx={3} className="fill-emerald-950/15 dark:fill-emerald-100/15" />
        {probWidth > 0 ? (
          <rect x={t.x + 14} y={t.y + 49} width={probWidth} height={6} rx={3} fill="#10b981" />
        ) : null}
      </g>
    </>
  );
}
