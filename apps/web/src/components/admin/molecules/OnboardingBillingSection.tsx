'use client';

import { CreditCard } from 'lucide-react';
import type { AdminPlanRecord } from '@tariffos/shared-types';

const BILLING_STATUS_OPTIONS: ReadonlyArray<{
  value: 'ACTIVE' | 'TRIALING';
  title: string;
  hint: string;
}> = [
  {
    value: 'ACTIVE',
    title: 'Activo (ACTIVE)',
    hint: 'Ya pagó o tiene acceso aprobado desde el inicio.',
  },
  {
    value: 'TRIALING',
    title: 'Piloto / Prueba (TRIALING)',
    hint: 'Periodo de evaluación guiada sin cobro inmediato.',
  },
];

interface OnboardingBillingSectionProps {
  plans: readonly AdminPlanRecord[];
  planId: string;
  billingStatus: 'TRIALING' | 'ACTIVE';
  billingLimit: string;
  inputCls: string;
  onPlanChange: (planId: string) => void;
  onBillingStatusChange: (status: 'TRIALING' | 'ACTIVE') => void;
  onBillingLimitChange: (value: string) => void;
}

export function OnboardingBillingSection({
  plans,
  planId,
  billingStatus,
  billingLimit,
  inputCls,
  onPlanChange,
  onBillingStatusChange,
  onBillingLimitChange,
}: OnboardingBillingSectionProps) {
  const selectedPlan = plans.find((p) => p.id === planId);
  const limitPlaceholder = selectedPlan
    ? `Por defecto hereda ${selectedPlan.classificationLimit} clasif./mes`
    : 'Hereda la cuota del plan seleccionado';

  return (
    <fieldset className="space-y-3 pt-4 border-t border-border-hairline">
      <legend className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
        <CreditCard className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
        <span>3. Plan y facturación</span>
      </legend>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="block space-y-1">
          <span className="font-semibold text-ink-secondary">Plan inicial *</span>
          <select value={planId} onChange={(e) => onPlanChange(e.target.value)} className={inputCls}>
            {plans.length > 0 ? (
              plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} (${p.basePrice} · {p.classificationLimit} clasif.)
                </option>
              ))
            ) : (
              <>
                <option value="pilot">Piloto Operativo ($150 · 250 clasif.)</option>
                <option value="agencia">Agencia ($300/mes · 1,000 clasif.)</option>
                <option value="enterprise">Enterprise (A medida)</option>
              </>
            )}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="font-semibold text-ink-secondary">Cuota mensual personalizada</span>
          <input
            type="number"
            min={1}
            value={billingLimit}
            onChange={(e) => onBillingLimitChange(e.target.value)}
            placeholder={limitPlaceholder}
            className={`${inputCls} font-mono`}
          />
          <span className="block text-[11px] text-ink-muted">
            Opcional. Déjalo vacío para usar el límite del plan.
          </span>
        </label>
      </div>

      <div className="space-y-1.5 text-xs">
        <span className="block font-semibold text-ink-secondary">Estado inicial de la cuenta</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Estado inicial de la cuenta">
          {BILLING_STATUS_OPTIONS.map((opt) => {
            const selected = billingStatus === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                  selected
                    ? 'border-accent-border bg-accent-soft/60'
                    : 'border-border-subtle bg-surface-subtle/50 hover:bg-surface-hover'
                }`}
              >
                <input
                  type="radio"
                  name="billingStatus"
                  value={opt.value}
                  checked={selected}
                  onChange={() => onBillingStatusChange(opt.value)}
                  className="mt-0.5"
                />
                <span className="space-y-0.5">
                  <span className="block font-semibold text-ink-primary">{opt.title}</span>
                  <span className="block text-[11px] text-ink-muted">{opt.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </fieldset>
  );
}
