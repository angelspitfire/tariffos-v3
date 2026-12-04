'use client';

import { AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  canConfigureApprovalPolicy,
  type A2UIDossierComponent,
  type AgencyRole,
  type AgentReviewTrigger,
  type ApprovalWorkflowMode,
  type DossierReviewStatus,
} from '@tariffos/shared-types';
import { SealStamp } from '../atoms/SealStamp';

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

export function ApprovalTriggerNotice({
  trigger,
  showMissingPills = true,
  embedded = false,
}: {
  trigger: AgentReviewTrigger;
  showMissingPills?: boolean;
  embedded?: boolean;
}) {
  return (
    <div
      className={
        embedded
          ? 'border-l-2 border-l-amber-500/80 bg-amber-500/[0.06] px-5 py-3 text-xs'
          : 'mt-2.5 rounded-lg border border-amber-500/25 bg-surface-panel/80 px-3 py-2 text-xs'
      }
    >
      <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{trigger.invokedBySkill ?? 'Revisión técnica requerida'}</span>
      </div>
      <p className="mt-1 max-w-[72ch] text-ink-secondary">{trigger.reason}</p>
      {showMissingPills && trigger.missingFields && trigger.missingFields.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {trigger.missingFields.map((field) => (
            <span
              key={field}
              className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-300"
            >
              {field}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function WorkflowPolicyControl({
  workflowMode,
  agencyRole,
  onChangeWorkflowMode,
}: {
  workflowMode: ApprovalWorkflowMode;
  agencyRole: AgencyRole;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
}) {
  if (!onChangeWorkflowMode || !canConfigureApprovalPolicy(agencyRole)) {
    return (
      <span title="Política controlada por el Capacitado Aduanero o Dueño" className="text-[11px] text-ink-muted">
        {MODE_LABELS[workflowMode]}
      </span>
    );
  }
  return (
    <select
      aria-label="Política de sellado"
      name="workflowMode"
      value={workflowMode}
      onChange={(e) => onChangeWorkflowMode(e.target.value as ApprovalWorkflowMode)}
      className="cursor-pointer rounded-full border border-border-subtle bg-surface-panel px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-brand hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
    >
      {MODE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value} className="bg-surface-panel text-ink-primary">
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export function DossierApprovalStatusPanels({
  dossier,
  status,
  trigger,
  complianceNote,
  approvalMeta,
  showTriggerNotice = true,
}: {
  dossier: A2UIDossierComponent;
  status: DossierReviewStatus;
  trigger?: AgentReviewTrigger;
  complianceNote?: string;
  approvalMeta?: A2UIDossierComponent['approvalMeta'];
  showTriggerNotice?: boolean;
}) {
  const hasUnresolvedChecklist = (dossier.unresolved?.some((q) => q.trim().length > 0) ?? false);
  return (
    <>
      {showTriggerNotice && trigger && status !== 'approved' ? (
        <ApprovalTriggerNotice trigger={trigger} showMissingPills={!hasUnresolvedChecklist} />
      ) : null}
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
            approvedAt={approvalMeta?.updatedAt}
            approvedBy={approvalMeta?.approvedBy}
            brokerLicense={approvalMeta?.brokerLicense}
          />
        </div>
      ) : null}
    </>
  );
}
