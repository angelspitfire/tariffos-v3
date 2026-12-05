'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  SAAS_PLANS,
  type SubscriptionBillingCycle,
  type SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { isPlanCustomPricing, resolvePlanOffer } from '@/lib/funnel/plan-pricing';
import type { PlanRecommendation } from '@/lib/funnel/plan-recommender';
import { FunnelBadge } from '../atoms/FunnelBadge';
import { PlanRecommender } from './PlanRecommender';

export interface OnboardingPlanPickerProps {
  plans?: readonly SubscriptionPlanConfig[];
  selectedPlanId: string;
  billingCycle?: SubscriptionBillingCycle;
  onChangeCycle?: (cycle: SubscriptionBillingCycle) => void;
  onSelect?: (planId: string, cycle?: SubscriptionBillingCycle) => void;
  onSelectPlan?: (planId: string, cycle: SubscriptionBillingCycle) => void;
}

export function OnboardingPlanPicker({
  plans = SAAS_PLANS,
  selectedPlanId,
  billingCycle = 'monthly',
  onChangeCycle,
  onSelect,
  onSelectPlan,
}: OnboardingPlanPickerProps) {
  const [recommendedPlanId, setRecommendedPlanId] = useState<string | null>(null);

  const visiblePlans = [...plans]
    .filter((p) => p.published && !isPlanCustomPricing(p))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const handleApplyRecommendation = (rec: PlanRecommendation) => {
    setRecommendedPlanId(rec.planId);
    if (rec.planId === 'enterprise') return;
    onChangeCycle?.(rec.recommendedCycle);
    onSelect?.(rec.planId, rec.recommendedCycle);
    onSelectPlan?.(rec.planId, rec.recommendedCycle);
  };

  return (
    <div className="space-y-4 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="block text-xs font-semibold text-ink-muted">
          Elige cómo empezar
        </span>
        {onChangeCycle ? (
          <div className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle p-1">
            {(
              [
                { id: 'monthly', label: 'Mensual' },
                { id: 'annual', label: 'Anual (2 meses gratis)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeCycle(opt.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  billingCycle === opt.id
                    ? 'bg-surface-panel text-ink-primary shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        className={`grid grid-cols-1 gap-3.5 ${
          visiblePlans.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
        }`}
      >
        {visiblePlans.map((plan) => {
          const selected = plan.planId === selectedPlanId;
          const isRec = plan.planId === recommendedPlanId;
          const offer = resolvePlanOffer(plan, billingCycle);
          const resolvedCycle = offer.effectiveCycle;

          const unitLabel = offer.isFree
            ? 'gratis'
            : offer.isOneTime
              ? 'pago único'
              : offer.showAnnual
                ? '/año'
                : '/mes';

          const badgeText = isRec
            ? 'Recomendado'
            : plan.remainingTrialSeats !== undefined
              ? `Quedan ${plan.remainingTrialSeats} cupos`
              : offer.isFree
                ? 'Sin tarjeta'
                : offer.isOneTime
                  ? 'Acreditable'
                  : null;

          const quotaLabel = `${plan.monthlyQuota.toLocaleString('en-US')} clasif.${
            offer.isOneTime || offer.isFree ? '' : '/mes'
          } · ${plan.maxUsers} ${plan.maxUsers === 1 ? 'usuario' : 'usuarios'}`;

          return (
            <button
              key={plan.planId}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                onSelect?.(plan.planId, resolvedCycle);
                onSelectPlan?.(plan.planId, resolvedCycle);
              }}
              className={`flex flex-col justify-between gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                selected
                  ? 'border-accent-brand bg-accent-soft/55 ring-1 ring-accent-brand shadow-xs'
                  : 'border-border-subtle bg-surface-panel hover:border-border-strong hover:bg-surface-muted/30'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-ink-primary leading-tight">
                    {plan.name}
                  </span>
                  {badgeText ? (
                    <FunnelBadge variant={isRec || offer.isFree ? 'accent' : 'neutral'}>
                      {badgeText}
                    </FunnelBadge>
                  ) : null}
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold tracking-tight text-ink-primary font-mono tabular-nums">
                    {offer.priceText}
                  </span>
                  <span className="text-[11px] font-medium text-ink-muted">{unitLabel}</span>
                </div>

                <p className="text-[11px] font-semibold text-ink-secondary">{quotaLabel}</p>
              </div>

              <ul className="space-y-1.5 border-t border-border-hairline pt-2.5 text-[11px] text-ink-secondary">
                {plan.features.slice(0, 3).map((feat) => (
                  <li key={feat} className="flex items-start gap-1.5 leading-snug">
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-accent-ink mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="line-clamp-2">{feat}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-ink-muted">
        ¿Tu agencia supera las 1,000 clasificaciones mensuales?{' '}
        <Link href="/#contacto" className="font-semibold text-accent-ink hover:underline">
          Solicita cotización Enterprise a medida
        </Link>
        .
      </p>

      <PlanRecommender
        plans={[...plans]}
        onApplyRecommendation={handleApplyRecommendation}
      />
    </div>
  );
}
