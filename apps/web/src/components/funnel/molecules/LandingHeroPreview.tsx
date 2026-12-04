'use client';

import type { FormEvent } from 'react';
import { Scale, Search, Sparkles } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { LupiMascot } from '@/components/workspace/atoms/LupiMascot';
import { HERO_SAMPLE_CASES, matchHeroSampleCase } from '@/lib/funnel/hero-samples';
import { DemoStatusRing } from '../atoms/DemoStatusRing';
import { FunnelBadge } from '../atoms/FunnelBadge';
import { FunnelButton } from '../atoms/FunnelButton';
import { HeroSpotlightFrame } from '../atoms/HeroSpotlightFrame';
import { NcmDigitTicker } from '../atoms/NcmDigitTicker';
import { useHeroDemoAutoplay } from '../hooks/use-hero-demo-autoplay';
import { HeroPreviewAuditColumn } from './HeroPreviewAuditColumn';

export interface LandingHeroPreviewProps {
  heroPrompt: string;
  onChangePrompt: (value: string) => void;
  onSubmitPrompt: (e: FormEvent) => void;
  onRequestGuidedDemo?: () => void;
  isAuthenticated?: boolean;
  editionSlug?: 'global' | 've';
  showSampleChips?: boolean;
}

export function LandingHeroPreview({
  heroPrompt,
  onChangePrompt,
  onSubmitPrompt,
  onRequestGuidedDemo,
  isAuthenticated = false,
  editionSlug = 'global',
  showSampleChips = true,
}: LandingHeroPreviewProps) {
  const prefersReducedMotion = useReducedMotion();
  const autoplay = useHeroDemoAutoplay(heroPrompt, () => onChangePrompt(''));
  const { sample: activeCase, isCustomQuery } = matchHeroSampleCase(heroPrompt, autoplay.autoIndex);

  return (
    <HeroSpotlightFrame className="haforis-surface-lit tos-comet-border rounded-[24px] border border-border-strong/70 ring-1 ring-accent-border/35">
      <div ref={autoplay.containerRef} data-slot="hero" data-kind="product" className="p-5 sm:p-7 space-y-5">
      <div className="space-y-3">
        <form onSubmit={onSubmitPrompt} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 flex items-center gap-3 px-4 min-h-[48px] rounded-full border border-border-subtle bg-surface-input focus-within:outline-2 focus-within:outline-accent-brand focus-within:outline-offset-[-2px] min-w-0">
            <Search className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
            <input
              id="hero-demo-input"
              type="text"
              name="mercancia"
              autoComplete="off"
              value={heroPrompt}
              onChange={(e) => {
                autoplay.pauseForInteraction();
                onChangePrompt(e.target.value);
              }}
              placeholder="Describe una mercancía…"
              aria-label="Describe una mercancía para probar Haforis"
              className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-subtle focus:outline-none min-w-0"
            />
          </div>
          <FunnelButton
            type="submit"
            variant="primary"
            size="lg"
            className="shrink-0 min-h-[48px] rounded-full px-6 whitespace-nowrap"
          >
            {isAuthenticated ? 'Clasificar en workspace' : 'Activar Piloto'}
          </FunnelButton>
        </form>

        <div className={`flex flex-wrap items-center gap-2 ${showSampleChips ? 'justify-between' : 'justify-end'}`}>
          {showSampleChips ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-muted mr-1">Prueba con:</span>
              {HERO_SAMPLE_CASES.map((sample) => {
                const isSelected = activeCase.key === sample.key;
                return (
                  <button
                    key={sample.key}
                    type="button"
                    onClick={() => {
                      autoplay.pauseForInteraction();
                      onChangePrompt(sample.prompt);
                    }}
                    className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-surface-inverted text-ink-on-inverted'
                        : 'bg-surface-muted text-ink-secondary hover:text-ink-primary hover:bg-surface-hover'
                    }`}
                  >
                    {sample.shortLabel}
                  </button>
                );
              })}
            </div>
          ) : null}
          {!isAuthenticated ? (
            <a
              href="#contacto"
              onClick={onRequestGuidedDemo}
              className="text-xs font-medium text-accent-ink hover:underline underline-offset-4 whitespace-nowrap"
            >
              Solicitar demo guiada con esta mercancía
            </a>
          ) : null}
        </div>
        {isCustomQuery ? (
          <p className="text-xs text-ink-muted px-1">
            Vista previa de ejemplo — pulsa{' '}
            <strong className="font-semibold text-ink-primary">
              {isAuthenticated ? 'Clasificar en workspace' : 'Activar Piloto'}
            </strong>{' '}
            para clasificar tu mercancía con el motor RGI.
          </p>
        ) : null}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={activeCase.key}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 pt-4 border-t border-border-hairline divide-y lg:divide-y-0 lg:divide-x divide-border-hairline"
        >
          <div className="lg:col-span-7 pb-5 lg:pb-0 lg:pr-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 font-mono text-xs text-ink-muted">
                  <span className="font-semibold text-ink-primary">{activeCase.expediente}</span>
                  <span aria-hidden="true">/</span>
                  <span>{activeCase.jurisdiction}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DemoStatusRing
                    label={autoplay.currentStage.label}
                    progress={autoplay.currentStage.progress}
                    isCompleted={autoplay.isCompleted}
                    isPaused={autoplay.isPaused}
                    onTogglePause={autoplay.togglePause}
                  />
                  <FunnelBadge variant="success">Confianza {activeCase.confidence}%</FunnelBadge>
                </div>
              </div>

              <p className="text-sm text-ink-secondary leading-relaxed">
                {activeCase.merchandise}
              </p>

              <div className="pt-2 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-accent-ink">
                  <LupiMascot state="idle" size="sm" />
                  <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Propuesta técnica determinada · Sustento RGI verificado</span>
                </div>
                <NcmDigitTicker
                  code={activeCase.hsCode}
                  className="font-mono text-3xl sm:text-5xl font-medium tracking-tight text-ink-primary tabular-nums break-words"
                />
                <p className="text-sm text-ink-secondary">{activeCase.hsDescription}</p>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-surface-muted border border-border-subtle text-ink-primary">
                    UF: {activeCase.unitOfMeasure}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-surface-muted border border-border-subtle text-ink-primary">
                    Condición: {activeCase.conditionLabel}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-accent-soft border border-accent-border text-accent-ink font-semibold">
                    {activeCase.legalRegime}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-hairline">
              <div className="flex flex-wrap gap-1.5">
                {activeCase.badges.map((b, idx) => (
                  <FunnelBadge key={b} variant={idx < 2 ? 'accent' : 'neutral'}>
                    {b}
                  </FunnelBadge>
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-accent-ink">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {activeCase.latency}
              </span>
            </div>
          </div>

          <HeroPreviewAuditColumn
            activeCase={activeCase}
            prefersReducedMotion={prefersReducedMotion}
            editionSlug={editionSlug}
          />
        </m.div>
      </AnimatePresence>
      </div>
    </HeroSpotlightFrame>
  );
}
