import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { SubscriptionBillingCycle } from '@tariffos/shared-types';
import { SuperAdminPreviewBanner } from '@/components/funnel/molecules/SuperAdminPreviewBanner';
import { PlanActivationTemplate } from '@/components/funnel/templates/PlanActivationTemplate';
import { loadPublicPlans } from '@/lib/funnel/public-plans';
import { resolveAccountGateSession } from '@/lib/funnel/server-account-gate';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Activar plan | Haforis',
  robots: { index: false, follow: false },
};

interface ActivatePlanSearchParams {
  plan?: string;
  cycle?: string;
  preview?: string;
}

interface ActivatePlanPageProps {
  searchParams: Promise<ActivatePlanSearchParams>;
}

async function resolveActivatePlanProps(params: ActivatePlanSearchParams) {
  const allowPreview = params.preview === '1' || params.preview === 'true';
  const [gate, plans] = await Promise.all([
    resolveAccountGateSession({
      route: 'activate-plan',
      hasFunnelPlanParam: Boolean(params.plan),
      allowPreview,
      plan: params.plan,
      cycle: params.cycle,
    }),
    loadPublicPlans(),
  ]);
  if (gate.redirectTo) {
    redirect(gate.redirectTo);
  }

  const { user, isSuperAdmin, membership } = gate;
  const metaName = user?.user_metadata?.full_name;
  const fallbackName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : undefined;
  const initialPayerName =
    membership?.tenantName?.trim() || membership?.memberName?.trim() || fallbackName;
  const initialCycle: SubscriptionBillingCycle = params.cycle === 'annual' ? 'annual' : 'monthly';

  return {
    isSuperAdmin,
    plans,
    initialPlanId: params.plan ?? membership?.planName ?? undefined,
    initialCycle,
    initialPayerName,
    initialPayerEmail: user?.email ?? undefined,
  };
}

async function ActivatePlanContent({ searchParams }: ActivatePlanPageProps) {
  const { isSuperAdmin, ...templateProps } = await resolveActivatePlanProps(await searchParams);
  return (
    <>
      {isSuperAdmin ? (
        <div className="bg-surface-app pt-4 px-4">
          <div className="max-w-4xl mx-auto">
            <SuperAdminPreviewBanner />
          </div>
        </div>
      ) : null}
      <PlanActivationTemplate {...templateProps} />
    </>
  );
}

export default function ActivatePlanPage(props: ActivatePlanPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-app flex items-center justify-center text-xs text-ink-muted">
          Cargando planes...
        </div>
      }
    >
      <ActivatePlanContent {...props} />
    </Suspense>
  );
}
