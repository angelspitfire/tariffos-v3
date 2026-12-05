'use client';

import type {
  AdminAiQualityDecisionStats,
  AdminAiQualityModelStat,
} from '@tariffos/shared-types';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';

export function AiQualitySummaryCards({
  stats,
  decisionStats,
}: {
  stats: AdminAiQualityModelStat[];
  decisionStats?: AdminAiQualityDecisionStats | null;
}) {
  if (stats.length === 0 && (!decisionStats || decisionStats.trackedCount === 0)) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {decisionStats && decisionStats.trackedCount > 0 ? (
        <FunnelCard padding="p-4" className="space-y-1.5 border-accent/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-accent-ink">
              System One · Decision Model
            </span>
            <span className="text-[11px] font-mono text-ink-muted">
              {decisionStats.trackedCount} rutas
            </span>
          </div>
          <div className="text-xs font-mono font-bold text-ink-primary">
            Latencia media: {decisionStats.avgLatencyMs} ms
          </div>
          <div className="flex items-center justify-between text-[11px] text-ink-secondary pt-1">
            <span>Grounding evitado: <strong>{decisionStats.groundingSkippedCount}</strong></span>
            <span>Deep escalado: <strong>{decisionStats.deepEscalatedCount}</strong></span>
          </div>
        </FunnelCard>
      ) : null}
      {stats.map((stat) => (
        <FunnelCard key={`${stat.provider}-${stat.model}`} padding="p-4" className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-accent-ink">
              {stat.provider}
            </span>
            <span className="text-[11px] font-mono text-ink-muted">{stat.count} casos</span>
          </div>
          <div className="text-xs font-mono font-bold text-ink-primary truncate" title={stat.model}>
            {stat.model}
          </div>
          <div className="flex items-center justify-between text-[11px] text-ink-secondary pt-1">
            <span>Confianza media: <strong>{stat.avgConfidencePct}%</strong></span>
            <span>Verificado DB: <strong>{stat.verifiedRatePct}%</strong></span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted border-t border-border-hairline pt-1.5">
            <span>Prom: <strong className="text-ink-primary">${(stat.avgCostUsd ?? 0).toFixed(4)}</strong>/clasif.</span>
            <span>Total: <strong className="text-ink-primary">${(stat.totalCostUsd ?? 0).toFixed(4)}</strong></span>
          </div>
        </FunnelCard>
      ))}
    </div>
  );
}
