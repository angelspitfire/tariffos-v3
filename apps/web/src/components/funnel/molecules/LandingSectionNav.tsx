'use client';

import { m, useReducedMotion } from 'framer-motion';
import { LANDING_NAV_ITEMS } from '@/lib/funnel/landing-nav-items';
import { useActiveSection } from '../hooks/use-active-section';

const SECTION_IDS = LANDING_NAV_ITEMS.map((item) => item.id);

export interface LandingSectionNavProps {
  basePath?: string;
}

export function LandingSectionNav({ basePath = '' }: LandingSectionNavProps) {
  const { activeId, navigateToSection } = useActiveSection(basePath ? [] : SECTION_IDS);
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav
      aria-label="Navegación principal"
      className="hidden lg:flex items-center gap-1.5 text-sm text-ink-secondary"
    >
      {LANDING_NAV_ITEMS.map((item) => {
        const isActive = !basePath && activeId === item.id;
        return (
          <a
            key={item.id}
            href={`${basePath}#${item.id}`}
            aria-current={isActive ? 'location' : undefined}
            onClick={basePath ? undefined : (e) => navigateToSection(item.id, e)}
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
