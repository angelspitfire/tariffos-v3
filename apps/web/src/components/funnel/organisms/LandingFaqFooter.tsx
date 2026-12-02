import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  GLOBAL_LANDING_CONFIG,
  type LandingEditionConfig,
} from '@/lib/funnel/country-landings';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';
import { BrandMark } from '../atoms/BrandMark';
import { CountryEditionSwitcher } from '../molecules/CountryEditionSwitcher';

export function LandingFaqFooter({
  config = GLOBAL_LANDING_CONFIG,
  showCountrySwitcher,
  beforeFooter,
}: {
  config?: LandingEditionConfig;
  showCountrySwitcher?: boolean;
  beforeFooter?: ReactNode;
}) {
  const faqItems = config.faqItems;
  const showSwitcher = showCountrySwitcher ?? isCountrySwitcherEnabled();

  return (
    <>
      <section id="faq" className="py-[var(--section-gap)] border-t border-border-hairline bg-surface-app">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="haforis-section-title text-ink-primary [text-wrap:balance] mx-auto">
              Todo lo que necesitas saber antes de activar
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 border-t border-border-hairline">
            {faqItems.map((item) => (
              <div key={item.q} className="py-6 border-b border-border-hairline space-y-2">
                <h3 className="text-lg font-semibold text-ink-primary leading-snug">
                  {item.q}
                </h3>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-[68ch]">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {beforeFooter}

      <footer className="border-t border-border-hairline bg-surface-app pt-14 pb-6 overflow-x-clip">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2.5">
              <div className="inline-flex flex-wrap items-center gap-3">
                <BrandMark showBadge badgeText={config.footerTag} size="md" />
              </div>
              <p className="text-sm text-ink-secondary">
                Inteligencia Arancelaria y Comercio Exterior
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={config.onboardingHref}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-full px-5 border border-border-strong bg-surface-panel hover:bg-surface-hover text-ink-primary text-sm font-normal whitespace-nowrap transition-colors"
              >
                <span>Activar Piloto Operativo</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center min-h-[44px] rounded-full px-4 text-ink-secondary hover:text-ink-primary text-sm font-normal transition-colors whitespace-nowrap"
              >
                Ya tengo cuenta
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-border-hairline text-sm text-ink-secondary">
            <div className="flex flex-wrap items-center gap-5">
              <a href="#demo" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Demo
              </a>
              <a href="#capacidades" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Capacidades
              </a>
              <a href="#como-funciona" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Flujo
              </a>
              <a href="#planes" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Planes
              </a>
              <a href="#contacto" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Contacto
              </a>
              <Link href="/privacidad" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Privacidad y Seguridad
              </Link>
              <Link href="/activate-plan" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Activar plan
              </Link>
              <span className="text-ink-muted">© 2026 Haforis</span>
            </div>
            {showSwitcher ? <CountryEditionSwitcher activeSlug={config.slug} /> : null}
          </div>

          <div
            aria-hidden="true"
            translate="no"
            className="haforis-display haforis-wordmark-emboss pt-6 text-center text-[clamp(4.2rem,17.5vw,14.5rem)] leading-[0.86] tracking-[-0.045em] select-none overflow-hidden"
          >
            Haforis
          </div>
        </div>
      </footer>
    </>
  );
}
