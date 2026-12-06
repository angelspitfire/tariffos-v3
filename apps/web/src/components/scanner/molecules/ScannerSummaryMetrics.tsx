'use client';

import type { DeterministicTariffBatchResult } from '@tariffos/agent/client';
import { SCANNER_FINDING_LABELS, type ScannerAuditSummary } from '@/lib/scanner';

export interface ScannerSummaryMetricsProps {
  summary: ScannerAuditSummary;
  batch: DeterministicTariffBatchResult | null;
}

const FORMAT_LABELS: Record<ScannerAuditSummary['sourceFormat'], string> = {
  shopify_csv: 'Shopify Export CSV',
  generic_csv: 'CSV Genérico',
  generic_xlsx: 'Excel (.xlsx)',
};

export function ScannerSummaryMetrics({ summary, batch }: ScannerSummaryMetricsProps) {
  const cards = [
    { label: 'Filas auditadas', value: String(summary.totalRows), tone: 'text-ink-primary' },
    { label: 'Listas (sin hallazgos)', value: String(summary.validRows), tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: SCANNER_FINDING_LABELS.MISSING_HS_CODE, value: String(summary.missingHsCount), tone: 'text-amber-600 dark:text-amber-400' },
    { label: SCANNER_FINDING_LABELS.INVALID_HS_FORMAT, value: String(summary.invalidHsCount), tone: 'text-rose-600 dark:text-rose-400' },
    { label: SCANNER_FINDING_LABELS.MISSING_ORIGIN, value: String(summary.missingOriginCount), tone: 'text-orange-600 dark:text-orange-400' },
    { label: SCANNER_FINDING_LABELS.MISSING_COST_OR_VALUE, value: String(summary.missingCostCount), tone: 'text-violet-600 dark:text-violet-400' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <span>
          Archivo: <strong className="text-ink-primary">{summary.fileName}</strong> · Formato:{' '}
          <strong className="text-ink-primary">{FORMAT_LABELS[summary.sourceFormat]}</strong>
        </span>
        {batch ? (
          <span className="font-mono text-[11px] text-ink-muted">
            {batch.engineVersion} · sha256:{batch.inputHash.slice(0, 16)}…
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-border-subtle bg-surface-panel p-3.5"
          >
            <p className="truncate font-mono text-[11px] text-ink-muted">{card.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
