'use client';

import { JOURNEY_STEPS, usePinnedJourney } from '../hooks/use-pinned-journey';
import { JourneyVisualStages } from '../molecules/JourneyVisualStages';

export function LandingPinnedJourney() {
  const { containerRef, activeStep, spineProgress, digitProgress, selectStep } = usePinnedJourney();

  return (
    <section
      ref={containerRef}
      id="como-funciona"
      aria-labelledby="journey-heading"
      className="py-8 lg:py-0 px-3 sm:px-5 lg:h-[280vh] bg-surface-app"
    >
      <div className="lg:sticky lg:top-4 lg:h-[calc(100vh-32px)] max-w-[1640px] mx-auto">
        <div className="haforis-navy-lit h-full rounded-[28px] lg:rounded-[32px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 text-ink-on-inverted">
          <div className="lg:col-span-5 p-6 sm:p-10 lg:p-12 flex flex-col justify-center gap-8">
            <div className="space-y-3">
              <h2
                id="journey-heading"
                className="font-display text-2xl sm:text-4xl font-medium tracking-[-0.025em] leading-[1.08] text-ink-on-inverted [text-wrap:balance]"
              >
                De la factura al dictamen firmado
              </h2>
              <p className="text-sm sm:text-base text-[var(--ink-navy-muted)] max-w-[40ch] leading-relaxed">
                Cuatro pasos, cada uno con su fundamento escrito. Desliza o selecciona un paso para recorrerlo.
              </p>
            </div>

            <ol className="relative space-y-5">
              <span
                aria-hidden="true"
                className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-[var(--border-navy)]"
              />
              <span
                aria-hidden="true"
                style={{ height: `${Math.round(spineProgress * 88)}%` }}
                className="absolute left-[7px] top-2 w-0.5 bg-gradient-to-b from-[var(--wave-cyan)] to-accent-brand transition-[height] duration-150 ease-linear"
              />
              {JOURNEY_STEPS.map((step, idx) => {
                const isActive = idx === activeStep;
                const isDone = idx < activeStep;
                return (
                  <li key={step.id} className="relative pl-8">
                    <button
                      type="button"
                      onClick={() => selectStep(idx)}
                      aria-current={isActive ? 'step' : undefined}
                      className="text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-4 rounded-lg"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 transition-colors duration-200 ${
                          isActive
                            ? 'bg-white border-white ring-4 ring-accent-brand/35'
                            : isDone
                              ? 'bg-accent-brand border-accent-brand'
                              : 'bg-[var(--navy-card-bottom)] border-[var(--border-navy)]'
                        }`}
                      />
                      <span
                        className={`block font-display text-lg font-medium transition-colors ${
                          isActive
                            ? 'text-ink-on-inverted'
                            : 'text-[var(--ink-navy-muted)] group-hover:text-ink-on-inverted'
                        }`}
                      >
                        {step.title}
                      </span>
                      <span className="block text-xs sm:text-sm text-[var(--ink-navy-muted)] mt-0.5">
                        {step.detail}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <JourneyVisualStages activeStep={activeStep} digitProgress={digitProgress} />
        </div>
      </div>
    </section>
  );
}
