'use client';

import { ArrowLeft, ArrowRight, LogOut, Sparkles } from 'lucide-react';
import type { OnboardingWizardStep } from '@/lib/funnel/funnel-storage';
import { FunnelButton } from '../atoms/FunnelButton';

export interface OnboardingCardFooterProps {
  step: OnboardingWizardStep;
  isPaidPlan: boolean;
  isCustomPlan: boolean;
  isSubmitting: boolean;
  userEmail?: string;
  onBack: () => void;
  onNext: () => void;
  onCourtesyStart: () => void;
  onSwitchAccount: () => void;
}

export function OnboardingCardFooter({
  step,
  isPaidPlan,
  isCustomPlan,
  isSubmitting,
  userEmail,
  onBack,
  onNext,
  onCourtesyStart,
  onSwitchAccount,
}: OnboardingCardFooterProps) {
  const showCourtesyOption = step === 2 && isPaidPlan && !isCustomPlan;

  return (
    <div className="space-y-3">
      {showCourtesyOption ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-muted/40 px-3.5 py-2.5 text-xs">
          <p className="text-[11px] text-ink-secondary">
            Incluye 3 consultas RGI inmediatas (sellado PDF oficial y lotes &gt;5 filas requieren activar tu plan).
          </p>
          <FunnelButton
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            leftIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onCourtesyStart}
          >
            Probar 3 consultas de cortesía
          </FunnelButton>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 pt-1">
        {step > 1 ? (
          <FunnelButton
            type="button"
            variant="outline"
            size="lg"
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            onClick={onBack}
          >
            Anterior
          </FunnelButton>
        ) : (
          <span />
        )}

        {step < 2 ? (
          <FunnelButton
            type="button"
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            onClick={onNext}
          >
            Siguiente
          </FunnelButton>
        ) : (
          <FunnelButton
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          >
            {isPaidPlan ? 'Continuar a activación de plan' : 'Entrar al workspace'}
          </FunnelButton>
        )}
      </div>

      {userEmail ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3 text-[11px] text-ink-muted">
          <span className="truncate">
            Sesión iniciada como <strong className="text-ink-secondary">{userEmail}</strong>
          </span>
          <button
            type="button"
            onClick={onSwitchAccount}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-ink-secondary hover:text-ink-primary hover:underline focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none rounded"
          >
            <LogOut className="h-3 w-3" aria-hidden="true" />
            Cambiar de cuenta
          </button>
        </div>
      ) : null}
    </div>
  );
}
