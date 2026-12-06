'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export const JOURNEY_STEPS = [
  {
    id: 'ingesta',
    title: 'Lee la factura',
    detail: 'Extrae material, función y uso de cada línea',
  },
  {
    id: 'candidatas',
    title: 'Acota las partidas',
    detail: 'Compara candidatas con las notas de Sección y Capítulo',
  },
  {
    id: 'digitos',
    title: 'Verifica los 10 dígitos',
    detail: 'Contrasta dígito a dígito con el Arancel vigente',
  },
  {
    id: 'dictamen',
    title: 'Prepara el dictamen',
    detail: 'Tributos, régimen legal y huella SHA-256 del documento',
  },
] as const;

export interface PinnedJourneySnapshot {
  activeStep: number;
  spineProgress: number;
  digitProgress: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function computePinnedJourneyState(rawProgress: number): PinnedJourneySnapshot {
  const p = clamp01(rawProgress);
  const activeStep = Math.min(JOURNEY_STEPS.length - 1, Math.floor(p * JOURNEY_STEPS.length));
  const spineProgress = clamp01(p * 1.08);
  const digitProgress = activeStep > 2 ? 1 : activeStep === 2 ? clamp01(p * 4 - 2) : 0;
  return { activeStep, spineProgress, digitProgress };
}

export function resolveStepSelectionState(index: number): PinnedJourneySnapshot {
  const safeIndex = Math.min(JOURNEY_STEPS.length - 1, Math.max(0, index));
  return {
    activeStep: safeIndex,
    spineProgress: (safeIndex + 1) / JOURNEY_STEPS.length,
    digitProgress: safeIndex >= 2 ? 1 : 0,
  };
}

export function usePinnedJourney() {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const [snapshot, setSnapshot] = useState<PinnedJourneySnapshot>({
    activeStep: 0,
    spineProgress: 0.25,
    digitProgress: 1,
  });
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(desktopQuery.matches);
    const handleMediaChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    desktopQuery.addEventListener('change', handleMediaChange);
    return () => desktopQuery.removeEventListener('change', handleMediaChange);
  }, []);

  useEffect(() => {
    if (!isDesktop || prefersReducedMotion || typeof window === 'undefined') return;

    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = el.offsetHeight - window.innerHeight;
      if (span <= 0) return;
      setSnapshot(computePinnedJourneyState(-rect.top / span));
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isDesktop, prefersReducedMotion]);

  const selectStep = (index: number) => {
    const next = resolveStepSelectionState(index);
    setSnapshot(next);
    if (isDesktop && !prefersReducedMotion && typeof window !== 'undefined' && containerRef.current) {
      const el = containerRef.current;
      const rectTop = el.getBoundingClientRect().top + window.scrollY;
      const span = el.offsetHeight - window.innerHeight;
      if (span > 0) {
        const targetProgress = Math.min(1, (next.activeStep + 0.35) / JOURNEY_STEPS.length);
        window.scrollTo({
          top: Math.max(0, Math.round(rectTop + span * targetProgress)),
          behavior: 'smooth',
        });
      }
    }
  };

  return {
    containerRef,
    activeStep: snapshot.activeStep,
    spineProgress: snapshot.spineProgress,
    digitProgress: snapshot.digitProgress,
    selectStep,
  };
}
