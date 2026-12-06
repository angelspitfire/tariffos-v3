'use client';

import { useId, useState } from 'react';
import { ClipboardCheck, ShieldCheck } from 'lucide-react';
import {
  canSealDossier,
  type A2UIDossierComponent,
  type AgencyMemberSummary,
  type AgencyRole,
  type ApprovalWorkflowMode,
  type DossierReviewStatus,
} from '@tariffos/shared-types';
import { resolveInitialDossierReview } from '@/lib/workspace/dossier-approval-policy';
import { StatusPill } from '../atoms/StatusPill';
import { DossierApprovalStatusPanels, WorkflowPolicyControl } from './DossierApprovalStatusPanels';
import { DossierReviewForm } from './DossierReviewForm';

export interface DossierApprovalBarProps {
  dossier: A2UIDossierComponent;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  isTrialPlan?: boolean;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  onApprove?: () => void;
  onRequestReview?: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeStatus?: (status: DossierReviewStatus, complianceNote?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  embedded?: boolean;
  showTriggerNotice?: boolean;
}

const EMPTY_TEAM_MEMBERS: readonly AgencyMemberSummary[] = [];

function resolveSurfaceClass(embedded: boolean, status: DossierReviewStatus, hasTrigger: boolean): string {
  const accent =
    status === 'approved'
      ? 'border-l-2 border-l-accent-brand bg-surface-panel'
      : status === 'in_review' || hasTrigger
        ? 'border-l-2 border-l-amber-500/80 bg-amber-500/[0.04]'
        : 'bg-surface-panel';
  return embedded ? `${accent} px-5 py-3.5` : `rounded-card border border-border-subtle ${accent} p-3.5 shadow-xs`;
}

export function DossierApprovalBar({
  dossier, workflowMode, agencyRole = 'OWNER', isTrialPlan = false, teamMembers = EMPTY_TEAM_MEMBERS, assignedToUserId = null,
  onApprove, onRequestReview, onChangeStatus, onChangeWorkflowMode, embedded = false, showTriggerNotice = true,
}: DossierApprovalBarProps) {
  const noteInputId = useId();
  const resolved = resolveInitialDossierReview(dossier, workflowMode);
  const status = resolved.reviewStatus ?? 'draft_ai';
  const canSeal = !isTrialPlan && canSealDossier(agencyRole, workflowMode);

  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [note, setNote] = useState(resolved.approvalMeta?.complianceNotes ?? '');
  const [reviewerId, setReviewerId] = useState<string>(assignedToUserId ?? '');

  const handleApprove = () => {
    onApprove?.();
    onChangeStatus?.('approved', undefined);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNote = note.trim() || 'Pendiente de revisión documental.';
    const nextAssignee = reviewerId.trim() || null;
    const targetName = nextAssignee ? teamMembers.find((m) => m.userId === nextAssignee)?.fullName : undefined;
    if (nextAssignee) {
      onRequestReview?.(cleanNote, nextAssignee, targetName);
    } else {
      onRequestReview?.(cleanNote);
    }
    onChangeStatus?.('in_review', cleanNote);
    setReviewFormOpen(false);
  };

  return (
    <section className={resolveSurfaceClass(embedded, status, Boolean(resolved.agentReviewTrigger))}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!embedded ? (
            <StatusPill
              variant={status}
              label={dossier.merceologyStatus === 'PENDING_MERCEOLOGY' ? 'Pendiente Merceología' : undefined}
            />
          ) : null}
          <WorkflowPolicyControl workflowMode={workflowMode} agencyRole={agencyRole} onChangeWorkflowMode={onChangeWorkflowMode} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setReviewFormOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {canSeal ? 'Dejar en revisión' : 'Enviar a revisión'}
          </button>
          {status !== 'approved' && canSeal ? (
            <button
              type="button"
              onClick={handleApprove}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-brand-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Aprobar y sellar
            </button>
          ) : null}
        </div>
      </div>

      <DossierApprovalStatusPanels
        dossier={resolved}
        status={status}
        trigger={resolved.agentReviewTrigger}
        complianceNote={resolved.approvalMeta?.complianceNotes}
        approvalMeta={resolved.approvalMeta}
        showTriggerNotice={showTriggerNotice}
      />
      {reviewFormOpen ? (
        <DossierReviewForm
          noteInputId={noteInputId}
          note={note}
          reviewerId={reviewerId}
          assignedToUserId={assignedToUserId}
          teamMembers={teamMembers}
          onChangeNote={setNote}
          onChangeReviewer={setReviewerId}
          onSubmit={handleReviewSubmit}
        />
      ) : null}
    </section>
  );
}
