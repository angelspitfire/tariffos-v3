'use client';

import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  A2UIBatchManifestComponent,
  AgencyMemberSummary,
  AgencyRole,
  ApprovalWorkflowMode,
  JurisdictionConfig,
  ProcessActivityEvent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import { batchItemToDossier } from '@/lib/workspace/batch-item-dossier';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import type { BatchItemConfirmation } from './BatchItemInspector';
import { DossierView } from './DossierView';

export interface BatchItemDossierDetailProps {
  batch: A2UIBatchManifestComponent;
  lineNumber: number;
  jurisdiction: JurisdictionConfig;
  profile: UserProfileSettings;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  processEvents?: readonly ProcessActivityEvent[];
  onBackToBatch: () => void;
  onSelectLine: (lineNumber: number) => void;
  onConfirmBatchItem: (lineNumber: number, update: BatchItemConfirmation) => void;
  onRequestDossierReview: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
  onSaveSku: () => void;
  onSaveSignature: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf: () => void;
  onOpenRgi: () => void;
  onDecideFiscalProposal?: (proposalId: string, decision: 'approved' | 'rejected', lineNumber?: number) => void | boolean | Promise<void | boolean>;
}

export function BatchItemDossierDetail({
  batch, lineNumber, jurisdiction, profile, workflowMode, agencyRole, teamMembers,
  assignedToUserId, processEvents, onBackToBatch, onSelectLine, onConfirmBatchItem,
  onRequestDossierReview, onChangeWorkflowMode, onReevaluateSpecs, onSaveSku, onSaveSignature,
  onExportPdf, onOpenRgi, onDecideFiscalProposal,
}: BatchItemDossierDetailProps) {
  const currentIdx = batch.items.findIndex((i) => i.lineNumber === lineNumber);
  const item = currentIdx >= 0 ? batch.items[currentIdx]! : batch.items[0];
  if (!item) return null;

  const prevItem = currentIdx > 0 ? batch.items[currentIdx - 1] : undefined;
  const nextItem = currentIdx >= 0 && currentIdx < batch.items.length - 1 ? batch.items[currentIdx + 1] : undefined;
  const dossier = batchItemToDossier(item, batch, jurisdiction);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-muted/70 px-4 py-2 text-xs">
        <button
          type="button"
          onClick={onBackToBatch}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium text-ink-primary transition-colors hover:bg-surface-panel focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Volver al Lote ({batch.items.length} ítems)</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            Ítem {currentIdx + 1} de {batch.items.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!prevItem}
              aria-label="Ítem anterior"
              onClick={() => prevItem && onSelectLine(prevItem.lineNumber)}
              className="inline-flex cursor-pointer items-center rounded border border-border-subtle bg-surface-panel p-1 text-ink-secondary hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!nextItem}
              aria-label="Ítem siguiente"
              onClick={() => nextItem && onSelectLine(nextItem.lineNumber)}
              className="inline-flex cursor-pointer items-center rounded border border-border-subtle bg-surface-panel p-1 text-ink-secondary hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <DossierView
        dossier={dossier}
        profile={profile}
        workflowMode={workflowMode}
        agencyRole={agencyRole}
        teamMembers={teamMembers}
        assignedToUserId={assignedToUserId}
        processEvents={processEvents}
        onApprove={() =>
          onConfirmBatchItem(item.lineNumber, {
            hsCode: item.hsCode,
            adValoremPercent: item.adValoremPercent,
            legalRegime: item.legalRegime,
            answers: item.operatorAnswers ?? {},
          })
        }
        onRequestReview={onRequestDossierReview}
        onChangeWorkflowMode={onChangeWorkflowMode}
        onReevaluateSpecs={onReevaluateSpecs}
        onSaveSku={onSaveSku}
        onSaveSignature={onSaveSignature}
        onExportPdf={onExportPdf}
        onOpenRgi={onOpenRgi}
        onDecideFiscalProposal={
          onDecideFiscalProposal
            ? (proposalId, decision) => onDecideFiscalProposal(proposalId, decision, item.lineNumber)
            : undefined
        }
      />
    </div>
  );
}
