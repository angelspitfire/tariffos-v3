'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, ShieldCheck } from 'lucide-react';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { GLOBAL_LANDING_CONFIG, type LandingEditionConfig } from '@/lib/funnel/country-landings';
import { readMockSession, savePendingQuery } from '@/lib/funnel/funnel-storage';
import type { HeroSampleCase } from '@/lib/funnel/hero-samples';
import { useHasMockSession } from '@/lib/funnel/use-funnel-storage';
import { HeroOrbitalParticles } from '../atoms/HeroOrbitalParticles';
import { HeroQuickTryBar } from '../molecules/HeroQuickTryBar';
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
  const heroStageRef = useRef<HTMLElement | null>(null);
  const heroStickyRef = useRef<HTMLDivElement | null>(null);
  const [heroPrompt, setHeroPrompt] = useState('');
  const hasClientSession = useHasMockSession();

  const isAuthenticated =
    requiresAuth !== undefined ? !requiresAuth : Boolean(hasSession ?? hasClientSession);

  const navigateTarget = (trimmed?: string) => {
    if (trimmed) savePendingQuery(trimmed);
    const needsAuth =
      requiresAuth !== undefined
        ? requiresAuth
        : isCloudModeEnabled() && !(hasSession ?? Boolean(readMockSession()));
    router.push(needsAuth ? config.onboardingHref : '/app');
  };

  const handleSelectQuickSample = (sample: HeroSampleCase) => {
    setHeroPrompt(sample.prompt);
    document.getElementById('demo')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const handleFocusDemoInput = () => {
    document.getElementById('demo')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    const input = document.getElementById('hero-demo-input');
    if (input instanceof HTMLInputElement) {
      input.focus({ preventScroll: true });
    }
  };

  const handleRequestGuidedDemo = () => {
    const notes = heroPrompt.trim() ? `Mercancía de prueba: ${heroPrompt.trim()}` : undefined;
    window.dispatchEvent(
      new CustomEvent(SELECT_LEAD_INTENT_EVENT, { detail: { intent: 'demo', notes } }),
    );
  };

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    navigateTarget(heroPrompt.trim() || undefined);
  };

  const handlePrimaryCta = () => {
    if (isAuthenticated) {
      navigateTarget();
      return;
    }
    router.push(config.onboardingHref);
  };

  return (
    <div className="bg-surface-app border-b border-border-hairline">
      <section
        ref={heroStageRef}
        className="dark relative -mt-[74px] bg-surface-app text-ink-primary haforis-hero-light lg:h-[155vh] border-b border-border-hairline"
      >
        <div
          ref={heroStickyRef}
          className="group/hero lg:sticky lg:top-0 lg:h-screen overflow-hidden flex flex-col justify-center gap-6 lg:gap-8 pt-24 pb-8 sm:pt-28 sm:pb-10 min-h-[min(100svh,780px)]"
        >
          <HeroOrbitalParticles heroRef={heroStageRef} morphTargetRef={heroStickyRef} />

          <div
            style={{
              opacity: 'clamp(0, 1 - var(--hero-morph, 0) * 2.8, 1)',
              transform: 'translateY(calc(var(--hero-morph, 0) * -28px))',
            }}
            className="relative z-10 w-full max-w-4xl mx-auto px-4 text-center transition-opacity duration-200 group-data-[hero-hidden=true]/hero:pointer-events-none group-data-[hero-hidden=true]/hero:invisible"
          >
            <div className="space-y-4 tos-rise">
              <p className="text-xs sm:text-sm font-medium text-accent-ink">
                {config.normativeBadge}
              </p>
              <h1 className="haforis-hero-title text-ink-primary max-w-[18ch] mx-auto [text-wrap:balance]">
                {config.heroHeading}
              </h1>
              <p className="text-base sm:text-lg text-ink-secondary max-w-[50ch] mx-auto leading-relaxed">
                {config.heroSubtitle}
              </p>
            </div>
          </div>

          <div className="relative z-10 tos-rise tos-delay-1">
            <HeroQuickTryBar
              onSelectSample={handleSelectQuickSample}
              onFocusInput={handleFocusDemoInput}
            />
          </div>

          <div
            style={{
              opacity: 'clamp(0, 1 - var(--hero-morph, 0) * 2.8, 1)',
              transform: 'translateY(calc(var(--hero-morph, 0) * 20px))',
            }}
            className="relative z-10 w-full max-w-4xl mx-auto px-4 text-center transition-opacity duration-200 group-data-[hero-hidden=true]/hero:pointer-events-none group-data-[hero-hidden=true]/hero:invisible"
          >
            <div className="space-y-3 tos-rise tos-delay-2">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handlePrimaryCta}
                  className="haforis-btn-iri inline-flex items-center px-7 min-h-[46px] rounded-full text-sm font-semibold text-ink-on-accent cursor-pointer active:translate-y-px whitespace-nowrap"
                >
                  {isAuthenticated ? 'Ir al workspace' : 'Activar Piloto Operativo'}
                </button>

                <a
                  href="#contacto"
                  onClick={() => window.dispatchEvent(new CustomEvent(SELECT_LEAD_INTENT_EVENT, { detail: { intent: 'demo' } }))}
                  className="haforis-surface-lit haforis-card-interactive inline-flex items-center px-6 min-h-[46px] rounded-full border border-border-strong hover:bg-surface-hover text-sm font-semibold text-ink-primary whitespace-nowrap"
                >
                  Solicitar demo con tu factura
                </a>
              </div>

              <p className="text-xs text-ink-muted">
                Piloto Operativo $150 · 250 clasificaciones sin vencimiento, 100% acreditables al Plan Agencia
              </p>
            </div>
          </div>

          <div
            aria-live="polite"
            className="pointer-events-none absolute bottom-8 sm:bottom-12 left-1/2 -translate-x-1/2 z-10 transition-opacity duration-300 w-max max-w-[calc(100vw-32px)] opacity-0 group-data-[hero-chip=true]/hero:opacity-100"
          >
            <span className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-border-subtle bg-surface-panel/95 backdrop-blur-md px-4 py-1.5 text-xs sm:text-sm text-ink-secondary shadow-sm">
              <span>Bomba centrífuga sumergible 2 HP</span>
              <strong className="font-semibold text-accent-ink">RGI 1 y 6</strong>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-accent-brand shrink-0" aria-hidden="true" />
                Subpartida nacional en azul
              </span>
            </span>
          </div>
        </div>
      </section>

      <section
        id="demo"
        aria-labelledby="normative-scope-heading"
        className="relative z-10 pt-8 sm:pt-12 pb-[var(--section-gap-s)]"
      >
        <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-5 lg:px-8 space-y-10 tos-rise tos-delay-1">
          <LandingHeroPreview
            heroPrompt={heroPrompt}
            onChangePrompt={setHeroPrompt}
            onSubmitPrompt={handleHeroSubmit}
            onRequestGuidedDemo={handleRequestGuidedDemo}
            isAuthenticated={isAuthenticated}
            editionSlug={config.slug}
            showSampleChips={false}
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
              {config.slug === 've'
                ? 'Validado junto a clasificadores en La Guaira, Maiquetía y Puerto Cabello'
                : `Vigente · ${config.normativeBadge}`}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
