'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useHasMockSession } from '@/lib/funnel/use-funnel-storage';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';
import { BrandMark } from '../atoms/BrandMark';
import { CountryEditionSwitcher } from '../molecules/CountryEditionSwitcher';

export interface PublicMarketingShellProps {
  children: ReactNode;
  hideFooter?: boolean;
  activeEditionSlug?: 'global' | 've';
  showCountrySwitcher?: boolean;
}

export function PublicMarketingShell({
  children,
  hideFooter = false,
  activeEditionSlug = 'global',
  showCountrySwitcher,
}: PublicMarketingShellProps) {
  const showSwitcher = showCountrySwitcher ?? isCountrySwitcherEnabled();
  const [isDark, setIsDark] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const hasSession = useHasMockSession();

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !root.classList.contains('dark');
    root.classList.toggle('dark', nextDark);
    setIsDark(nextDark);
  };

  return (
    <div className="haforis-landing min-h-screen bg-surface-app text-ink-primary flex flex-col">
      <header
        className={`sticky top-0 z-[300] border-b transition-colors duration-200 ${
          isScrolled
            ? 'bg-surface-panel/92 backdrop-blur-md border-border-subtle'
            : 'bg-surface-app/88 backdrop-blur-sm border-border-hairline'
        }`}
      >
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 min-h-[64px] flex items-center justify-between gap-4">
          <BrandMark
            showBadge={false}
            badgeText={activeEditionSlug === 've' ? 'RGI 1 a 6, VE' : 'RGI 1 a 6'}
          />

          <nav
            aria-label="Navegación principal"
            className="hidden lg:flex items-center gap-7 text-sm text-ink-secondary"
          >
            <a href="#demo" className="hover:text-ink-primary transition-colors whitespace-nowrap py-2">
              Demo en vivo
            </a>
            <a href="#capacidades" className="hover:text-ink-primary transition-colors whitespace-nowrap py-2">
              Capacidades
            </a>
            <a href="#como-funciona" className="hover:text-ink-primary transition-colors whitespace-nowrap py-2">
              Cómo funciona
            </a>
            <a href="#planes" className="hover:text-ink-primary transition-colors whitespace-nowrap py-2">
              Planes
            </a>
            <a href="#faq" className="hover:text-ink-primary transition-colors whitespace-nowrap py-2">
              Preguntas
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {showSwitcher ? (
              <div className="hidden md:block">
                <CountryEditionSwitcher activeSlug={activeEditionSlug} compact />
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="w-11 h-11 inline-flex items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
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
                  className="px-3 min-h-[44px] inline-flex items-center rounded-full text-sm font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary transition-colors whitespace-nowrap"
                >
                  <span aria-hidden="true" className="sm:hidden">Entrar</span>
                  <span className="hidden sm:inline">Iniciar sesión</span>
                </Link>
                <Link
                  href={
                    activeEditionSlug === 've'
                      ? '/onboarding?plan=pilot&cycle=monthly&country=VE'
                      : '/onboarding?plan=pilot&cycle=monthly'
                  }
                  className="px-4 min-h-[44px] inline-flex items-center rounded-full text-sm font-semibold bg-accent-brand hover:bg-accent-brand-hover text-ink-on-accent transition-colors whitespace-nowrap"
                >
                  Activar Piloto
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="workspace-main" className="flex-1">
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
