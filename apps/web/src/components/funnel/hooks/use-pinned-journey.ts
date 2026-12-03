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

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function usePinnedJourney() {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [spineProgress, setSpineProgress] = useState(0.25);
  const [digitProgress, setDigitProgress] = useState(1);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    setIsDesktop(desktopQuery.matches);
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
    };
    desktopQuery.addEventListener('change', handleMediaChange);
    return () => {
      desktopQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

  useEffect(() => {
    if (!isDesktop || prefersReducedMotion || typeof window === 'undefined') return;

    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = el.offsetHeight - window.innerHeight;
      if (span <= 0) return;

      const p = clamp01(-rect.top / span);
      const nextStep = Math.min(JOURNEY_STEPS.length - 1, Math.floor(p * JOURNEY_STEPS.length));
      setActiveStep(nextStep);
      setSpineProgress(clamp01(p * 1.08));
      setDigitProgress(nextStep > 2 ? 1 : nextStep === 2 ? clamp01(p * 4 - 2) : 0);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [isDesktop, prefersReducedMotion]);

  const selectStep = (index: number) => {
    setActiveStep(index);
    setSpineProgress((index + 1) / JOURNEY_STEPS.length);
    setDigitProgress(index >= 2 ? 1 : 0);
  };

  return {
    containerRef,
    activeStep,
    spineProgress,
    digitProgress,
    selectStep,
  };
}
