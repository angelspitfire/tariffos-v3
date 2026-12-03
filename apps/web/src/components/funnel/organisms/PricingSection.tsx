'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, MessageCircle } from 'lucide-react';
import {
  SAAS_PLANS,
  type SubscriptionBillingCycle,
  type SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { saveSelectedPlan } from '@/lib/funnel/funnel-storage';
import { buildWhatsAppSupportUrl } from '@/lib/funnel/payment-methods';
import {
  isPlanAnnualOnly,
  isPlanCustomPricing,
  isPlanFree,
} from '@/lib/funnel/plan-pricing';
import type { PlanRecommendation } from '@/lib/funnel/plan-recommender';
import { CorporatePlanBanner } from '../molecules/CorporatePlanBanner';
import { PlanCard } from '../molecules/PlanCard';
import { TrialPlanBanner } from '../molecules/TrialPlanBanner';
import { SELECT_LEAD_INTENT_EVENT } from './LandingLeadCaptureSection';
import { PlanRecommender } from './PlanRecommender';

export interface PricingSectionProps {
  plans?: readonly SubscriptionPlanConfig[];
  onSelectPlan?: (planId: string, billingCycle: SubscriptionBillingCycle) => void;
}

export function PricingSection({
  plans = SAAS_PLANS,
  onSelectPlan,
}: PricingSectionProps) {
  const router = useRouter();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [recommendedPlanId, setRecommendedPlanId] = useState<string | null>(null);

  const visiblePlans = [...plans]
    .filter((p) => p.published)
    .sort((a, b) => {
      const aCustom = isPlanCustomPricing(a) ? 1 : 0;
      const bCustom = isPlanCustomPricing(b) ? 1 : 0;
      if (aCustom !== bCustom) return aCustom - bCustom;
      return a.sortOrder - b.sortOrder;
    });

  const freeBannerPlan = visiblePlans.find((p) => isPlanFree(p));
  const ladderPlans = visiblePlans.filter((p) => !isPlanFree(p));
  const shouldSplitCorporate = ladderPlans.length > 4;
  const corporateBannerPlan = shouldSplitCorporate
    ? ladderPlans.find((p) => isPlanCustomPricing(p) || isPlanAnnualOnly(p))
    : undefined;
  const gridPlans = corporateBannerPlan
    ? ladderPlans.filter((p) => p.planId !== corporateBannerPlan.planId)
    : ladderPlans;
  const gridColsClass =
    gridPlans.length <= 2
      ? 'grid-cols-1 md:grid-cols-2'
      : gridPlans.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  const handleSelectPlan = (planId: string, cycle: SubscriptionBillingCycle) => {
    const chosen = visiblePlans.find((p) => p.planId === planId);
    if (chosen && isPlanCustomPricing(chosen)) {
      if (onSelectPlan) {
        onSelectPlan(planId, 'custom');
        return;
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SELECT_LEAD_INTENT_EVENT, { detail: 'enterprise' }));
      }
      router.push('#contacto');
      return;
    }
    saveSelectedPlan(planId, cycle);
    if (onSelectPlan) {
      onSelectPlan(planId, cycle);
      return;
    }
    router.push(`/onboarding?plan=${encodeURIComponent(planId)}&cycle=${cycle}`);
  };

  const handleApplyRecommendation = (rec: PlanRecommendation) => {
    setRecommendedPlanId(rec.planId);
    setBillingCycle(rec.recommendedCycle);
  };

  return (
    <section id="planes" className="py-[var(--section-gap-l)] bg-surface-app">
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-10">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <h2 className="haforis-section-title text-ink-primary [text-wrap:balance] mx-auto">
            Invierte en precisión arancelaria, no en multas ni demoras portuarias
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            Valida Haforis con tus propios despachos mediante el Piloto Operativo de $150 (100% acreditable al Plan Agencia mensual o anual) o activa la estación completa de tu agencia en menos de 24 horas hábiles.
          </p>

          <div className="pt-2 flex justify-center">
            <fieldset
              aria-label="Ciclo de facturación"
              className="inline-flex items-center gap-1 p-1 bg-surface-panel border border-border-subtle rounded-full"
            >
              {(
                [
                  { id: 'monthly', label: 'Mensual' },
                  { id: 'annual', label: 'Anual (2 meses gratis)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={billingCycle === opt.id}
                  onClick={() => setBillingCycle(opt.id)}
                  className={`px-4 min-h-[44px] text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    billingCycle === opt.id
                      ? 'bg-surface-inverted text-ink-on-inverted'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </fieldset>
          </div>
        </div>

        <PlanRecommender
          plans={visiblePlans}
          onApplyRecommendation={handleApplyRecommendation}
        />

        {freeBannerPlan ? (
          <TrialPlanBanner
            plan={freeBannerPlan}
            isRecommended={recommendedPlanId === freeBannerPlan.planId}
            onSelect={() => handleSelectPlan(freeBannerPlan.planId, 'monthly')}
          />
        ) : null}

        <div className={`grid ${gridColsClass} gap-6 items-stretch`}>
          {gridPlans.map((plan) => (
            <PlanCard
              key={plan.planId}
              plan={plan}
              billingCycle={billingCycle}
              isRecommended={recommendedPlanId === plan.planId}
              onSelect={handleSelectPlan}
            />
          ))}
        </div>

        {corporateBannerPlan ? (
          <CorporatePlanBanner
            plan={corporateBannerPlan}
            isRecommended={recommendedPlanId === corporateBannerPlan.planId}
            onSelect={() => handleSelectPlan(corporateBannerPlan.planId, 'custom')}
          />
        ) : null}

        <div className="border-t border-border-subtle pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-sm text-ink-secondary">
          <div className="lg:col-span-7 leading-relaxed">
            <strong className="font-semibold text-ink-primary">El costo real de una discrepancia:</strong>{' '}
            Una sola sanción por declaración incorrecta bajo la Ley Orgánica de Aduanas (anclada al TCMMV del BCV), la pérdida de una exoneración o tres días de almacenaje extra en puerto superan el costo anual completo del Plan Agencia.
          </div>
          <div className="lg:col-span-5 lg:border-l lg:border-border-subtle lg:pl-6 space-y-2 text-xs text-ink-muted">
            <p className="inline-flex items-start gap-2 text-ink-primary font-medium">
              <Clock className="w-4 h-4 text-accent-ink shrink-0 mt-0.5" aria-hidden="true" />
              <span>Activación verificada en menos de 24 horas hábiles, Piloto 100% acreditable en 30 días</span>
            </p>
            <p>Zelle, Transferencia USD/EUR, Binance Pay (USDT) y Pago Móvil (BCV)</p>
            {buildWhatsAppSupportUrl('Hola, quiero consultar los planes y activación de Haforis Venezuela.') ? (
              <a
                href={buildWhatsAppSupportUrl('Hola, quiero consultar los planes y activación de Haforis Venezuela.') ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline underline-offset-4 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Hablar por WhatsApp Comercial</span>
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
