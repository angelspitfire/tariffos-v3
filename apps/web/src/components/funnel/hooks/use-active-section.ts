'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useReducedMotion } from 'framer-motion';

const PULSE_DURATION_MS = 950;

export function useActiveSection(sectionIds: readonly string[]) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            ratios.set(entry.target.id, entry.intersectionRatio);
          } else {
            ratios.delete(entry.target.id);
          }
        }

        let bestId: string | null = null;
        let bestRatio = -1;
        for (const [id, ratio] of ratios) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }

        if (bestId) {
          setActiveId(bestId);
        }
      },
      {
        rootMargin: '-22% 0px -56% 0px',
        threshold: [0.05, 0.25, 0.5],
      },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sectionIds]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  const navigateToSection = useCallback(
    (sectionId: string, event?: MouseEvent<HTMLAnchorElement>) => {
      if (
        event &&
        (event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey)
      ) {
        return;
      }

      const target = document.getElementById(sectionId);
      if (!target) return;

      event?.preventDefault();
      setActiveId(sectionId);

      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });

      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });

      if (typeof window !== 'undefined' && window.history?.pushState) {
        window.history.pushState(null, '', `#${sectionId}`);
      }

      if (!prefersReducedMotion) {
        target.removeAttribute('data-anchor-pulse');
        void target.offsetWidth;
        target.setAttribute('data-anchor-pulse', 'true');
        if (pulseTimerRef.current !== null) {
          window.clearTimeout(pulseTimerRef.current);
        }
        pulseTimerRef.current = window.setTimeout(() => {
          target.removeAttribute('data-anchor-pulse');
        }, PULSE_DURATION_MS);
      }
    },
    [prefersReducedMotion],
  );

  return { activeId, navigateToSection };
}
