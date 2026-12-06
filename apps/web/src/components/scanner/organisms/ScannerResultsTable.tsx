'use client';

import type { DeterministicTariffBatchResult } from '@tariffos/agent/client';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { ScannerRow } from '@/lib/scanner';
import { ScannerFindingBadge } from '../atoms/ScannerFindingBadge';

export interface ScannerResultsTableProps {
  rows: ScannerRow[];
  batch: DeterministicTariffBatchResult | null;
  onAutoclassify: () => void;
}

export function ScannerResultsTable({
  rows,
  batch,
  onAutoclassify,
}: ScannerResultsTableProps) {
  const classifyCount = rows.filter(
    (r) => r.findings.includes('MISSING_HS_CODE') || r.findings.includes('INVALID_HS_FORMAT'),
  ).length;
  const ctaCount = classifyCount > 0 ? classifyCount : rows.length;
  const ctaLabel =
    ctaCount > 50
      ? `Autoclasificar primeras 50 de ${ctaCount} filas con Haforis RGI 1–6`
      : `Autoclasificar estas ${ctaCount} filas con Haforis RGI 1–6`;
  const batchByLine = new Map(batch?.items.map((item) => [item.lineNumber, item]) ?? []);

  return (
    <section className="rounded-3xl border border-border-subtle bg-surface-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
        <div className="space-y-0.5">
          <h3 className="text-base font-semibold text-ink-primary">
            Auditoría aduanera por línea
          </h3>
          {batch ? (
            <p className="text-xs text-ink-secondary tabular-nums">
              Base CIF determinista: <strong>${batch.totals.customsValue.toFixed(2)}</strong> · Tributos estimados (IVA/tasa base):{' '}
              <strong>${batch.totals.totalTaxes.toFixed(2)}</strong>
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onAutoclassify}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-accent-brand px-5 text-sm font-semibold text-ink-on-accent hover:bg-accent-brand-hover transition-colors cursor-pointer"
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-border-subtle bg-surface-muted/60 text-xs text-ink-secondary">
            <tr>
              <th className="px-4 py-3 font-medium">SKU</th>
              <th className="px-4 py-3 font-medium">Descripción</th>
              <th className="px-4 py-3 font-medium">HS Code</th>
              <th className="px-4 py-3 font-medium">Origen</th>
              <th className="px-4 py-3 font-medium text-right">Valor</th>
              <th className="px-4 py-3 font-medium">Hallazgos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {rows.slice(0, 100).map((row) => {
              const resolved = batchByLine.get(row.lineNumber);
              const displayValue = resolved
                ? `$${resolved.invoiceAmount.toFixed(2)}`
                : row.unitValue !== null
                  ? `$${row.unitValue.toFixed(2)}`
                  : '—';
              return (
                <tr key={`${row.lineNumber}-${row.sku}`} className="hover:bg-surface-hover/40">
                  <td className="px-4 py-3 font-mono text-xs text-ink-primary whitespace-nowrap">
                    {row.sku}
                  </td>
                  <td className="px-4 py-3 text-ink-primary max-w-[260px] truncate">
                    {row.description}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-secondary whitespace-nowrap">
                    {row.hsCode || '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-secondary whitespace-nowrap">
                    {row.originCode || '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-primary whitespace-nowrap">
                    {displayValue}
                  </td>
                  <td className="px-4 py-3">
                    {row.findings.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Válido</span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {row.findings.map((code) => (
                          <ScannerFindingBadge key={code} code={code} />
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 100 ? (
        <div className="border-t border-border-hairline bg-surface-muted/40 px-5 py-2.5 text-xs text-ink-muted tabular-nums">
          Mostrando las primeras 100 de {rows.length} filas auditadas.
        </div>
      ) : null}
    </section>
  );
}
