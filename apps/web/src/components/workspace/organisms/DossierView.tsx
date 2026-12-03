'use client';

import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type {
  A2UIDossierComponent,
  AgencyMemberSummary,
  AgencyRole,
  ApprovalWorkflowMode,
  ProcessActivityEvent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import { resolveInitialDossierReview } from '@/lib/workspace/dossier-approval-policy';
import { DossierApprovalBar } from '../molecules/DossierApprovalBar';
import { DossierComplianceSection } from '../molecules/DossierComplianceSection';
import { DossierHeaderSection } from '../molecules/DossierHeaderSection';
import { DossierPendingQuestionsCard } from '../molecules/DossierPendingQuestionsCard';
import { MerceologicalSpecsCard, type TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import { OfficialScheduleAuditBar } from '../molecules/OfficialScheduleAuditBar';
import { ProcessActivityStrip } from '../molecules/ProcessActivityStrip';
import { RgiDecisionDiagram } from '../molecules/RgiDecisionDiagram';
import { SignatureQuickModal } from './SignatureQuickModal';

export interface DossierViewProps {
  dossier: A2UIDossierComponent;
  profile: UserProfileSettings;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  processEvents?: readonly ProcessActivityEvent[];
  onApprove: () => void;
  onRequestReview: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
  onSaveSku?: () => void;
  onSaveSignature?: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf?: () => void;
  onOpenRgi?: () => void;
}

function resolveDossierSpecs(dossier: A2UIDossierComponent): TechnicalSpecItem[] {
  if (dossier.technicalSpecs.length > 0) return [...dossier.technicalSpecs];
  const sheetAttrs = dossier.merceologicalSheet?.attributes ?? [];
  return sheetAttrs
    .filter((attr) => attr.value.trim().length > 0)
    .map((attr) => ({ key: attr.label, value: attr.value.trim() }));
}

function DossierExtraSections({ dossier }: { dossier: A2UIDossierComponent }) {
  const hasCompliance =
    (dossier.flags?.length ?? 0) > 0 ||
    (dossier.rejectedAlternatives?.length ?? 0) > 0;

  return (
    <>
      {dossier.permits.length > 0 ? (
        <section className="border-l-2 border-l-amber-500/70 bg-amber-500/[0.04] px-5 py-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Permisos y controles OGA ({dossier.permits.length})
          </h3>
          <ul className="mt-2 space-y-1.5">
            {dossier.permits.map((permit) => (
              <li key={`${permit.code}-${permit.organism}`} className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted/60 px-3 py-2 text-xs ring-1 ring-border-subtle">
                <span><span className="font-mono font-semibold text-ink-primary">{permit.code}</span> <span className="text-ink-secondary">{permit.name}</span></span>
                <span className="text-[11px] font-medium text-ink-muted">{permit.organism}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {hasCompliance ? (
        <div className="px-5 py-4">
          <DossierComplianceSection
            flags={dossier.flags}
            rejectedAlternatives={dossier.rejectedAlternatives}
            unresolved={[]}
            verifiedAgainstOfficial={dossier.verifiedAgainstOfficial}
            jurisdictionName={dossier.jurisdictionName}
          />
        </div>
      ) : null}

      {dossier.legalNotes.length > 0 ? (
        <section className="px-5 py-4">
          <h3 className="text-xs font-semibold text-ink-secondary">Notas legales y sustento normativo</h3>
          <ul className="mt-2 max-w-[72ch] list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-secondary">
            {dossier.legalNotes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function DossierView({
  dossier, profile, workflowMode, agencyRole, teamMembers, assignedToUserId, processEvents,
  onApprove, onRequestReview, onChangeWorkflowMode, onReevaluateSpecs, onSaveSku, onSaveSignature, onExportPdf, onOpenRgi,
}: DossierViewProps) {
  const [signatureOpen, setSignatureOpen] = useState(false);
  const isApproved = resolveInitialDossierReview(dossier, workflowMode).reviewStatus === 'approved';
  const effectiveSpecs = resolveDossierSpecs(dossier);
  const pendingQuestions = (dossier.unresolved ?? []).filter((q) => q.trim().length > 0);

  const handleExportClick = () => {
    if (!profile.brokerSignatureDataUrl && onSaveSignature) {
      setSignatureOpen(true);
      return;
    }
    onExportPdf?.();
  };

  return (
    <div className="p-4">
      <article className="divide-y divide-border-hairline overflow-hidden rounded-card border border-border-subtle bg-surface-panel shadow-[var(--shadow-surface-lit)]">
        <DossierHeaderSection dossier={dossier} isApproved={isApproved} onSaveSku={onSaveSku} onExportClick={handleExportClick} />
        <OfficialScheduleAuditBar hsCode={dossier.hsCode} verified={dossier.verifiedAgainstOfficial ?? true} jurisdictionName={dossier.jurisdictionName} embedded />
        <MerceologicalSpecsCard specs={effectiveSpecs} hsCode={dossier.hsCode} onReevaluate={onReevaluateSpecs} embedded />
        <DossierPendingQuestionsCard
          questions={pendingQuestions}
          onSubmitAnswers={
            onReevaluateSpecs
              ? (answers) => onReevaluateSpecs([...effectiveSpecs, ...answers])
              : undefined
          }
          embedded
        />
        <RgiDecisionDiagram
          hsCode={dossier.hsCode} confidencePct={dossier.confidencePct} rgiSteps={dossier.rgiSteps}
          rejectedAlternatives={dossier.rejectedAlternatives} flagsCount={dossier.flags?.length ?? 0}
          unresolvedCount={pendingQuestions.length} onOpenRgi={onOpenRgi} embedded
        />
        <DossierExtraSections dossier={dossier} />
        <DossierApprovalBar
          dossier={dossier} workflowMode={workflowMode} agencyRole={agencyRole} teamMembers={teamMembers}
          assignedToUserId={assignedToUserId} onApprove={onApprove} onRequestReview={onRequestReview}
          onChangeWorkflowMode={onChangeWorkflowMode} embedded
        />
        <ProcessActivityStrip events={processEvents} />
      </article>

      <SignatureQuickModal
        open={signatureOpen} defaultName={profile.fullName} defaultLicense={profile.brokerLicense}
        onClose={() => setSignatureOpen(false)}
        onSaveAndExport={(payload) => { onSaveSignature?.(payload); setSignatureOpen(false); onExportPdf?.(); }}
      />
    </div>
  );
}
