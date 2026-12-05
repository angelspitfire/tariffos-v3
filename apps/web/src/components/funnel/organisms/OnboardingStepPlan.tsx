'use client';

import { Building2, CheckCircle2, Globe } from 'lucide-react';
import type { SubscriptionBillingCycle, SubscriptionPlanConfig } from '@tariffos/shared-types';
import { isPlanCustomPricing } from '@/lib/funnel/plan-pricing';
import { OnboardingPlanPicker } from './OnboardingPlanPicker';

export interface OnboardingStationSummary {
  companyName: string;
  customsOffice: string;
  incoterm: string;
  currency: string;
}

export interface OnboardingStepPlanProps {
  plans: readonly SubscriptionPlanConfig[];
  matchedPlan?: SubscriptionPlanConfig;
  selectedPlanId: string;
  billingCycle: SubscriptionBillingCycle;
  effectiveCycle: SubscriptionBillingCycle;
  isOneTime: boolean;
  isPaidPlan: boolean;
  showPlanPicker: boolean;
  stationSummary?: OnboardingStationSummary;
  onShowPlanPicker: () => void;
  onChangeCycle: (cycle: SubscriptionBillingCycle) => void;
  onSelectPlan: (planId: string, cycle?: SubscriptionBillingCycle) => void;
}

export function OnboardingStepPlan({
  plans,
  matchedPlan,
  selectedPlanId,
  billingCycle,
  effectiveCycle,
  isOneTime,
  isPaidPlan,
  showPlanPicker,
  stationSummary,
  onShowPlanPicker,
  onChangeCycle,
  onSelectPlan,
}: OnboardingStepPlanProps) {
  if (!showPlanPicker && matchedPlan) {
    const isCustom = isPlanCustomPricing(matchedPlan);
    const priceLabel = isCustom
      ? 'A medida'
      : isOneTime
        ? `$${matchedPlan.monthlyPriceUsd} · Pago único`
        : isPaidPlan
          ? `$${effectiveCycle === 'annual' ? matchedPlan.annualPriceUsd : matchedPlan.monthlyPriceUsd}/${effectiveCycle === 'annual' ? 'año' : 'mes'}`
          : 'Gratis';

    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-accent-border bg-accent-soft/50 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-ink-primary">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-ink" />
              <span>
                Plan preseleccionado: <strong>{matchedPlan.name}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onShowPlanPicker}
              className="cursor-pointer text-[11px] font-semibold text-accent-ink hover:underline"
            >
              Cambiar
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pl-6 text-[11px] text-ink-secondary">
            <span>
              {matchedPlan.monthlyQuota.toLocaleString('en-US')} clasificaciones
              {isOneTime || (!isPaidPlan && !isCustom) ? '' : ' / mes'}
            </span>
            <span className="font-mono font-semibold text-accent-ink tabular-nums">{priceLabel}</span>
          </div>
        </div>

        {stationSummary?.companyName ? (
          <div className="rounded-xl border border-border-subtle bg-surface-muted/40 p-3.5 text-xs space-y-2">
            <p className="text-[11px] font-semibold text-ink-muted">Resumen de tu estación</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                <span className="truncate font-medium text-ink-primary">{stationSummary.companyName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 truncate">
                <Globe className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                <span className="truncate">
                  {stationSummary.customsOffice} · {stationSummary.incoterm}/{stationSummary.currency}
                </span>
              </span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {selectedPlanId === 'trial' && !matchedPlan ? (
        <div
          role="status"
          className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200"
        >
          Los cupos de Prueba Gratis se agotaron por ahora. Selecciona otro plan para continuar.
        </div>
      ) : null}
      <OnboardingPlanPicker
        plans={plans}
        selectedPlanId={selectedPlanId}
        billingCycle={billingCycle}
        onChangeCycle={onChangeCycle}
        onSelect={onSelectPlan}
      />
    </div>
  );
}
