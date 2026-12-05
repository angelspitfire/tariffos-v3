'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react';
import {
  SAAS_PLANS,
  type SubscriptionBillingCycle,
  type SubscriptionPlanConfig,
} from '@tariffos/shared-types';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { clearMockSession } from '@/lib/funnel/funnel-storage';
import { useOnboardingWizard } from '@/lib/funnel/use-onboarding-wizard';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { FunnelBadge } from '../atoms/FunnelBadge';
import { FunnelButton } from '../atoms/FunnelButton';
import { FunnelCard } from '../atoms/FunnelCard';
import { LoginContextBanners } from '../molecules/LoginContextBanners';
import { OnboardingAdvancedAccordion } from '../molecules/OnboardingAdvancedAccordion';
import { OnboardingStepIdentity } from '../molecules/OnboardingStepIdentity';
import { OnboardingStepper } from '../molecules/OnboardingStepper';
import { OnboardingStepPlan } from './OnboardingStepPlan';

export interface ExpressOnboardingCardProps {
  cloudMode?: boolean;
  userId?: string;
  userEmail?: string;
  plans?: readonly SubscriptionPlanConfig[];
  preselectedPlanId?: string;
  preselectedCycle?: SubscriptionBillingCycle;
  initialFullName?: string;
}

export function ExpressOnboardingCard({
  cloudMode,
  userId,
  userEmail,
  plans = SAAS_PLANS,
  preselectedPlanId,
  preselectedCycle,
  initialFullName,
}: ExpressOnboardingCardProps) {
  const router = useRouter();
  const isCloud = cloudMode ?? isCloudModeEnabled();
  const w = useOnboardingWizard({
    isCloud,
    userId,
    plans,
    preselectedPlanId,
    preselectedCycle,
    initialFullName,
  });

  const handleSwitchAccount = async () => {
    w.setSubmitError(null);
    if (isCloud) {
      try {
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) {
          w.setSubmitError('No se pudo cerrar la sesión actual. Intenta nuevamente.');
          return;
        }
      } catch {
        w.setSubmitError('No se pudo cerrar la sesión actual. Intenta nuevamente.');
        return;
      }
    }
    clearMockSession();
    router.push('/login');
    if (isCloud) router.refresh();
  };

  return (
    <FunnelCard padding="p-6" className="space-y-5 shadow-xs">
      <div className="space-y-1.5">
        <FunnelBadge variant="accent">Configuración inicial</FunnelBadge>
        <h1 className="text-xl font-bold tracking-tight text-ink-primary">
          Prepara tu estación arancelaria
        </h1>
        <p className="text-xs text-ink-muted">
          Completa estos 2 pasos rápidos. Tu progreso queda guardado si necesitas continuar luego.
        </p>
      </div>

      <LoginContextBanners pendingQuery={w.pendingQuery} />

      <OnboardingStepper
        currentStep={w.step}
        onSelectStep={(next) => {
          w.setSubmitError(null);
          w.setStep(next);
        }}
      />

      <form onSubmit={(e) => void w.handleSubmit(e)} noValidate className="space-y-5">
        {w.step === 1 ? (
          <div className="space-y-4">
            <OnboardingStepIdentity
              fullName={w.fullName}
              role={w.role}
              brokerLicense={w.brokerLicense}
              taxId={w.taxId}
              companyName={w.companyName}
              fullNameError={w.fullNameError}
              companyNameError={w.companyNameError}
              fullNameRef={w.fullNameRef}
              companyNameRef={w.companyNameRef}
              onChangeFullName={(val) => {
                w.setFullName(val);
                if (w.fullNameError && val.trim().length >= 2) w.setFullNameError(null);
              }}
              onChangeRole={w.setRole}
              onChangeBrokerLicense={w.setBrokerLicense}
              onChangeTaxId={w.setTaxId}
              onChangeCompanyName={(val) => {
                w.setCompanyName(val);
                if (w.companyNameError && val.trim().length >= 2) w.setCompanyNameError(null);
              }}
            />

            <OnboardingAdvancedAccordion
              isCloud={isCloud}
              jurisdictionId={w.jurisdictionId}
              customsOffice={w.customsOffice}
              defaultIncoterm={w.incoterm}
              preferredCurrency={w.currency}
              approvalWorkflowMode={w.approvalMode}
              onChange={(patch) => {
                if (patch.jurisdictionId) w.setJurisdictionId(patch.jurisdictionId);
                if (patch.customsOffice) w.setCustomsOffice(patch.customsOffice);
                if (patch.defaultIncoterm) w.setIncoterm(patch.defaultIncoterm);
                if (patch.preferredCurrency) w.setCurrency(patch.preferredCurrency);
                if (patch.approvalWorkflowMode) w.setApprovalMode(patch.approvalWorkflowMode);
              }}
            />
          </div>
        ) : (
          <OnboardingStepPlan
            plans={plans}
            matchedPlan={w.matchedPlan}
            selectedPlanId={w.selectedPlanId}
            billingCycle={w.billingCycle}
            effectiveCycle={w.effectiveCycle}
            isOneTime={w.isOneTime}
            isPaidPlan={w.isPaidPlan}
            showPlanPicker={w.showPlanPicker}
            stationSummary={{
              companyName: w.companyName.trim(),
              customsOffice: w.customsOffice,
              incoterm: w.incoterm,
              currency: w.currency,
            }}
            onShowPlanPicker={() => w.setShowPlanPicker(true)}
            onChangeCycle={w.setBillingCycle}
            onSelectPlan={(planId, cycle) => {
              w.setSelectedPlanId(planId);
              if (cycle) w.setBillingCycle(cycle);
            }}
          />
        )}

        {w.submitError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300"
          >
            <span>{w.submitError}</span>
            {w.requiresReauth ? (
              <Link
                href="/login?next=/onboarding"
                className="font-semibold text-accent-ink underline"
              >
                Iniciar sesión
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 pt-1">
          {w.step > 1 ? (
            <FunnelButton
              type="button"
              variant="outline"
              size="lg"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => {
                w.setSubmitError(null);
                w.setStep(1);
              }}
            >
              Anterior
            </FunnelButton>
          ) : (
            <span />
          )}

          {w.step < 2 ? (
            <FunnelButton
              type="button"
              variant="primary"
              size="lg"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={w.handleNextStep}
            >
              Siguiente
            </FunnelButton>
          ) : (
            <FunnelButton
              type="submit"
              variant="primary"
              size="lg"
              isLoading={w.isSubmitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {w.isPaidPlan ? 'Continuar a activación de plan' : 'Entrar al workspace'}
            </FunnelButton>
          )}
        </div>
      </form>

      {userEmail ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3 text-[11px] text-ink-muted">
          <span className="truncate">
            Sesión iniciada como <strong className="text-ink-secondary">{userEmail}</strong>
          </span>
          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-ink-secondary hover:text-ink-primary hover:underline"
          >
            <LogOut className="h-3 w-3" aria-hidden="true" />
            Cambiar de cuenta
          </button>
        </div>
      ) : null}
    </FunnelCard>
  );
}
