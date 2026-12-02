'use client';

import { Pause, Play } from 'lucide-react';
import { useCometPathLoop } from '../hooks/use-comet-path-loop';
import { LandingNeuralGraphSvg } from '../molecules/LandingNeuralGraphSvg';
import { NEURAL_STAGES } from '../molecules/landing-loop-data';

const WORKFLOW_PANELS = [
  {
    step: '01',
    category: 'Entrada documental',
    title: 'Describe o adjunta el expediente',
    detail:
      'Escribe la mercancía o sube factura comercial, packing list, ficha técnica, foto o lote Excel/CSV.',
    items: ['Factura comercial', 'Packing list', 'Ficha técnica', 'Fotografía', 'Excel / CSV'],
  },
  {
    step: '02',
    category: 'Validación merceológica',
    title: 'Valida criterios merceológicos',
    detail:
      'Confirma composición, uso o especificaciones clave en la ficha pericial asistida con trazabilidad RGI 1 a 6.',
    items: ['Validación pericial', 'RGI 1 a 6', 'Notas Legales', 'Decreto vigente', 'Regímenes legales'],
  },
  {
    step: '03',
    category: 'Entregables auditables',
    title: 'Emite dictamen y guarda en tu catálogo',
    detail:
      'Exporta el dictamen técnico PDF firmado, revisa impuestos y reutiliza el precedente en tu catálogo SKU.',
    items: ['Dictamen PDF firmado', 'Cálculo CIF e impuestos', 'Registro SENIAT y firma', 'Catálogo SKU', 'Sábana Pre-SIDUNEA'],
  },
] as const;

export function LandingWorkflowSection() {
  const {
    containerRef,
    pathRef,
    trailRef,
    glowRef,
    dotRef,
    isPaused,
    setIsPaused,
    activeStageIndex,
    jumpToStage,
  } = useCometPathLoop(NEURAL_STAGES, 0.075, 0);

  return (
    <section id="como-funciona" className="py-20 sm:py-28">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="text-[clamp(2rem,3vw+0.8rem,3.25rem)] font-medium tracking-[-0.03em] text-ink-primary leading-[1.08] [text-wrap:balance] mx-auto">
            De la factura al dictamen firmado en 3 pasos
          </h2>
          <p className="font-mono text-xs sm:text-sm text-ink-secondary">
            Un solo espacio de trabajo conectado a toda tu operación aduanera
          </p>
        </div>

        <div
          ref={containerRef}
          className="rounded-[24px] border border-border-subtle bg-surface-panel/70 backdrop-blur-sm px-4 py-5 sm:px-8 sm:py-6"
        >
          <LandingNeuralGraphSvg
            pathRef={pathRef}
            trailRef={trailRef}
            glowRef={glowRef}
            dotRef={dotRef}
            activeStageIndex={activeStageIndex}
            onJumpToStage={jumpToStage}
          />
          <div className="flex justify-center mt-1">
            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-label={isPaused ? 'Reanudar grafo RGI' : 'Pausar grafo RGI'}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono text-ink-muted hover:text-ink-primary border border-border-subtle bg-surface-panel transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-brand cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Reanudar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              )}
            </button>
          </div>
        </div>

        <ol className="relative space-y-5">
          <div
            aria-hidden="true"
            className="hidden sm:block absolute left-6 top-10 bottom-10 w-[2px] rounded-full bg-border-subtle/80 tos-flow-track"
          />
          {WORKFLOW_PANELS.map((panel) => (
            <li
              key={panel.step}
              className="group relative sm:pl-14"
            >
              <span
                aria-hidden="true"
                className="hidden sm:flex absolute left-[17px] top-9 h-4 w-4 items-center justify-center rounded-full border border-border-strong bg-surface-panel transition-colors duration-200 group-hover:border-accent-brand group-hover:shadow-[0_0_14px_rgba(56,189,248,0.55)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-ink-muted transition-colors duration-200 group-hover:bg-accent-brand" />
              </span>
              <div className="rounded-[24px] border border-border-subtle bg-surface-panel p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 tos-card-lift">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-medium text-accent-ink">
                    <span className="font-mono tabular-nums">{panel.step}</span>
                    <span aria-hidden="true">/</span>
                    <span>{panel.category}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink-primary">
                    {panel.title}
                  </h3>
                  <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                    {panel.detail}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 lg:max-w-md lg:justify-end">
                  {panel.items.map((item) => (
                    <span
                      key={item}
                      className="px-3.5 py-2 rounded-full text-xs font-medium bg-surface-muted border border-border-subtle text-ink-primary transition-colors group-hover:border-accent-border/50"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
