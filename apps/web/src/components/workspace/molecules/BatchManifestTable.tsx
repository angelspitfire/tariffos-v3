'use client';

import type { KeyboardEvent } from 'react';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import { formatCurrencyAmount } from '@/lib/workspace/format-locale';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { StatusPill } from '../atoms/StatusPill';

const VIRTUALIZE_ROW_THRESHOLD = 50;

export function BatchManifestTable({
  items,
  selectedLine,
  onSelectLine,
}: {
  items: readonly A2UIBatchItem[];
  selectedLine: number | null;
  onSelectLine: (lineNumber: number) => void;
}) {
  const rowContentVisibility =
    items.length > VIRTUALIZE_ROW_THRESHOLD
      ? '[content-visibility:auto] [contain-intrinsic-size:auto_48px]'
      : '';

  const handleRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, lineNumber: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectLine(lineNumber);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface-panel shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle bg-surface-muted text-xs font-medium text-ink-muted">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Mercancía / SKU</th>
              <th className="px-3 py-2">Partida SA</th>
              <th className="px-3 py-2">Confianza</th>
              <th className="px-3 py-2">AV</th>
              <th className="px-3 py-2">FOB</th>
              <th className="px-3 py-2">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-hairline">
            {items.map((item) => {
              const isSelected = selectedLine === item.lineNumber;
              return (
                <tr
                  key={item.lineNumber}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => onSelectLine(item.lineNumber)}
                  onKeyDown={(e) => handleRowKeyDown(e, item.lineNumber)}
                  className={`cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none focus-visible:ring-inset ${rowContentVisibility} ${
                    isSelected ? 'bg-accent-soft' : 'hover:bg-surface-hover'
                  }`}
                >
                  <td className="px-3 py-2 font-mono text-ink-muted tabular-nums">{item.lineNumber}</td>
                  <td className="max-w-64 px-3 py-2">
                    <div className="truncate font-medium text-ink-primary">{item.description}</div>
                    {item.skuOrRef ? (
                      <div className="font-mono text-[10px] text-ink-muted">{item.skuOrRef}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <CopyHsButton hsCode={item.hsCode} size="sm" />
                  </td>
                  <td className="px-3 py-2">
                    {item.confidenceLevel || typeof item.confidencePct === 'number' ? (
                      <ConfidenceBadge label={item.confidenceLevel} pct={item.confidencePct} />
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums">{item.adValoremPercent}%</td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {formatCurrencyAmount(item.currencyCode, item.fobValue, {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="px-3 py-2">
                    <StatusPill
                      variant={item.status}
                      label={item.merceologyStatus === 'PENDING_MERCEOLOGY' ? 'Pendiente Merceología' : undefined}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
