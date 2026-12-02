'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, ShieldCheck } from 'lucide-react';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import {
  GLOBAL_LANDING_CONFIG,
  type LandingEditionConfig,
} from '@/lib/funnel/country-landings';
import { readMockSession, savePendingQuery } from '@/lib/funnel/funnel-storage';
import { useHasMockSession } from '@/lib/funnel/use-funnel-storage';
import { HeroOrbitalParticles } from '../atoms/HeroOrbitalParticles';
import { LandingHeroPreview } from '../molecules/LandingHeroPreview';
import { SELECT_LEAD_INTENT_EVENT } from './LandingLeadCaptureSection';

export interface LandingHeroProps {
  hasSession?: boolean;
  requiresAuth?: boolean;
  config?: LandingEditionConfig;
}

export function LandingHero({
  hasSession,
  requiresAuth,
  config = GLOBAL_LANDING_CONFIG,
}: LandingHeroProps) {
  const router = useRouter();
  const [heroPrompt, setHeroPrompt] = useState('');
  const hasClientSession = useHasMockSession();

  const isAuthenticated =
    requiresAuth !== undefined ? !requiresAuth : Boolean(hasSession ?? hasClientSession);

  const navigateTarget = (trimmed?: string) => {
    if (trimmed) {
      savePendingQuery(trimmed);
    }

    const needsAuth =
      requiresAuth !== undefined
        ? requiresAuth
        : isCloudModeEnabled() && !(hasSession ?? Boolean(readMockSession()));

    if (needsAuth) {
      router.push(config.onboardingHref);
      return;
    }
    router.push('/app');
  };

  const handleRequestGuidedDemo = () => {
    window.dispatchEvent(
      new CustomEvent(SELECT_LEAD_INTENT_EVENT, {
        detail: {
          intent: 'demo',
          notes: heroPrompt.trim() ? `Mercancía de prueba: ${heroPrompt.trim()}` : undefined,
        },
      }),
    );
  };

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = heroPrompt.trim();
    navigateTarget(trimmed || undefined);
  };

  const handlePrimaryCta = () => {
    if (isAuthenticated) {
      navigateTarget();
      return;
    }
    router.push(config.onboardingHref);
  };

  return (
    <>
      <div className="relative overflow-hidden bg-surface-app haforis-hero-light border-b border-border-hairline">
        <HeroOrbitalParticles />

        <section className="relative z-10 pt-8 sm:pt-12 pb-6 sm:pb-8">
          <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10">
            <div className="max-w-4xl mx-auto text-center space-y-4 tos-rise">
              <h1 className="haforis-hero-title text-ink-primary max-w-[23ch] mx-auto [text-wrap:balance]">
                {config.heroHeading}
              </h1>

              <p className="text-base sm:text-lg text-ink-secondary max-w-[58ch] mx-auto leading-relaxed">
                {config.heroSubtitle}
              </p>

              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handlePrimaryCta}
                  className="haforis-btn-lit haforis-cta-sheen inline-flex items-center px-7 min-h-[46px] rounded-full text-sm font-semibold text-ink-on-accent cursor-pointer active:translate-y-px whitespace-nowrap"
                >
                  {isAuthenticated ? 'Ir al workspace' : 'Activar Piloto Operativo'}
                </button>

                <a
                  href="#contacto"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent(SELECT_LEAD_INTENT_EVENT, { detail: 'demo' }));
                  }}
                  className="haforis-surface-lit haforis-card-interactive inline-flex items-center px-6 min-h-[46px] rounded-full border border-border-strong hover:bg-surface-hover text-sm font-semibold text-ink-primary whitespace-nowrap"
                >
                  Solicitar demo con tu factura
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span>Diseñado junto a especialistas en merceología venezolana</span>
                <span aria-hidden="true" className="hidden sm:inline-block h-3 w-px bg-border-strong" />
                <span>Piloto Operativo $150, 100% acreditable al Plan Agencia</span>
              </div>
            </div>
          </div>
        </section>

        <section
          id="demo"
          aria-labelledby="normative-scope-heading"
          className="relative z-10 pt-2 sm:pt-4 pb-[var(--section-gap-s)]"
        >
          <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-5 lg:px-8 space-y-10 tos-rise tos-delay-1">
            <LandingHeroPreview
              heroPrompt={heroPrompt}
              onChangePrompt={setHeroPrompt}
              onSubmitPrompt={handleHeroSubmit}
              onRequestGuidedDemo={handleRequestGuidedDemo}
              isAuthenticated={isAuthenticated}
            />

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pt-2">
              <div className="space-y-2 max-w-2xl">
                <h2
                  id="normative-scope-heading"
                  className="font-display text-2xl sm:text-4xl font-semibold text-ink-primary [text-wrap:balance]"
                >
                  {config.demoHeading}
                </h2>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                  {config.demoSubheading}
                </p>
              </div>

              <div className="shrink-0">
                <a
                  href="/samples/dictamen-ejemplo-tariffos.pdf"
                  download="Dictamen-Haforis-EXP-2026-0842.pdf"
                  className="haforis-surface-lit inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full border border-border-strong hover:bg-surface-hover text-sm font-medium text-ink-primary whitespace-nowrap transition-colors"
                >
                  <FileDown className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
                  <span>Descargar Dictamen PDF de ejemplo</span>
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-hairline text-xs text-ink-secondary">
              <div className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-ink-primary">Copiloto pericial con huella SHA-256:</strong>{' '}
                  {config.slug === 've'
                    ? 'diseñado para que el Agente de Aduanas revise, valide y suscriba cada dictamen bajo su Registro SENIAT.'
                    : 'diseñado para que el Agente de Aduanas revise, valide y suscriba cada dictamen con su credencial.'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                Vigente · {config.normativeBadge}
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
