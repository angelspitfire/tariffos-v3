'use client';

import { CheckCircle2 } from 'lucide-react';
import type {
  A2UIDisambiguationOption,
  A2UIMerceologicalSheet,
  CanvasTabType,
} from '@tariffos/shared-types';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import type { DossierSealState } from '@/lib/workspace/seal-state';
import { useOptionalCanvasActions } from '../context/CanvasActionsContext';
import { DisambiguationCard } from '../molecules/DisambiguationCard';
import { DocumentSummaryCard } from '../molecules/DocumentSummaryCard';
import { LegalNoticeCard } from '../molecules/LegalNoticeCard';
import { MerceologicalSheetCard } from '../molecules/MerceologicalSheetCard';
import { QuestionnaireCard } from '../molecules/QuestionnaireCard';
import { VerdictCard } from '../molecules/VerdictCard';

export interface InlineCardActions {
  onOpenCanvasTab: (msg: WorkspaceMessage, tab: CanvasTabType) => void;
  onExportPdf: (msg: WorkspaceMessage) => void;
  onSaveSku: (msg: WorkspaceMessage) => void;
  onSubmitSheet: (sheet: A2UIMerceologicalSheet) => void;
  onAcceptTentative: (hsCode: string) => void;
  onSubmitQuestionnaire: (answers: Record<string, string>) => void;
  onSelectDisambiguation: (opt: A2UIDisambiguationOption) => void;
  onSendFollowUp?: (prompt: string) => void;
  resolveSealState?: (hsCode: string) => DossierSealState | undefined;
  canSeal?: boolean;
  clientRef?: string | null;
  onChangeClientRef?: (nextValue: string | null) => void;
  onSealAndExport?: (msg: WorkspaceMessage, hsCode: string) => void;
  onRequestReview?: (msg: WorkspaceMessage) => void;
}

function SealedInterrogationPill({ statusLabel, title }: { statusLabel: string; title: string }) {
  return (
    <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted/70 px-3 py-1 text-[11px] text-ink-secondary">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
      <span className="font-medium text-ink-primary">{statusLabel}</span>
      <span aria-hidden="true" className="text-ink-subtle">
        ·
      </span>
      <span className="truncate text-ink-muted">{title}</span>
    </div>
  );
}

export function ThreadInlineCards({
  message,
  actions,
  isHistorical = false,
}: {
  message: WorkspaceMessage;
  actions: InlineCardActions;
  isHistorical?: boolean;
}) {
  const canvasActions = useOptionalCanvasActions();
  const isDesktopLg = canvasActions?.isDesktopLg ?? true;
  const canvasOpen = Boolean(
    canvasActions?.showCanvas &&
      canvasActions?.hasCanvas &&
      (isDesktopLg || canvasActions?.mobilePane === 'canvas'),
  );
  const envelope = message.envelope;
  if (!envelope || envelope.inlineComponents.length === 0) return null;

  const hasInterrogationCard = envelope.inlineComponents.some(
    (c) =>
      c.type === 'questionnaire' ||
      c.type === 'disambiguation' ||
      (c.type === 'merceological_sheet' && c.mode === 'hitl_validation'),
  );
  const isGatheringInput =
    hasInterrogationCard &&
    (envelope.workflowState === 'needs_input' ||
      envelope.classificationStatus === 'needs_details' ||
      envelope.classificationStatus === 'needs_disambiguation');
  const visibleComponents = isGatheringInput
    ? envelope.inlineComponents.filter((c) => c.type !== 'verdict' && c.type !== 'legal_notice')
    : envelope.inlineComponents;

  const hasVerdict = visibleComponents.some((c) => c.type === 'verdict');
  const hasLegalNotice = visibleComponents.some((c) => c.type === 'legal_notice');
  const dossier = envelope.canvasComponents.find((c) => c.type === 'dossier');
  const batchManifest = envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
  const batchClassifiedCount = batchManifest?.items.filter((i) => i.status === 'classified').length ?? 0;
  const batchPendingCount = batchManifest?.items.filter((i) => i.status === 'needs_review').length ?? 0;
  const hasUnresolvedGaps = Boolean(dossier?.unresolved?.some((item) => item.trim().length > 0));
  const isPreliminary =
    envelope.classificationStatus === 'needs_details' ||
    envelope.workflowState === 'proposed_review' ||
    hasUnresolvedGaps;

  return (
    <div className="mt-3 space-y-3">
      {visibleComponents.map((comp) => {
        switch (comp.type) {
          case 'verdict': {
            const sealAndExport = actions.onSealAndExport;
            return (
              <VerdictCard
                key={comp.id}
                verdict={comp}
                sealState={actions.resolveSealState?.(comp.hsCode)}
                canSeal={actions.canSeal}
                canvasOpen={canvasOpen}
                isPreliminary={isPreliminary}
                hasLegalNotice={hasLegalNotice}
                clientRef={actions.clientRef}
                onChangeClientRef={actions.onChangeClientRef}
                onSealAndExport={sealAndExport ? () => sealAndExport(message, comp.hsCode) : undefined}
                onRequestReview={() => actions.onRequestReview?.(message)}
                onOpenDossier={() => actions.onOpenCanvasTab(message, 'dossier')}
                onOpenCalculator={() => actions.onOpenCanvasTab(message, 'calculator')}
                onExportPdf={() => actions.onExportPdf(message)}
                onSaveSku={() => actions.onSaveSku(message)}
                onOpenRgi={() => actions.onOpenCanvasTab(message, 'rgi_comparator')}
              />
            );
          }
          case 'merceological_sheet':
            if (isHistorical && comp.mode !== 'confirmed_summary') {
              return <SealedInterrogationPill key={comp.id} statusLabel="Ficha confirmada" title={comp.title} />;
            }
            return (
              <MerceologicalSheetCard
                key={comp.id}
                component={comp}
                tentativeProposal={envelope.decision?.tentativeProposal}
                onAcceptTentative={actions.onAcceptTentative}
                onSubmit={actions.onSubmitSheet}
              />
            );
          case 'questionnaire':
            if (isHistorical) {
              return <SealedInterrogationPill key={comp.id} statusLabel="Datos confirmados" title={comp.title} />;
            }
            return (
              <QuestionnaireCard
                key={comp.id}
                component={comp}
                onSubmit={actions.onSubmitQuestionnaire}
              />
            );
          case 'disambiguation':
            if (isHistorical) {
              return (
                <SealedInterrogationPill key={comp.id} statusLabel="Selección registrada" title={comp.question} />
              );
            }
            return (
              <DisambiguationCard
                key={comp.id}
                component={comp}
                onSelect={actions.onSelectDisambiguation}
              />
            );
          case 'legal_notice': {
            const hasMandatoryPermit = comp.requiredPermits.some((p) => p.mandatory);
            return (
              <LegalNoticeCard
                key={comp.id}
                component={comp}
                defaultCollapsed={
                  comp.severity === 'restricted' || hasMandatoryPermit
                    ? false
                    : hasVerdict
                      ? true
                      : undefined
                }
              />
            );
          }
          case 'document_summary':
            return (
              <DocumentSummaryCard
                key={comp.id}
                component={comp}
                classifiedCount={batchClassifiedCount}
                pendingCount={batchPendingCount}
                onOpenBatch={() => actions.onOpenCanvasTab(message, 'batch_manifest')}
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
