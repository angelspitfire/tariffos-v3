'use client';

import { m, useReducedMotion } from 'framer-motion';
import { useActiveSection } from '../hooks/use-active-section';

const LANDING_NAV_ITEMS = [
  { id: 'demo', label: 'Demo en vivo' },
  { id: 'capacidades', label: 'Capacidades' },
  { id: 'como-funciona', label: 'Cómo funciona' },
  { id: 'planes', label: 'Planes' },
  { id: 'faq', label: 'Preguntas' },
] as const;

const SECTION_IDS = LANDING_NAV_ITEMS.map((item) => item.id);

export function LandingSectionNav() {
  const { activeId, navigateToSection } = useActiveSection(SECTION_IDS);
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Navegación principal"
      className="hidden lg:flex items-center gap-1.5 text-sm text-ink-secondary"
    >
      {LANDING_NAV_ITEMS.map((item) => {
        const isActive = activeId === item.id;
        return (
          <a
            key={item.id}
            href={`#${item.id}`}
            aria-current={isActive ? 'location' : undefined}
            onClick={(e) => navigateToSection(item.id, e)}
            className={`relative px-3.5 py-2 rounded-full whitespace-nowrap transition-colors ${
              isActive
                ? 'text-ink-primary font-medium'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {isActive ? (
              prefersReducedMotion ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-accent-soft border border-accent-border/70 -z-10"
                />
              ) : (
                <m.span
                  layoutId="haforis-nav-active-pill"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-accent-soft border border-accent-border/70 -z-10"
                />
              )
            ) : null}
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}
