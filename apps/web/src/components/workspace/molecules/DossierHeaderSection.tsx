'use client';

import { BookmarkPlus, FileDown, HelpCircle } from 'lucide-react';
import type { A2UIDossierComponent, DossierReviewStatus } from '@tariffos/shared-types';
import { ConfidenceBadge } from '../atoms/ConfidenceBadge';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { StatusPill } from '../atoms/StatusPill';

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export function DossierHeaderSection({
  dossier,
  isApproved,
  reviewStatus,
  pendingQuestionsCount = 0,
  onJumpToQuestions,
  onSaveSku,
  onExportClick,
}: {
  dossier: A2UIDossierComponent;
  isApproved: boolean;
  reviewStatus?: DossierReviewStatus;
  pendingQuestionsCount?: number;
  onJumpToQuestions?: () => void;
  onSaveSku?: () => void;
  onExportClick: () => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-ink-primary">Dictamen Técnico</h2>
          <span className="rounded-md border border-border-subtle bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted">
            {dossier.jurisdictionName}
          </span>
          {reviewStatus ? (
            <StatusPill
              variant={reviewStatus}
              label={dossier.merceologyStatus === 'PENDING_MERCEOLOGY' ? 'Pendiente Merceología' : undefined}
            />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyHsButton hsCode={dossier.hsCode} size="lg" />
          <ConfidenceBadge label={dossier.confidenceLevel} pct={dossier.confidencePct} />
          {dossier.statisticalUnit ? (
            <span className="rounded-md border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-secondary">
              UF: {dossier.statisticalUnit}
            </span>
          ) : null}
          {pendingQuestionsCount > 0 ? (
            <button
              type="button"
              onClick={onJumpToQuestions}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-500/20 dark:text-amber-200 ${FOCUS_RING}`}
            >
              <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {pendingQuestionsCount} {pendingQuestionsCount === 1 ? 'duda por confirmar' : 'dudas por confirmar'}
              </span>
            </button>
          ) : null}
        </div>
        <p className="max-w-[72ch] text-sm font-medium leading-relaxed text-ink-primary">
          {dossier.officialDescription}
        </p>
        {dossier.confidenceReason ? (
          <p className="max-w-[72ch] text-xs leading-relaxed text-ink-muted">
            {dossier.confidenceReason}
          </p>
        ) : null}
      </div>

      <div className="no-print flex flex-wrap gap-1.5">
        {onSaveSku ? (
          <button
            type="button"
            onClick={onSaveSku}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Guardar SKU
          </button>
        ) : null}
        <button
          type="button"
          onClick={onExportClick}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-[background-color,box-shadow] ${FOCUS_RING} ${
            isApproved
              ? 'bg-accent-brand text-white shadow-[var(--shadow-btn-lit)] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)]'
              : 'border border-border-subtle bg-surface-panel text-ink-primary hover:bg-surface-hover'
          }`}
        >
          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
          Descargar PDF
        </button>
      </div>
    </header>
  );
}
