import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  GLOBAL_LANDING_CONFIG,
  type LandingEditionConfig,
} from '@/lib/funnel/country-landings';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';
import { BrandMark } from '../atoms/BrandMark';
import { SectionReveal } from '../atoms/SectionReveal';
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
      <SectionReveal variant="glide">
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
      </SectionReveal>

      {beforeFooter}

      <footer className="relative overflow-hidden border-t border-border-hairline bg-surface-app haforis-footer-horizon pt-14 pb-12">
        <div className="relative z-10 w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-12">
          <div className="haforis-navy-lit rounded-[28px] px-6 py-10 sm:px-10 sm:py-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 text-ink-on-inverted">
            <div className="space-y-2.5 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-4xl font-medium tracking-[-0.025em] leading-[1.1] text-ink-on-inverted [text-wrap:balance]">
                Blindaje normativo y precisión arancelaria en cada operación.
              </h2>
              <p className="text-sm sm:text-base text-[var(--ink-navy-muted)] leading-relaxed">
                Activa tu Piloto Operativo de $150 en menos de 24 horas hábiles o ingresa directamente a tu estación de trabajo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={config.onboardingHref}
                className="haforis-btn-iri inline-flex items-center gap-2 min-h-[48px] rounded-full px-6 text-ink-on-accent text-sm font-semibold whitespace-nowrap"
              >
                <span>Activar Piloto Operativo</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center min-h-[48px] rounded-full px-5 border border-[var(--border-navy)] text-ink-on-inverted hover:bg-white/10 text-sm font-medium transition-colors whitespace-nowrap"
              >
                Ya tengo cuenta
              </Link>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="flex items-center gap-[0.14em] font-display text-[clamp(2.75rem,8.2vw,6.75rem)] font-semibold tracking-[-0.05em] leading-[0.92] text-ink-primary pt-2 select-none"
          >
            <svg
              data-footer-seal="true"
              className="w-[0.78em] h-[0.78em] shrink-0"
              viewBox="0 0 48 48"
              fill="none"
            >
              <circle
                cx="24"
                cy="24"
                r="17"
                stroke="currentColor"
                strokeWidth="5"
                strokeDasharray="86 21"
                strokeLinecap="round"
                transform="rotate(-30 24 24)"
              />
              <path
                d="M16 25l6 6 11-13"
                stroke="var(--accent-brand)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span translate="no">
              haforis<span className="text-accent-brand">.</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pt-2">
            <div className="md:col-span-6 space-y-2.5">
              <div className="inline-flex flex-wrap items-center gap-3">
                <BrandMark showBadge badgeText={config.footerTag} size="md" />
              </div>
              <p className="text-sm text-ink-secondary max-w-sm leading-relaxed">
                Inteligencia normativa para el comercio exterior. Clasificación arancelaria auditable con sustento RGI 1 a 6.
              </p>
            </div>

            <div className="md:col-span-3 space-y-3 text-sm">
              <div className="font-medium text-ink-primary">Producto</div>
              <div className="flex flex-col gap-2 text-ink-secondary">
                <a href="#demo" className="hover:text-ink-primary transition-colors w-fit">
                  Demo
                </a>
                <a href="#capacidades" className="hover:text-ink-primary transition-colors w-fit">
                  Capacidades
                </a>
                <a href="#como-funciona" className="hover:text-ink-primary transition-colors w-fit">
                  Flujo
                </a>
                <a href="#planes" className="hover:text-ink-primary transition-colors w-fit">
                  Planes
                </a>
                <a href="#faq" className="hover:text-ink-primary transition-colors w-fit">
                  Preguntas
                </a>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3 text-sm">
              <div className="font-medium text-ink-primary">Soporte y legal</div>
              <div className="flex flex-col gap-2 text-ink-secondary">
                <a href="#contacto" className="hover:text-ink-primary transition-colors w-fit">
                  Contacto
                </a>
                <Link href="/activate-plan" className="hover:text-ink-primary transition-colors w-fit">
                  Activar plan
                </Link>
                <Link href="/privacidad" className="hover:text-ink-primary transition-colors w-fit">
                  Privacidad y Seguridad
                </Link>
                <a href="mailto:soporte@tariffos.app" className="hover:text-ink-primary transition-colors w-fit">
                  soporte@tariffos.app
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-border-hairline text-xs text-ink-muted">
            <span>
              © 2026 Haforis (antes TariffOS) · Inteligencia Arancelaria y Comercio Exterior · Operado en tariffos.app
            </span>
            {showSwitcher ? <CountryEditionSwitcher activeSlug={config.slug} /> : null}
          </div>
        </div>
      </footer>
    </>
  );
}
