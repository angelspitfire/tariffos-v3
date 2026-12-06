'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useHasActiveSession } from '@/lib/funnel/use-funnel-storage';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';
import {
  getSystemPrefersDark,
  readStoredThemePreference,
  resolveThemeIsDark,
  writeStoredThemePreference,
} from '@/lib/theme-storage';
import { BrandMark } from '../atoms/BrandMark';
import { CountryEditionSwitcher } from '../molecules/CountryEditionSwitcher';
import { LandingSectionNav } from '../molecules/LandingSectionNav';
import { PublicMobileMenu } from '../molecules/PublicMobileMenu';

export interface PublicMarketingShellProps {
  children: ReactNode;
  hideFooter?: boolean;
  activeEditionSlug?: 'global' | 've';
  showCountrySwitcher?: boolean;
  sectionBasePath?: string;
}

export function PublicMarketingShell({
  children,
  hideFooter = false,
  activeEditionSlug = 'global',
  showCountrySwitcher,
  sectionBasePath = '',
}: PublicMarketingShellProps) {
  const showSwitcher = showCountrySwitcher ?? isCountrySwitcherEnabled();
  const [isDark, setIsDark] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const hasSession = useHasActiveSession();

  useEffect(() => {
    const stored = readStoredThemePreference();
    const initialDark = stored
      ? resolveThemeIsDark(stored, getSystemPrefersDark())
      : document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', initialDark);
    setIsDark(initialDark);
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !root.classList.contains('dark');
    root.classList.toggle('dark', nextDark);
    writeStoredThemePreference(nextDark ? 'dark' : 'light');
    setIsDark(nextDark);
  };

  return (
    <div className="haforis-landing min-h-screen bg-surface-app text-ink-primary flex flex-col">
      <div className="sticky top-0 z-[300] pt-3.5 px-3 sm:px-5 pointer-events-none">
        <div
          aria-hidden="true"
          data-header-scroll-fade="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-surface-app via-surface-app/85 to-transparent transition-opacity duration-200 ${
            isScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <header
          className={`relative pointer-events-auto mx-auto w-full max-w-[1140px] rounded-full border transition-colors duration-200 pl-3 pr-1.5 sm:pl-4 sm:pr-2 py-1.5 min-h-[58px] flex items-center justify-between gap-2 sm:gap-3 ${
            isScrolled
              ? 'bg-surface-panel/90 backdrop-blur-md border-border-subtle shadow-[0_12px_32px_-18px_oklch(20%_0.05_264/0.35)]'
              : 'bg-surface-panel/80 backdrop-blur-md border-border-hairline shadow-[0_10px_28px_-18px_oklch(20%_0.05_264/0.25)]'
          }`}
        >
          <BrandMark
            showBadge={false}
            badgeText={activeEditionSlug === 've' ? 'RGI 1 a 6, VE' : 'RGI 1 a 6'}
          />

          <LandingSectionNav basePath={sectionBasePath} />

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <Link
              href="/scanner"
              className="hidden xl:inline-flex px-3 py-2 rounded-full text-sm font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors whitespace-nowrap"
            >
              Escáner
            </Link>
            {showSwitcher ? (
              <div className="hidden md:block">
                <CountryEditionSwitcher activeSlug={activeEditionSlug} compact />
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="w-9 h-9 sm:w-11 sm:h-11 inline-flex items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            {hasSession ? (
              <Link
                href="/app"
                prefetch={false}
                className="px-4 min-h-[44px] inline-flex items-center gap-1.5 rounded-full text-sm font-medium border border-border-strong bg-surface-panel hover:bg-surface-hover text-ink-primary transition-colors whitespace-nowrap"
              >
                <span>Ir al workspace</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  aria-label="Iniciar sesión"
                  className="inline-flex px-2.5 sm:px-3 min-h-[44px] items-center rounded-full text-xs sm:text-sm font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap"
                >
                  Iniciar sesión
                </Link>
                <Link
                  href={
                    activeEditionSlug === 've'
                      ? '/onboarding?plan=pilot&cycle=monthly&country=VE'
                      : '/onboarding?plan=pilot&cycle=monthly'
                  }
                  className="px-3 sm:px-4 min-h-[44px] inline-flex items-center rounded-full text-xs sm:text-sm font-semibold bg-accent-brand hover:bg-accent-brand-hover text-ink-on-accent transition-colors whitespace-nowrap"
                >
                  Activar Piloto
                </Link>
              </>
            )}
            <PublicMobileMenu
              basePath={sectionBasePath}
              showCountrySwitcher={showSwitcher}
              activeEditionSlug={activeEditionSlug}
            />
          </div>
        </header>
      </div>

      <main id="workspace-main" className="flex-1 -mt-[72px] pt-[72px]">
        {children}
      </main>

      {!hideFooter ? (
        <footer className="border-t border-border-subtle bg-surface-panel py-8">
          <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 flex flex-wrap items-center justify-between gap-4 text-sm text-ink-muted">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink-primary">Haforis</span>
              <span>Inteligencia Arancelaria y Comercio Exterior</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/privacidad" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Privacidad y Seguridad
              </Link>
              <Link href="/activate-plan" className="hover:text-ink-primary transition-colors whitespace-nowrap">
                Activar plan
              </Link>
              <span>© 2026 Haforis</span>
            </div>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
