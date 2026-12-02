'use client';

import { truncateSvgText, type RgiSvgGraphLayout } from '@/lib/workspace/rgi-diagram-layout';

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
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            data-winning-path="true"
            aria-label={`${node.step.rule}: ${summary}`}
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
            <circle cx={node.x + 18} cy={node.y + 20} r={9} fill="#10b981" />
            <text x={node.x + 18} y={node.y + 23.5} textAnchor="middle" className="fill-white font-mono text-[10px] font-bold">
              {node.step.index + 1}
            </text>
            <text x={node.x + 34} y={node.y + 24} className="fill-emerald-800 font-mono text-[11px] font-bold dark:fill-emerald-300">
              {truncateSvgText(node.step.rule, 16)}
            </text>
            <text x={node.x + 12} y={node.y + 44} className="fill-ink-secondary text-[10px]">
              {truncateSvgText(summary, 24)}
            </text>
            <text x={node.x + 12} y={node.y + 58} className="fill-ink-muted font-mono text-[9px]">
              {truncateSvgText(node.step.note ?? 'Ruta óptima', 24)}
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
