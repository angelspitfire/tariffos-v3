'use client';

import { useId, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCheck, ShieldCheck } from 'lucide-react';
import {
  canConfigureApprovalPolicy,
  canSealDossier,
  type A2UIDossierComponent,
  type AgencyMemberSummary,
  type AgencyRole,
  type AgentReviewTrigger,
  type ApprovalWorkflowMode,
  type DossierReviewStatus,
} from '@tariffos/shared-types';
import { resolveInitialDossierReview } from '@/lib/workspace/dossier-approval-policy';
import { SealStamp } from '../atoms/SealStamp';
import { StatusPill } from '../atoms/StatusPill';
import { DossierReviewForm } from './DossierReviewForm';

export interface DossierApprovalBarProps {
  dossier: A2UIDossierComponent;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  onApprove?: () => void;
  onRequestReview?: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeStatus?: (status: DossierReviewStatus, complianceNote?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  embedded?: boolean;
}

const EMPTY_TEAM_MEMBERS: readonly AgencyMemberSummary[] = [];

const MODE_OPTIONS: ReadonlyArray<{ value: ApprovalWorkflowMode; label: string }> = [
  { value: 'agent_decides', label: 'Agente decide' },
  { value: 'direct_seal', label: 'Sellado directo' },
  { value: 'always_review', label: 'Revisión obligatoria' },
];

const MODE_LABELS: Record<ApprovalWorkflowMode, string> = {
  agent_decides: 'Política: Agente decide',
  direct_seal: 'Política: Sellado directo',
  always_review: 'Política: Revisión obligatoria',
};

function resolveSurfaceClass(embedded: boolean, isApproved: boolean): string {
  const accent = isApproved
    ? 'border-l-2 border-l-accent-brand bg-surface-panel'
    : 'border-l-2 border-l-amber-500/80 bg-amber-500/[0.04]';
  return embedded ? `${accent} px-5 py-3.5` : `rounded-card border border-border-subtle ${accent} p-3.5 shadow-xs`;
}

function ApprovalTriggerNotice({ trigger }: { trigger: AgentReviewTrigger }) {
  return (
    <div className="mt-2.5 rounded-lg border border-amber-500/25 bg-surface-panel/80 px-3 py-2 text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{trigger.invokedBySkill ?? 'Revisión técnica requerida'}</span>
      </div>
      <p className="mt-1 max-w-[72ch] text-ink-secondary">{trigger.reason}</p>
      {trigger.missingFields && trigger.missingFields.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {trigger.missingFields.map((field) => (
            <span key={field} className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-300">
              {field}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DossierApprovalBar({
  dossier, workflowMode, agencyRole = 'OWNER', teamMembers = EMPTY_TEAM_MEMBERS, assignedToUserId = null,
  onApprove, onRequestReview, onChangeStatus, onChangeWorkflowMode, embedded = false,
}: DossierApprovalBarProps) {
  const noteInputId = useId();
  const resolved = resolveInitialDossierReview(dossier, workflowMode);
  const status = resolved.reviewStatus ?? 'draft_ai';
  const trigger = resolved.agentReviewTrigger;
  const canSeal = canSealDossier(agencyRole, workflowMode);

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

  const complianceNote = resolved.approvalMeta?.complianceNotes;

  return (
    <section className={resolveSurfaceClass(embedded, status === 'approved')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill
            variant={status}
            label={dossier.merceologyStatus === 'PENDING_MERCEOLOGY' ? 'Pendiente Merceología' : undefined}
          />
          {onChangeWorkflowMode && canConfigureApprovalPolicy(agencyRole) ? (
            <select
              aria-label="Política de sellado"
              name="workflowMode"
              value={workflowMode}
              onChange={(e) => onChangeWorkflowMode(e.target.value as ApprovalWorkflowMode)}
              className="cursor-pointer rounded-full border border-border-subtle bg-surface-panel px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-brand hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              {MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-surface-panel text-ink-primary">{opt.label}</option>
              ))}
            </select>
          ) : (
            <span title="Política controlada por el Capacitado Aduanero o Dueño" className="text-[11px] text-ink-muted">
              {MODE_LABELS[workflowMode]}
            </span>
          )}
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

      {trigger && status !== 'approved' ? <ApprovalTriggerNotice trigger={trigger} /> : null}
      {complianceNote && status === 'in_review' ? (
        <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-surface-panel px-3 py-2 text-xs text-ink-primary">
          <span className="font-semibold text-amber-800 dark:text-amber-300">Nota de revisión: </span>
          <span>{complianceNote}</span>
        </div>
      ) : null}
      {status === 'approved' ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-seal-ink">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dictamen sellado y listo para declaración aduanera o exportación PDF.</span>
          </div>
          <SealStamp
            hsCode={dossier.hsCode}
            approvedAt={resolved.approvalMeta?.updatedAt}
            approvedBy={resolved.approvalMeta?.approvedBy}
            brokerLicense={resolved.approvalMeta?.brokerLicense}
          />
        </div>
      ) : null}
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
