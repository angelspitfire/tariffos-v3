'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Menu, ScanSearch, X } from 'lucide-react';
import { LANDING_NAV_ITEMS } from '@/lib/funnel/landing-nav-items';
import { CountryEditionSwitcher } from './CountryEditionSwitcher';

export interface PublicMobileMenuProps {
  basePath?: string;
  showCountrySwitcher?: boolean;
  activeEditionSlug: 'global' | 've';
}

export function PublicMobileMenu({
  basePath = '',
  showCountrySwitcher = false,
  activeEditionSlug,
}: PublicMobileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="lg:hidden">
      <button
        ref={toggleBtnRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
        aria-expanded={isOpen}
        aria-controls="public-mobile-nav-drawer"
        className="w-9 h-9 inline-flex items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
      >
        {isOpen ? <X className="w-4 h-4" aria-hidden="true" /> : <Menu className="w-4 h-4" aria-hidden="true" />}
      </button>

      {isOpen ? (
        <nav
          id="public-mobile-nav-drawer"
          aria-label="Menú de navegación móvil"
          className="absolute inset-x-3 top-full mt-2 rounded-2xl border border-border-subtle bg-surface-panel/95 backdrop-blur-md p-3 shadow-lg space-y-1.5 z-[310]"
        >
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`${basePath}#${item.id}`}
              onClick={() => setIsOpen(false)}
              className="flex items-center px-3 py-2.5 rounded-xl text-sm font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors"
            >
              {item.label}
            </a>
          ))}

          <Link
            href="/scanner"
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-accent-ink hover:bg-accent-soft/60 transition-colors"
          >
            <ScanSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Escáner gratis</span>
          </Link>

          {showCountrySwitcher ? (
            <div className="pt-2 border-t border-border-hairline flex items-center justify-between px-2">
              <span className="text-xs text-ink-muted">Edición normativa</span>
              <CountryEditionSwitcher activeSlug={activeEditionSlug} compact />
            </div>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
