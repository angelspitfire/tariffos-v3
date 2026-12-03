import { describe, expect, it } from 'vitest';
import { SAAS_PLANS, type ManualPaymentRecord } from '@tariffos/shared-types';
import { resolvePlanOffer } from './plan-pricing';

describe('plan-pricing (single pricing & cycle policy)', () => {
  it('forces oneTime plans to monthly and applies verified Pilot credit on Agencia', () => {
    const pilot = SAAS_PLANS.find((p) => p.planId === 'pilot')!;
    const agencia = SAAS_PLANS.find((p) => p.planId === 'agencia')!;

    const pilotOffer = resolvePlanOffer(pilot, 'annual');
    expect(pilotOffer.isOneTime).toBe(true);
    expect(pilotOffer.effectiveCycle).toBe('monthly');
    expect(pilotOffer.listAmountUsd).toBe(pilot.monthlyPriceUsd);
    expect(pilotOffer.compactPriceLabel).toContain('pago único');

    const recentVerifiedPilot: ManualPaymentRecord = {
      paymentId: 'PAY-1',
      userId: 'u-1',
      tenantId: 't-1',
      userEmail: 'a@b.com',
      planId: 'pilot',
      planName: 'Piloto',
      billingCycle: 'monthly',
      monthsCovered: 1,
      amount: 150,
      currency: 'USD',
      method: 'zelle',
      referenceCode: 'REF-1',
      paidAt: new Date().toISOString(),
      status: 'verified',
      verifiedAt: new Date().toISOString(),
    };

    const agenciaWithCredit = resolvePlanOffer(agencia, 'annual', [recentVerifiedPilot]);
    expect(agenciaWithCredit.effectiveCycle).toBe('annual');
    expect(agenciaWithCredit.creditApplied?.amountUsd).toBe(150);
    expect(agenciaWithCredit.payableAmountUsd).toBe(Math.max(0, agencia.annualPriceUsd - 150));
    expect(agenciaWithCredit.annualSavingsUsd).toBe(
      Math.max(0, agencia.monthlyPriceUsd * 12 - agencia.annualPriceUsd),
    );
  });

  it('resolves customPricing plans to custom cycle and non-paid status', () => {
    const enterprise = SAAS_PLANS.find((p) => p.planId === 'enterprise')!;
    const offer = resolvePlanOffer(enterprise, 'monthly');
    expect(offer.isCustomPricing).toBe(true);
    expect(offer.isPaidPlan).toBe(false);
    expect(offer.effectiveCycle).toBe('custom');
    expect(offer.compactPriceLabel).toBe('A medida');
  });
});
