import { Check } from 'lucide-react';
import type {
  SubscriptionBillingCycle,
  SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { resolvePlanOffer } from '@/lib/funnel/plan-pricing';
import { FunnelBadge, type FunnelBadgeVariant } from '../atoms/FunnelBadge';
import { FunnelButton } from '../atoms/FunnelButton';

export interface PlanCardProps {
  plan: SubscriptionPlanConfig;
  billingCycle: 'monthly' | 'annual';
  isRecommended?: boolean;
  onSelect: (planId: string, cycle: SubscriptionBillingCycle) => void;
}

function resolvePlanBadge(
  opts: { isRecommended: boolean; isPopular: boolean; isFree: boolean; remainingTrialSeats?: number; oneTime: boolean; customPricing: boolean; annualOnly: boolean },
): { variant: FunnelBadgeVariant; label: string } | null {
  if (opts.isRecommended) return { variant: 'accent', label: 'Recomendado' };
  if (opts.isPopular) return { variant: 'accent', label: 'Más popular' };
  if (opts.isFree) {
    return opts.remainingTrialSeats !== undefined
      ? { variant: 'success', label: `Quedan ${opts.remainingTrialSeats} cupos` }
      : { variant: 'success', label: 'Sin tarjeta' };
  }
  if (opts.oneTime) return { variant: 'success', label: '100% acreditable' };
  if (opts.customPricing) return { variant: 'neutral', label: 'Corporativo' };
  if (opts.annualOnly) return { variant: 'neutral', label: 'Solo anual' };
  return null;
}

function buildPlanCardViewModel(plan: SubscriptionPlanConfig, billingCycle: 'monthly' | 'annual', isRecommended: boolean) {
  const offer = resolvePlanOffer(plan, billingCycle);
  const { isCustomPricing: customPricing, isOneTime: oneTime, isAnnualOnly: annualOnly, isFree } = offer;
  const isPopular = plan.planId === 'agencia';
  const badge = resolvePlanBadge({
    isRecommended, isPopular, isFree, remainingTrialSeats: plan.remainingTrialSeats, oneTime, customPricing, annualOnly,
  });
  const ctaLabel = customPricing
    ? 'Contactar'
    : isFree
      ? `Empezar con ${plan.name}`
      : oneTime
        ? `Activar ${plan.name}`
        : `Elegir ${plan.name}`;
  const isFlagship = isPopular || isRecommended;
  const cardBorder = isFlagship
    ? 'border-2 border-accent-brand haforis-navy-lit haforis-card-interactive text-ink-on-inverted'
    : 'border border-border-subtle haforis-surface-lit haforis-card-interactive text-ink-primary';

  return {
    customPricing,
    isFree,
    oneTime,
    maxUsers: plan.maxUsers ?? 1,
    priceText: offer.priceText,
    priceSuffix: offer.priceSuffix,
    quotaText: plan.monthlyQuota.toLocaleString('en-US'),
    creditableDays: plan.creditableDays ?? 30,
    monthlyEquivText: offer.monthlyEquivalentUsd !== null ? `$${offer.monthlyEquivalentUsd.toLocaleString('en-US')}/mes` : null,
    unitCostText: offer.estimatedUnitCostUsd !== null ? `~$${offer.estimatedUnitCostUsd.toFixed(2)}/clasif.` : null,
    badge,
    ctaLabel,
    ctaVariant: isFlagship ? ('primary' as const) : ('outline' as const),
    isFlagship,
    cardBorder,
    selectedCycle: offer.effectiveCycle,
  };
}

function PlanQuotaSummary({ vm }: { vm: ReturnType<typeof buildPlanCardViewModel> }) {
  if (vm.isFree) {
    return (
      <>
        <span>{vm.quotaText} clasif. incluidas</span>
        <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
        <span>
          {vm.maxUsers} {vm.maxUsers === 1 ? 'usuario' : 'usuarios'}
        </span>
      </>
    );
  }
  if (vm.oneTime) {
    return (
      <>
        <span>{vm.quotaText} clasif. sin vencimiento</span>
        <span aria-hidden="true" className="h-3 w-px bg-border-subtle" />
        <span>Crédito por {vm.creditableDays} días</span>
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

  const primaryInk = vm.isFlagship ? 'text-ink-on-inverted' : 'text-ink-primary';
  const mutedInk = vm.isFlagship ? 'text-[var(--ink-navy-muted)]' : 'text-ink-muted';
  const bodyInk = vm.isFlagship ? 'text-ink-on-inverted' : 'text-ink-secondary';
  const dividerClass = vm.isFlagship ? 'border-[var(--border-navy)]' : 'border-border-hairline';

  return (
    <div id={`plan-card-${plan.planId}`} className={`scroll-mt-24 p-6 sm:p-8 rounded-xl flex flex-col justify-between gap-6 ${vm.cardBorder}`}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 min-h-[24px]">
          <h3 className={`haforis-card-title ${primaryInk}`}>{plan.name}</h3>
          {vm.badge ? (
            vm.isFlagship ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/15 border border-white/25 text-ink-on-inverted">
                {vm.badge.label}
              </span>
            ) : (
              <FunnelBadge variant={vm.badge.variant}>{vm.badge.label}</FunnelBadge>
            )
          ) : null}
        </div>

        <div>
          {vm.customPricing ? (
            <>
              <div className={`font-display text-4xl font-semibold tracking-tight ${primaryInk}`}>A medida</div>
              <div className={`text-[11px] mt-1 ${mutedInk}`}>
                Volumen, usuarios y sucursales según tu operación
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className={`font-display text-4xl font-semibold tracking-tight ${primaryInk}`}>{vm.priceText}</span>
                <span className={`text-xs ${mutedInk}`}>{vm.priceSuffix}</span>
              </div>
              <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums mt-1 ${mutedInk}`}>
                <PlanQuotaSummary vm={vm} />
              </div>
            </>
          )}
        </div>

        <p className={`text-xs leading-relaxed ${mutedInk}`}>{plan.description}</p>

        <ul className={`space-y-2 pt-3 border-t ${dividerClass}`}>
          {plan.features.map((feat) => (
            <li key={feat} className={`flex items-start gap-2 text-xs ${bodyInk}`}>
              <Check className="w-3.5 h-3.5 text-accent-brand shrink-0 mt-0.5" aria-hidden="true" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </div>

      <FunnelButton
        variant={vm.ctaVariant}
        size="md"
        className="w-full min-h-[48px] rounded-full whitespace-nowrap"
        onClick={() => onSelect(plan.planId, vm.selectedCycle)}
      >
        {vm.ctaLabel}
      </FunnelButton>
    </div>
  );
}
