'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  QuestionCycleDemo,
  RegimeMarqueeDemo,
} from '../molecules/CapabilityMicroDemos';
import { LiveBatchDemoCard } from '../molecules/LiveBatchDemoCard';

export function LandingCapabilitiesRows() {
  return (
    <section id="capacidades" className="py-[var(--section-gap)] bg-surface-app">
      <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-5 lg:px-8 space-y-16">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="haforis-section-title text-ink-primary [text-wrap:balance] mx-auto">
            Más rigor que cualquier clasificador genérico
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            Cada capacidad deja rastro para defender tu criterio en reconocimiento y acelerar el despacho.
          </p>
        </div>

        <div className="space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-ink-primary">
                Pregunta en vez de adivinar
              </h3>
              <p className="text-base text-ink-secondary leading-relaxed">
                Si la factura dice solo “repuesto industrial”, Haforis no inventa un código. Acota las partidas posibles y te da las preguntas exactas para el proveedor.
              </p>
            </div>
            <div className="lg:col-span-7">
              <QuestionCycleDemo />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-5 lg:order-2 space-y-3">
              <h3 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-ink-primary">
                Regímenes legales en el mismo paso
              </h3>
              <p className="text-base text-ink-secondary leading-relaxed">
                Al asignar el código, cruza los 21 regímenes legales, COMEX y las exoneraciones vigentes. Sabes qué permiso pedir antes de registrar la DUA.
              </p>
            </div>
            <div className="lg:col-span-7 lg:order-1">
              <RegimeMarqueeDemo />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-ink-primary">
                Lotes completos, no línea por línea
              </h3>
              <p className="text-base text-ink-secondary leading-relaxed">
                Sube la factura en PDF, Excel o CSV. Las líneas claras salen clasificadas y solo revisas las que necesitan un dato.
              </p>
              <Link
                href="/scanner"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline underline-offset-4"
              >
                <span>Auditar tu Excel o CSV gratis en el navegador</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
            <div className="lg:col-span-7">
              <LiveBatchDemoCard />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
