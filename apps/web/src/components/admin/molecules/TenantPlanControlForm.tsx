'use client';

import { useState, type FormEvent } from 'react';
import type { AdminPlanRecord, TenantBillingStatus } from '@tariffos/shared-types';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';

const REASON_PRESETS = [
  'Extensión por soporte',
  'Pago verificado',
  'Upgrade de plan',
  'Cortesía comercial',
] as const;

const QUOTA_BUMPS = [50, 100] as const;

export interface TenantPlanControlFormProps {
  tenantId: string;
  currentPlanId: string | null;
  currentLimit: number;
  currentStatus: TenantBillingStatus;
  currentAllowOverage: boolean;
  plans: AdminPlanRecord[];
  onUpdated: () => void;
}

export function TenantPlanControlForm({
  tenantId,
  currentPlanId,
  currentLimit,
  currentStatus,
  currentAllowOverage,
  plans,
  onUpdated,
}: TenantPlanControlFormProps) {
  const [planId, setPlanId] = useState(currentPlanId ?? plans[0]?.id ?? 'pro');
  const [billingLimit, setBillingLimit] = useState(String(currentLimit));
  const [draftStatus, setDraftStatus] = useState<TenantBillingStatus | null>(null);
  const [allowOverage, setAllowOverage] = useState(currentAllowOverage);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const billingStatus = draftStatus ?? currentStatus;

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const matched = plans.find((p) => p.id === nextPlanId);
    if (matched) {
      setBillingLimit(String(matched.classificationLimit));
      setAllowOverage(matched.allowOverage);
    }
  };

  const bumpLimit = (delta: number) => {
    const parsed = Number(billingLimit);
    const base = Number.isFinite(parsed) && parsed > 0 ? parsed : currentLimit;
    setBillingLimit(String(base + delta));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setFeedback('Indica un motivo de al menos 3 caracteres.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          billingLimit: Number(billingLimit),
          billingStatus,
          allowOverage,
          reason: reason.trim(),
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setFeedback(err.error ?? 'Error al actualizar tenant');
        return;
      }
      setReason('');
      setFeedback('Cambios guardados y auditados.');
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <FunnelCard padding="p-4" className="space-y-3">
      <h3 className="text-sm font-bold text-ink-primary">Plan, cuota y estado comercial</h3>
      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="block space-y-1">
          <span className="font-semibold text-ink-secondary">Plan asignado</span>
          <select
            value={planId}
            onChange={(e) => handlePlanChange(e.target.value)}
            className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName} (${p.basePrice} · {p.classificationLimit} clasif.)
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1">
          <label htmlFor="tenant-billing-limit" className="block font-semibold text-ink-secondary">
            Límite mensual (clasificaciones)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="tenant-billing-limit"
              type="number"
              min={1}
              required
              value={billingLimit}
              onChange={(e) => setBillingLimit(e.target.value)}
              className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 font-mono text-ink-primary"
            />
            {QUOTA_BUMPS.map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => bumpLimit(delta)}
                className="shrink-0 rounded-lg border border-border-strong bg-surface-muted px-2.5 py-2 font-mono font-semibold text-ink-primary hover:bg-surface-hover cursor-pointer"
              >
                +{delta}
              </button>
            ))}
          </div>
        </div>
        <label className="block space-y-1">
          <span className="font-semibold text-ink-secondary">Estado comercial</span>
          <select
            value={billingStatus}
            onChange={(e) => setDraftStatus(e.target.value as TenantBillingStatus)}
            className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary"
          >
            <option value="ACTIVE">ACTIVE</option>
            <option value="TRIALING">TRIALING</option>
            <option value="PAST_DUE">PAST_DUE</option>
            <option value="CANCELED">CANCELED</option>
          </select>
        </label>
        <div className="space-y-1.5">
          <label htmlFor="tenant-control-reason" className="block font-semibold text-ink-secondary">
            Motivo del ajuste
          </label>
          <input
            id="tenant-control-reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej. Upgrade negociado por soporte"
            className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary"
          />
          <div className="flex flex-wrap gap-1">
            {REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="rounded-md border border-border-subtle bg-surface-muted px-2 py-0.5 text-[11px] text-ink-secondary hover:border-accent-border hover:text-ink-primary cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={allowOverage}
            onChange={(e) => setAllowOverage(e.target.checked)}
          />
          <span className="text-ink-primary font-medium">Permitir consumo excedente (overage)</span>
        </label>
        <div className="sm:col-span-2 flex items-center justify-between gap-3 pt-1">
          <span className="text-ink-muted">{feedback ?? ''}</span>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-accent-brand text-white font-semibold hover:bg-accent-brand-hover disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Aplicar cambios'}
          </button>
        </div>
      </form>
    </FunnelCard>
  );
}
