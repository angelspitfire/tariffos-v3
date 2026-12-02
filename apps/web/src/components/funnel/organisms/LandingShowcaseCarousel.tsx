'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SHOWCASE_CARDS } from '@/lib/funnel/showcase-data';

export function LandingShowcaseCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeCard = SHOWCASE_CARDS[activeIndex] ?? SHOWCASE_CARDS[0];
  const ActiveIcon = activeCard.icon;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? SHOWCASE_CARDS.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % SHOWCASE_CARDS.length);
  };

  return (
    <section id="capacidades" className="py-[var(--section-gap)] bg-surface-app">
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <h2 className="haforis-section-title text-ink-primary [text-wrap:balance] mx-auto">
            Más rigor técnico que cualquier clasificador genérico
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            Cada etapa deja rastro documental para defender tu criterio ante fiscalizaciones y acelerar los despachos de tu equipo.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start border-t border-border-subtle pt-8">
          <div className="lg:col-span-5 space-y-5 min-w-0">
            <div
              role="tablist"
              aria-label="Indicadores de módulo"
              className="divide-y divide-border-hairline border-b border-border-hairline"
            >
              {SHOWCASE_CARDS.map((card, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={card.id}
                    type="button"
                    role="tab"
                    id={`showcase-tab-${card.id}`}
                    aria-controls="showcase-detail-panel"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={card.title}
                    aria-selected={isSelected}
                    className={`w-full min-h-[54px] py-3.5 pl-4 pr-3 flex items-center justify-between gap-4 text-left border-l-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-l-accent-brand bg-surface-panel text-ink-primary'
                        : 'border-l-transparent text-ink-secondary hover:text-ink-primary hover:bg-surface-panel'
                    }`}
                  >
                    <span className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          isSelected ? 'font-semibold text-accent-ink' : 'text-ink-muted'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`text-sm sm:text-base leading-snug ${
                          isSelected ? 'font-semibold' : 'font-normal'
                        }`}
                      >
                        {card.title}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                        isSelected ? 'bg-accent-brand' : 'bg-border-strong'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Módulo anterior"
                className="w-11 h-11 rounded-full inline-flex items-center justify-center bg-surface-panel border border-border-subtle text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Siguiente módulo"
                className="w-11 h-11 rounded-full inline-flex items-center justify-center bg-surface-panel border border-border-subtle text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="pl-2 font-mono text-xs tabular-nums text-ink-muted">
                {String(activeIndex + 1).padStart(2, '0')} / {String(SHOWCASE_CARDS.length).padStart(2, '0')}
              </span>
            </div>
          </div>

          <div
            id="showcase-detail-panel"
            role="tabpanel"
            aria-labelledby={`showcase-tab-${activeCard.id}`}
            className="lg:col-span-7 haforis-surface-lit rounded-lg border border-border-subtle border-t-2 border-t-accent-brand p-6 sm:p-10 space-y-8 min-w-0"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="inline-flex items-center gap-2.5 text-sm font-medium text-accent-ink">
                  <ActiveIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{activeCard.metricLabel}</span>
                </div>
                <svg className="w-8 h-8 -rotate-90 shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                  <circle cx="16" cy="16" r="12" className="stroke-border-subtle" strokeWidth="3" />
                  <circle
                    cx="16"
                    cy="16"
                    r="12"
                    className="stroke-accent-brand"
                    strokeWidth="3"
                    strokeDasharray="75.4"
                    strokeDashoffset={Math.round(75.4 * (1 - (activeIndex + 2) / 8))}
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <h3 className="haforis-display text-[clamp(2rem,3vw+0.5rem,3rem)] text-ink-primary tabular-nums">
                {activeCard.metricValue}
              </h3>

              <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-[54ch]">
                {activeCard.description}
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-border-hairline">
              <div className="space-y-1">
                <dt className="text-xs text-ink-muted">Alcance operativo</dt>
                <dd className="text-sm font-medium text-ink-primary">
                  {activeCard.metricDelta}
                </dd>
              </div>
              <div className="space-y-2">
                <dt className="text-xs text-ink-muted">Normativa y formatos</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {activeCard.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full text-xs bg-surface-muted border border-border-hairline text-ink-secondary"
                    >
                      {tag}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
