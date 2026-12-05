'use client';

import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';

const CLARIFICATION_QUESTIONS = [
  {
    q: '¿De qué material es la pieza?',
    hint: 'Hierro fundido 7325, acero 7326, parte de máquina 8487',
  },
  {
    q: '¿Para qué máquina es?',
    hint: 'Si es parte identificable de una bomba, pasa a 8413.91',
  },
  {
    q: 'Mensaje listo para el proveedor',
    hint: 'Copiar y enviar por correo o WhatsApp',
  },
] as const;

const LEFT_REGIMES = [
  'RL 1 Sanitario',
  'RL 2 Fitosanitario',
  'RL 3 Zoosanitario',
  'RL 5 Armas',
  'RL 6 SENCAMER',
  'RL 7 Licencia',
  'RL 9 COMEX',
  'RL 11 Ambiente',
] as const;

const RIGHT_REGIMES = [
  'Ex.AEC 0A',
  'Decreto 5.197',
  'INSAI',
  'DAEX',
  'CNP',
  'RL 14 Energía',
  'RL 17 MPPS',
  'RL 21 Cultura',
] as const;

export function QuestionCycleDemo() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CLARIFICATION_QUESTIONS.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isPaused]);

  return (
    <div className="haforis-surface-lit rounded-[24px] border border-border-subtle p-6 sm:p-7 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-ink-muted">Línea 05 · faltan 2 datos</div>
          <div className="font-display text-lg font-medium text-ink-primary mt-0.5">
            “Repuesto industrial”
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsPaused((prev) => !prev)}
          aria-label={isPaused ? 'Reanudar rotación' : 'Pausar rotación'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-muted text-ink-secondary hover:text-ink-primary hover:border-border-strong transition-colors cursor-pointer"
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="space-y-2.5">
        {CLARIFICATION_QUESTIONS.map((item, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={item.q}
              type="button"
              onClick={() => {
                setIsPaused(true);
                setActiveIndex(idx);
              }}
              className={`w-full text-left rounded-xl border px-4 py-3 transition-[border-color,background-color,transform] duration-200 cursor-pointer ${
                isActive
                  ? 'border-accent-brand bg-accent-soft translate-x-1'
                  : 'border-border-hairline bg-surface-muted hover:border-border-strong'
              }`}
            >
              <span className="block text-sm font-medium text-ink-primary">{item.q}</span>
              <span className="block text-xs text-ink-muted mt-0.5">{item.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RegimeMarqueeDemo() {
  const [isPaused, setIsPaused] = useState(false);

  return (
    <div className="haforis-surface-lit rounded-[24px] border border-border-subtle p-6 sm:p-7 space-y-5">
      <div className="flex items-center gap-2">
        <div
          aria-label="Regímenes legales y exoneraciones verificadas"
          data-paused={isPaused ? 'true' : 'false'}
          className="haforis-marquee-shell relative flex-1 min-w-0 overflow-hidden rounded-full border border-border-hairline bg-surface-muted h-[56px] flex items-center"
        >
        <div aria-hidden="true" className="haforis-marquee-track haforis-marquee-left">
          <div className="flex gap-2">
            {[...LEFT_REGIMES, ...LEFT_REGIMES].map((tag, i) => (
              <span
                key={`l-${tag}-${i}`}
                className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-surface-panel border border-border-hairline text-ink-secondary whitespace-nowrap"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <span className="relative z-10 mx-auto px-4 py-2 rounded-full bg-surface-inverted text-ink-on-inverted text-xs font-semibold whitespace-nowrap">
          Verificado al clasificar
        </span>

        <div aria-hidden="true" className="haforis-marquee-track haforis-marquee-right">
          <div className="flex gap-2">
            {[...RIGHT_REGIMES, ...RIGHT_REGIMES].map((tag, i) => (
              <span
                key={`r-${tag}-${i}`}
                className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-surface-panel border border-border-hairline text-ink-secondary whitespace-nowrap"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        </div>
        <button
          type="button"
          onClick={() => setIsPaused((prev) => !prev)}
          aria-label={isPaused ? 'Reanudar carrusel' : 'Pausar carrusel'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-muted text-ink-secondary hover:text-ink-primary hover:border-border-strong transition-colors cursor-pointer"
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <dl className="grid grid-cols-3 gap-3 pt-1">
        <div>
          <dt className="text-xs text-ink-muted">regímenes legales</dt>
          <dd className="font-display text-xl sm:text-2xl font-semibold text-ink-primary tabular-nums">
            21
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">requisitos por código</dt>
          <dd className="font-display text-xl sm:text-2xl font-semibold text-ink-primary tabular-nums">
            6.541
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">reglas de exoneración</dt>
          <dd className="font-display text-xl sm:text-2xl font-semibold text-ink-primary tabular-nums">
            363
          </dd>
        </div>
      </dl>
    </div>
  );
}
