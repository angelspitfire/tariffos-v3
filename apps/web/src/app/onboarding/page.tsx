import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { SubscriptionBillingCycle } from '@tariffos/shared-types';
import { BrandMark } from '@/components/funnel/atoms/BrandMark';
import { SuperAdminPreviewBanner } from '@/components/funnel/molecules/SuperAdminPreviewBanner';
import { ExpressOnboardingCard } from '@/components/funnel/organisms/ExpressOnboardingCard';
import { loadPublicPlans } from '@/lib/funnel/public-plans';
import { resolveAccountGateSession } from '@/lib/funnel/server-account-gate';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Configurar espacio de trabajo | Haforis',
  robots: { index: false, follow: false },
};

interface OnboardingPageProps {
  searchParams: Promise<{
    plan?: string;
    cycle?: string;
    preview?: string;
  }>;
}

async function OnboardingContent({ searchParams }: OnboardingPageProps) {
  const params = await searchParams;
  const allowPreview = params.preview === '1' || params.preview === 'true';
  const [gate, plans] = await Promise.all([
    resolveAccountGateSession({
      route: 'onboarding',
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
  const { user, isSuperAdmin } = gate;
  const metaName = user?.user_metadata?.full_name;
  const initialFullName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : undefined;
  const cycle: SubscriptionBillingCycle | undefined =
    params.cycle === 'annual' || params.cycle === 'monthly' ? params.cycle : undefined;

  return (
    <div className="space-y-4">
      {isSuperAdmin ? <SuperAdminPreviewBanner /> : null}
      <ExpressOnboardingCard
        plans={plans}
        userId={user?.id}
        userEmail={user?.email ?? undefined}
        preselectedPlanId={params.plan}
        preselectedCycle={cycle}
        initialFullName={initialFullName}
      />
    </div>
  );
}

export default function OnboardingPage(props: OnboardingPageProps) {
  return (
    <main id="workspace-main" className="flex min-h-screen flex-col items-center justify-center bg-surface-app px-4 py-10">
      <div className="w-full max-w-4xl space-y-6">
        <div className="flex justify-center">
          <BrandMark />
        </div>
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center rounded-2xl border border-border-subtle bg-surface-panel text-xs text-ink-muted">
              Preparando configuración...
            </div>
          }
        >
          <OnboardingContent {...props} />
        </Suspense>
      </div>
    </main>
  );
}
