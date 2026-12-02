import { Check } from 'lucide-react';
import type {
  SubscriptionBillingCycle,
  SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import {
  isPlanAnnualOnly,
  isPlanCustomPricing,
  isPlanOneTime,
} from '@/lib/funnel/plan-recommender';
import { FunnelBadge, type FunnelBadgeVariant } from '../atoms/FunnelBadge';
import { FunnelButton } from '../atoms/FunnelButton';

export interface PlanCardProps {
  plan: SubscriptionPlanConfig;
  billingCycle: 'monthly' | 'annual';
  isRecommended?: boolean;
  onSelect: (planId: string, cycle: SubscriptionBillingCycle) => void;
}

function resolvePlanBadge(
  isRecommended: boolean,
  isPopular: boolean,
  oneTime: boolean,
  customPricing: boolean,
  annualOnly: boolean,
): { variant: FunnelBadgeVariant; label: string } | null {
  if (isRecommended) return { variant: 'accent', label: 'Recomendado' };
  if (isPopular) return { variant: 'accent', label: 'Más popular' };
  if (oneTime) return { variant: 'success', label: '100% acreditable' };
  if (customPricing) return { variant: 'neutral', label: 'Corporativo' };
  if (annualOnly) return { variant: 'neutral', label: 'Solo anual' };
  return null;
}

function buildPlanCardViewModel(
  plan: SubscriptionPlanConfig,
  billingCycle: 'monthly' | 'annual',
  isRecommended: boolean,
) {
  const customPricing = isPlanCustomPricing(plan);
  const oneTime = isPlanOneTime(plan);
  const annualOnly = isPlanAnnualOnly(plan);
  const showAnnual = !customPricing && !oneTime && (annualOnly || billingCycle === 'annual');
  const price = showAnnual ? plan.annualPriceUsd : plan.monthlyPriceUsd;
  const monthlyEquiv =
    showAnnual && plan.annualPriceUsd > 0 ? Math.round(plan.annualPriceUsd / 12) : null;
  const isPopular = plan.planId === 'agencia';
  const unitCostUsd =
    !customPricing && !oneTime && plan.monthlyQuota > 0 && price > 0
      ? (showAnnual ? price / 12 : price) / plan.monthlyQuota
      : null;

  const badge = resolvePlanBadge(isRecommended, isPopular, oneTime, customPricing, annualOnly);
  const ctaLabel = customPricing
    ? 'Contactar'
    : oneTime
      ? `Activar ${plan.name}`
      : `Elegir ${plan.name}`;
  const cardBorder = isRecommended
    ? 'border-accent-brand bg-surface-panel ring-2 ring-accent-brand/75 tos-comet-border'
    : isPopular
      ? 'border-accent-brand/60 bg-surface-panel ring-1 ring-accent-brand/20 tos-comet-border'
      : 'border-border-subtle bg-surface-panel';
  const selectedCycle: SubscriptionBillingCycle = customPricing
    ? 'custom'
    : showAnnual
      ? 'annual'
      : 'monthly';

  return {
    customPricing,
    oneTime,
    priceText: `$${price.toLocaleString('en-US')}`,
    priceSuffix: oneTime ? 'USD · pago único' : `USD/${showAnnual ? 'año' : 'mes'}`,
    quotaText: plan.monthlyQuota.toLocaleString('en-US'),
    creditableDays: plan.creditableDays ?? 30,
    monthlyEquivText: monthlyEquiv !== null ? `$${monthlyEquiv.toLocaleString('en-US')}/mes` : null,
    unitCostText: unitCostUsd !== null ? `~$${unitCostUsd.toFixed(2)}/clasif.` : null,
    badge,
    ctaLabel,
    ctaVariant: isPopular || isRecommended ? ('primary' as const) : ('outline' as const),
    cardBorder,
    selectedCycle,
  };
}

function PlanQuotaSummary({ vm }: { vm: ReturnType<typeof buildPlanCardViewModel> }) {
  if (vm.oneTime) {
    return (
      <>
        <span>{vm.quotaText} clasif. sin vencimiento</span>
        <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
        <span>Crédito por {vm.creditableDays} días</span>
        <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
        <span>100% acreditable</span>
      </>
    );
  }
  if (vm.monthlyEquivText) {
    return (
      <>
        <span>Equiv. {vm.monthlyEquivText}</span>
        <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
        <span>Hasta {vm.quotaText} clasif./mes</span>
      </>
    );
  }
  return (
    <>
      <span>Hasta {vm.quotaText} clasif./mes</span>
      {vm.unitCostText ? (
        <>
          <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
          <span>{vm.unitCostText}</span>
        </>
      ) : null}
    </>
  );
}

export function PlanCard({
  plan,
  billingCycle,
  isRecommended = false,
  onSelect,
}: PlanCardProps) {
  const vm = buildPlanCardViewModel(plan, billingCycle, isRecommended);

  return (
    <div className={`p-6 rounded-[24px] border flex flex-col justify-between gap-6 tos-card-lift ${vm.cardBorder}`}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 min-h-[24px]">
          <h3 className="text-base font-bold text-ink-primary">{plan.name}</h3>
          {vm.badge ? <FunnelBadge variant={vm.badge.variant}>{vm.badge.label}</FunnelBadge> : null}
        </div>

        <div>
          {vm.customPricing ? (
            <>
              <div className="text-3xl font-bold text-ink-primary tracking-tight">A medida</div>
              <div className="text-[11px] text-ink-muted mt-1">
                Volumen, usuarios y sucursales según tu operación
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-3xl font-bold text-ink-primary">{vm.priceText}</span>
                <span className="text-xs text-ink-muted">{vm.priceSuffix}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-ink-muted tabular-nums mt-1">
                <PlanQuotaSummary vm={vm} />
              </div>
            </>
          )}
        </div>

        <p className="text-xs text-ink-muted leading-relaxed">{plan.description}</p>

        <ul className="space-y-2 pt-3 border-t border-border-hairline">
          {plan.features.map((feat) => (
            <li key={feat} className="flex items-start gap-2 text-xs text-ink-secondary">
              <Check className="w-3.5 h-3.5 text-accent-ink shrink-0 mt-0.5" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </div>

      <FunnelButton
        variant={vm.ctaVariant}
        size="md"
        className="w-full min-h-[44px] rounded-full whitespace-nowrap"
        onClick={() => onSelect(plan.planId, vm.selectedCycle)}
      >
        {vm.ctaLabel}
      </FunnelButton>
    </div>
  );
}
