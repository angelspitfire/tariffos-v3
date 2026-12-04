'use client';

import Link from 'next/link';
import { CreditCard, LogOut, Settings, Sparkles } from 'lucide-react';
import { canConfigureApprovalPolicy, type AgencyRole, type ApprovalWorkflowMode, type UserProfileSettings } from '@tariffos/shared-types';
import type { WorkspacePlanStatus } from '@/lib/workspace/plan-status';

const APPROVAL_OPTIONS: ReadonlyArray<{ value: ApprovalWorkflowMode; label: string }> = [
  { value: 'agent_decides', label: 'Agente decide revisión' },
  { value: 'direct_seal', label: 'Sellado directo' },
  { value: 'always_review', label: 'Revisión obligatoria' },
];

function usageBarTone(plan: WorkspacePlanStatus): string {
  if (plan.exhausted) return 'bg-rose-500';
  if (plan.nearLimit) return 'bg-amber-500';
  return 'bg-accent-brand';
}

function resolvePlanActionLabel(plan: WorkspacePlanStatus): string {
  if (plan.isUnlimited) return 'Consola Admin';
  if (plan.isTrial || plan.isPilot || plan.billingStatus === 'PAST_DUE') return 'Activar plan';
  return 'Gestionar plan';
}

export function AccountPopoverMenu({
  profile,
  plan,
  agencyRole,
  signingOut,
  onChangeApprovalMode,
  onOpenSettings,
  onCloseMenu,
  onSignOut,
}: {
  profile: UserProfileSettings;
  plan: WorkspacePlanStatus;
  agencyRole: AgencyRole;
  signingOut: boolean;
  onChangeApprovalMode: (mode: ApprovalWorkflowMode) => void;
  onOpenSettings?: () => void;
  onCloseMenu: () => void;
  onSignOut: () => void;
}) {
  return (
    <div
      aria-label="Menú de cuenta"
      className="absolute right-2 bottom-full left-2 z-40 mb-1.5 space-y-3 rounded-card border border-border-subtle bg-surface-panel p-3 text-xs shadow-elev-2"
    >
      <div>
        <div className="font-semibold text-ink-primary">{profile.fullName}</div>
        <div className="text-[11px] text-ink-muted">{profile.email}</div>
        {profile.brokerLicense ? <div className="text-[11px] text-ink-subtle">{profile.brokerLicense}</div> : null}
      </div>

      <section aria-label="Consumo del plan" className="rounded-field border border-accent-border/70 bg-accent-soft/45 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
            <Sparkles className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            {plan.planName}
          </span>
          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
            {plan.quotaUsed} / {plan.isUnlimited ? '∞' : plan.quotaLimit} clasif.
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-subtle">
          <div className={`h-full rounded-full ${usageBarTone(plan)}`} style={{ width: `${Math.max(plan.usagePct, 4)}%` }} />
        </div>
        <Link
          href={plan.isUnlimited ? '/admin' : '/activate-plan'}
          onClick={onCloseMenu}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-surface-inverted px-3 py-1.5 text-[11px] font-semibold text-ink-on-inverted transition-colors hover:bg-surface-inverted-hover"
        >
          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          {resolvePlanActionLabel(plan)}
        </Link>
      </section>

      {canConfigureApprovalPolicy(agencyRole) ? (
        <label className="block space-y-1">
          <span className="block text-[11px] font-medium text-ink-secondary">Política de sellado</span>
          <select
            value={profile.approvalWorkflowMode}
            onChange={(e) => onChangeApprovalMode(e.target.value as ApprovalWorkflowMode)}
            className="w-full rounded-field border border-border-subtle bg-surface-input px-2 py-1.5 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            {APPROVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-surface-panel text-ink-primary">{opt.label}</option>
            ))}
          </select>
        </label>
      ) : (
        <div className="rounded-field border border-border-hairline bg-surface-muted/50 px-2.5 py-1.5 text-[11px] text-ink-muted">
          <span className="font-medium text-ink-secondary">Política de sellado: </span>
          {APPROVAL_OPTIONS.find((o) => o.value === profile.approvalWorkflowMode)?.label} · Capacitado / Dueño
        </div>
      )}

      <div className="space-y-0.5 border-t border-border-hairline pt-2">
        {onOpenSettings ? (
          <button
            type="button"
            onClick={() => { onCloseMenu(); onOpenSettings(); }}
            className="inline-flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-ink-primary hover:bg-surface-hover"
          >
            <Settings className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            Configuración
          </button>
        ) : null}
        <button
          type="button"
          disabled={signingOut}
          onClick={onSignOut}
          className="inline-flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-ink-muted hover:bg-surface-hover hover:text-rose-600 disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </div>
    </div>
  );
}
