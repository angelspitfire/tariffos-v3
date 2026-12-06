'use client';

import { useRef, useState } from 'react';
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
import { ApprovalTriggerNotice } from '../molecules/DossierApprovalStatusPanels';
import { DossierComplianceSection } from '../molecules/DossierComplianceSection';
import { DossierFiscalProposalsSection } from '../molecules/DossierFiscalProposalsSection';
import { DossierHeaderSection } from '../molecules/DossierHeaderSection';
import { DossierMerceologicalSection } from '../molecules/DossierMerceologicalSection';
import { DossierPendingQuestionsCard } from '../molecules/DossierPendingQuestionsCard';
import { DossierPermitsSection } from '../molecules/DossierPermitsSection';
import { DossierTechnicalDetails } from '../molecules/DossierTechnicalDetails';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import { OfficialScheduleAuditBar } from '../molecules/OfficialScheduleAuditBar';
import { ProcessActivityStrip } from '../molecules/ProcessActivityStrip';
import { RgiDecisionDiagram } from '../molecules/RgiDecisionDiagram';
import { SignatureQuickModal } from './SignatureQuickModal';

export interface DossierViewProps {
  dossier: A2UIDossierComponent;
  profile: UserProfileSettings;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  isTrialPlan?: boolean;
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
  onDecideFiscalProposal?: (proposalId: string, decision: 'approved' | 'rejected') => void | boolean | Promise<void | boolean>;
}

const INTERNAL_TARIFF_CHECK_RE =
  /arancel oficial|decreto\s*4\.?944|d[ií]gitos nacionales|r[eé]gimen legal.*importaci[oó]n|Verify .+ in official national tariff|Unknown\s*[—-]\s*requerido/i;

function isUserAnswerableQuestion(q: string): boolean {
  const trimmed = q.trim();
  return trimmed.length > 0 && !INTERNAL_TARIFF_CHECK_RE.test(trimmed);
}

function resolveDossierSpecs(dossier: A2UIDossierComponent): TechnicalSpecItem[] {
  if (dossier.technicalSpecs.length > 0) return [...dossier.technicalSpecs];
  const sheetAttrs = dossier.merceologicalSheet?.attributes ?? [];
  return sheetAttrs
    .filter((attr) => attr.value.trim().length > 0)
    .map((attr) => ({ key: attr.label, value: attr.value.trim() }));
}

function DossierAlertsAndPermits({ dossier }: { dossier: A2UIDossierComponent }) {
  const hasPermits = dossier.permits.length > 0;
  const warnFlags = (dossier.flags ?? []).filter(
    (f) => f.type === 'warn' && (!hasPermits || !/^OGA Permit:/i.test(f.title)),
  );
  if (!hasPermits && warnFlags.length === 0) return null;

  return (
    <>
      <DossierPermitsSection permits={dossier.permits} />

      {warnFlags.length > 0 ? (
        <div className="px-5 py-3.5">
          <DossierComplianceSection
            flags={warnFlags}
            rejectedAlternatives={[]}
            unresolved={[]}
            verifiedAgainstOfficial={dossier.verifiedAgainstOfficial}
            jurisdictionName={dossier.jurisdictionName}
            embedded
          />
        </div>
      ) : null}
    </>
  );
}

export function DossierView({
  dossier, profile, workflowMode, agencyRole, isTrialPlan = false, teamMembers, assignedToUserId, processEvents,
  onApprove, onRequestReview, onChangeWorkflowMode, onReevaluateSpecs, onSaveSku, onSaveSignature, onExportPdf, onOpenRgi, onDecideFiscalProposal,
}: DossierViewProps) {
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [questionsExpanded, setQuestionsExpanded] = useState(false);
  const questionsRef = useRef<HTMLDivElement>(null);
  const resolvedReview = resolveInitialDossierReview(dossier, workflowMode);
  const isApproved = resolvedReview.reviewStatus === 'approved';
  const effectiveSpecs = resolveDossierSpecs(dossier);
  const pendingQuestions = (dossier.unresolved ?? []).filter(isUserAnswerableQuestion);

  const handleJumpToQuestions = () => {
    setQuestionsExpanded(true);
    questionsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };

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
        <DossierHeaderSection
          dossier={dossier}
          isApproved={isApproved}
          reviewStatus={resolvedReview.reviewStatus ?? 'draft_ai'}
          pendingQuestionsCount={pendingQuestions.length}
          onJumpToQuestions={handleJumpToQuestions}
          onSaveSku={onSaveSku}
          onExportClick={handleExportClick}
        />
        <OfficialScheduleAuditBar hsCode={dossier.hsCode} verified={dossier.verifiedAgainstOfficial ?? true} jurisdictionName={dossier.jurisdictionName} embedded />
        {resolvedReview.agentReviewTrigger && !isApproved ? (
          <ApprovalTriggerNotice
            trigger={resolvedReview.agentReviewTrigger}
            showMissingPills={(() => {
              if (pendingQuestions.length === 0) return true;
              const pendingSet = new Set(pendingQuestions);
              return (resolvedReview.agentReviewTrigger.missingFields ?? []).some(
                (field) => !pendingSet.has(field),
              );
            })()}
            embedded
          />
        ) : null}
        <RgiDecisionDiagram
          hsCode={dossier.hsCode} confidencePct={dossier.confidencePct}
          rgiSteps={dossier.rgiSteps} rejectedAlternatives={dossier.rejectedAlternatives}
          flagsCount={dossier.flags?.length ?? 0} unresolvedCount={pendingQuestions.length}
          onOpenRgi={onOpenRgi} embedded
        />
        <DossierAlertsAndPermits dossier={dossier} />
        <DossierFiscalProposalsSection
          key={dossier.id}
          proposals={dossier.fiscalProposals ?? []}
          onDecide={onDecideFiscalProposal}
        />
        <DossierApprovalBar
          dossier={dossier} workflowMode={workflowMode} agencyRole={agencyRole} isTrialPlan={isTrialPlan} teamMembers={teamMembers}
          assignedToUserId={assignedToUserId} onApprove={onApprove} onRequestReview={onRequestReview}
          onChangeWorkflowMode={onChangeWorkflowMode} embedded showTriggerNotice={false}
        />
        <DossierMerceologicalSection dossier={dossier} onReevaluateSpecs={onReevaluateSpecs} />
        <DossierTechnicalDetails
          key={`${dossier.id}-${resolvedReview.reviewStatus ?? 'draft'}-${pendingQuestions.length}`}
          dossier={dossier} specs={effectiveSpecs} defaultExpanded={false}
          onReevaluateSpecs={onReevaluateSpecs} onOpenRgi={onOpenRgi}
        />
        <div ref={questionsRef}>
          <DossierPendingQuestionsCard
            questions={pendingQuestions}
            expanded={questionsExpanded}
            onToggleExpanded={() => setQuestionsExpanded((prev) => !prev)}
            onSubmitAnswers={
              onReevaluateSpecs
                ? (answers) => onReevaluateSpecs([...effectiveSpecs, ...answers])
                : undefined
            }
            embedded
          />
        </div>
        <ProcessActivityStrip events={processEvents} />
      </article>

      {signatureOpen ? (
        <SignatureQuickModal
          open={signatureOpen} defaultName={profile.fullName} defaultLicense={profile.brokerLicense}
          onClose={() => setSignatureOpen(false)}
          onSaveAndExport={(payload) => { onSaveSignature?.(payload); setSignatureOpen(false); onExportPdf?.(); }}
        />
      ) : null}
    </div>
  );
}
