'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { HERO_SAMPLE_CASES } from '@/lib/funnel/hero-samples';

export const DEMO_PIPELINE_STAGES = [
  { label: 'Leyendo la descripción', progress: 0.25 },
  { label: 'Acotando partidas', progress: 0.55 },
  { label: 'Aplicando RGI 1–6', progress: 0.8 },
  { label: 'Verificado contra Arancel 2026', progress: 1 },
] as const;

export function useHeroDemoAutoplay(heroPrompt: string, onClearPrompt?: () => void) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [autoIndex, setAutoIndex] = useState(0);
  const [stageIndex, setStageIndex] = useState(DEMO_PIPELINE_STAGES.length - 1);
  const [isPaused, setIsPaused] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  const hasCustomPrompt = heroPrompt.trim().length > 0;
  const effectivePaused = isPaused || hasCustomPrompt;
  const isPlaying = !effectivePaused && !prefersReducedMotion && isVisible;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      setStageIndex(DEMO_PIPELINE_STAGES.length - 1);
      return;
    }

    setStageIndex(0);
    const t1 = window.setTimeout(() => setStageIndex(1), 450);
    const t2 = window.setTimeout(() => setStageIndex(2), 950);
    const t3 = window.setTimeout(() => setStageIndex(3), 1500);
    const tNext = window.setTimeout(() => {
      setAutoIndex((prev) => (prev + 1) % HERO_SAMPLE_CASES.length);
    }, 6200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tNext);
    };
  }, [autoIndex, isPlaying]);

  const currentStage =
    DEMO_PIPELINE_STAGES[stageIndex] ?? DEMO_PIPELINE_STAGES[DEMO_PIPELINE_STAGES.length - 1];

  const togglePause = () => {
    if (effectivePaused) {
      setIsPaused(false);
      if (hasCustomPrompt) {
        onClearPrompt?.();
      }
      return;
    }
    setIsPaused(true);
  };

  return {
    containerRef,
    autoIndex,
    currentStage,
    isCompleted: stageIndex === DEMO_PIPELINE_STAGES.length - 1,
    isPaused: effectivePaused,
    togglePause,
    pauseForInteraction: () => setIsPaused(true),
  };
}
