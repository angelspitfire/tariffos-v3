'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import type { BatchItemConfirmation } from '@/lib/workspace/types';
import { buildDefaultMerceologicalSheet } from '@/lib/workspace/merceological-helpers';
import { formatCurrencyAmount } from '@/lib/workspace/format-locale';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { StatusPill } from '../atoms/StatusPill';
import { BatchItemAlternativesPanel } from '../molecules/BatchItemAlternativesPanel';
import { InspectorClarifyingQuestions } from '../molecules/InspectorClarifyingQuestions';
import { MerceologicalSheetCard } from '../molecules/MerceologicalSheetCard';

export type { BatchItemConfirmation };

interface BatchItemInspectorProps {
  item: A2UIBatchItem;
  onConfirm: (update: BatchItemConfirmation) => void;
  onReclassify?: (answers: Record<string, string>) => Promise<void>;
  isReclassifying?: boolean;
}

export function BatchItemInspector({
  item,
  onConfirm,
  onReclassify,
  isReclassifying = false,
}: BatchItemInspectorProps) {
  const [draftHsCode, setDraftHsCode] = useState<string | null>(null);
  const [draftAdValorem, setDraftAdValorem] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>(item.operatorAnswers ?? {});
  const [showFullSheet, setShowFullSheet] = useState(false);

  const hsCode = draftHsCode ?? item.hsCode;
  const adValoremPercent = draftAdValorem ?? item.adValoremPercent;
  const questions = item.clarifyingQuestions ?? [];
  const hasQuestions = questions.length > 0;
  const hasConfidence = Boolean(item.confidenceLevel || typeof item.confidencePct === 'number');
  const shouldShowSheet = showFullSheet || (item.status === 'needs_review' && !hasQuestions);
  const sheet = item.merceologicalSheet ?? buildDefaultMerceologicalSheet(item.description);

  const handleApplyHsCode = (nextCode: string) => {
    setDraftHsCode(nextCode);
    const matched = item.candidates?.find((c) => c.hsCode === nextCode);
    setDraftAdValorem(matched ? matched.adValoremPercent : null);
  };

  const confirmPayload = () =>
    onConfirm({ hsCode, adValoremPercent, legalRegime: item.legalRegime, answers });

  return (
    <div
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          const sheetForm = shouldShowSheet ? e.currentTarget.querySelector('form') : null;
          if (sheetForm) {
            sheetForm.requestSubmit();
          } else {
            confirmPayload();
          }
        }
      }}
      className="space-y-3 rounded-card border border-border-subtle bg-surface-panel p-4 shadow-[var(--shadow-workspace-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div data-testid="batch-inspector-header" className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-ink-muted">
            <span>Línea #{item.lineNumber} {item.skuOrRef ? `· ${item.skuOrRef}` : ''} · {item.sourceDoc}</span>
            {hasConfidence ? <ConfidenceBadge label={item.confidenceLevel} pct={item.confidencePct} /> : null}
            <StatusPill variant={item.status} />
          </div>
          <p className="text-sm font-semibold text-ink-primary">{item.description}</p>
        </div>
        <button
          type="button"
          onClick={confirmPayload}
          title="Confirmar ítem (Ctrl/⌘ + Enter)"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none active:translate-y-px"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Confirmar ítem</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 border-t border-border-hairline pt-2 text-xs sm:grid-cols-3">
        <label className="block space-y-1">
          <span className="text-[11px] text-ink-muted">Código HS</span>
          <input
            type="text"
            name="hsCode"
            spellCheck={false}
            translate="no"
            value={hsCode}
            onChange={(e) => setDraftHsCode(e.target.value)}
            className="w-full rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 font-mono text-base sm:text-xs font-semibold text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          />
        </label>
        <div>
          <div className="text-[11px] text-ink-muted">Cantidad / FOB</div>
          <div className="mt-1.5 font-mono text-ink-primary tabular-nums">
            {item.fobValue > 0
              ? `${item.quantityText} · ${formatCurrencyAmount(item.currencyCode, item.fobValue)}`
              : item.quantityText}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-ink-muted">Tributos / Régimen</div>
          <div className="mt-1.5 font-mono text-ink-primary tabular-nums">
            AV {adValoremPercent}% · IVA {item.vatPercent}% · {item.legalRegime}
          </div>
        </div>
      </div>

      {item.confidenceReason ? (
        <p className="rounded-lg bg-surface-muted/60 px-3 py-2 text-xs leading-relaxed text-ink-secondary">
          {item.confidenceReason}
        </p>
      ) : null}

      {hasQuestions ? (
        <InspectorClarifyingQuestions
          lineNumber={item.lineNumber}
          confidencePct={item.confidencePct}
          questions={questions}
          answers={answers}
          onChangeAnswer={(qId, val) => setAnswers((prev) => ({ ...prev, [qId]: val }))}
          onReclassify={onReclassify ? () => void onReclassify(answers) : undefined}
          isReclassifying={isReclassifying}
        />
      ) : null}

      <BatchItemAlternativesPanel
        item={item}
        currentHsCode={hsCode}
        onApplyHsCode={handleApplyHsCode}
        defaultExpanded={false}
      />

      {!shouldShowSheet ? (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setShowFullSheet(true)}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <span>Editar ficha merceológica de 7 atributos</span>
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : (
        <MerceologicalSheetCard
          component={{
            type: 'merceological_sheet',
            id: `batch-sheet-${item.lineNumber}`,
            mode: 'hitl_validation',
            title: `Ficha Merceológica · Línea #${item.lineNumber}`,
            sheet,
          }}
          onSubmit={(updatedSheet) =>
            onConfirm({ hsCode, adValoremPercent, legalRegime: item.legalRegime, answers, merceologicalSheet: updatedSheet })
          }
        />
      )}
    </div>
  );
}
