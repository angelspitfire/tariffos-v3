import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@tariffos/database';
import type { SubscriptionBillingCycle } from '@tariffos/shared-types';
import { SuperAdminPreviewBanner } from '@/components/funnel/molecules/SuperAdminPreviewBanner';
import { PlanActivationTemplate } from '@/components/funnel/templates/PlanActivationTemplate';
import { resolvePlatformAdminContext } from '@/lib/admin/admin-session';
import { loadPublicPlans } from '@/lib/funnel/public-plans';
import { resolveCloudFunnelGateRedirect } from '@/lib/funnel/server-account-gate';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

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
  const redirectTarget = await resolveCloudFunnelGateRedirect({
    route: 'activate-plan',
    hasFunnelPlanParam: Boolean(params.plan),
    allowPreview,
    plan: params.plan,
    cycle: params.cycle,
  });
  if (redirectTarget) {
    redirect(redirectTarget);
  }

  const cloudMode = isCloudModeEnabled();
  const [plans, user, adminAuth] = await Promise.all([
    loadPublicPlans(),
    cloudMode ? getAuthenticatedUser().catch(() => null) : Promise.resolve(null),
    cloudMode ? resolvePlatformAdminContext('admin:read').catch(() => null) : Promise.resolve(null),
  ]);
  const isSuperAdmin = Boolean(adminAuth?.ok && adminAuth.context.role === 'super_admin');
  const membership = user
    ? await prisma.membership
        .findFirst({
          where: { userId: user.id },
          select: { name: true, tenant: { select: { name: true, plan: { select: { name: true } } } } },
        })
        .catch(() => null)
    : null;

  const metaName = user?.user_metadata?.full_name;
  const fallbackName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : undefined;
  const initialPayerName =
    membership?.tenant?.name?.trim() || membership?.name?.trim() || fallbackName;
  const initialCycle: SubscriptionBillingCycle = params.cycle === 'annual' ? 'annual' : 'monthly';

  return {
    isSuperAdmin,
    plans,
    initialPlanId: params.plan ?? membership?.tenant?.plan?.name ?? undefined,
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
