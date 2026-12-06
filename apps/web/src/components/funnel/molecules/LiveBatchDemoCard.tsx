'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';

const BATCH_LINES = [
  { label: 'Bomba sumergible 2 HP', code: '8413.70.10.00', status: 'RL 9', tone: 'ok' },
  { label: 'Laptop Dell Latitude i7', code: '8471.30.19.90', status: 'Listo', tone: 'ok' },
  { label: 'Neumático 205/55 R16', code: '4011.10.00.00', status: 'Listo', tone: 'ok' },
  { label: 'Repuesto industrial', code: '84__.__.__.__', status: 'Falta dato', tone: 'ask' },
  { label: 'Cable cobre 12 AWG', code: '8544.49.10.00', status: 'Listo', tone: 'ok' },
  { label: 'Panel solar 450 W', code: '8541.43.00.00', status: 'Ex.AEC 0A', tone: 'ok' },
] as const;

const CYCLE_STEPS = BATCH_LINES.length + 6;
const TICK_INTERVAL_MS = 520;
const VISIBILITY_THRESHOLD = 0.25;

export function LiveBatchDemoCard() {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<number>(BATCH_LINES.length);
  const [isVisible, setIsVisible] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: VISIBILITY_THRESHOLD },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isRunning = !prefersReducedMotion && !isPaused && isVisible;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setStep((prev) => (prev >= CYCLE_STEPS ? 1 : prev + 1));
    }, TICK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const displayedCount = prefersReducedMotion ? BATCH_LINES.length : Math.min(BATCH_LINES.length, step);
  const resolvedCount = BATCH_LINES.slice(0, displayedCount).filter((line) => line.tone === 'ok').length;
  const progressPct = Math.round((resolvedCount / BATCH_LINES.length) * 100);

  return (
    <div ref={containerRef} className="haforis-surface-lit rounded-[24px] border border-border-subtle p-6 sm:p-7 space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span>Lote LG-1187 · Puerto Cabello</span>
        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums">
            {resolvedCount} de {BATCH_LINES.length}
          </span>
          {!prefersReducedMotion ? (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-pressed={isPaused}
              aria-label={isPaused ? 'Reanudar demostración de lote' : 'Pausar demostración de lote'}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-muted px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              {isPaused ? <Play className="h-3 w-3" aria-hidden="true" /> : <Pause className="h-3 w-3" aria-hidden="true" />}
              <span>{isPaused ? 'Reanudar' : 'Pausar'}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="h-1 rounded-full bg-surface-muted overflow-hidden">
        <div
          style={{ width: `${progressPct}%` }}
          className="h-full rounded-full bg-accent-brand transition-[width] duration-300 ease-out"
        />
      </div>

      <div className="divide-y divide-border-hairline text-xs sm:text-sm">
        {BATCH_LINES.map((line, idx) => {
          const done = idx < displayedCount;
          return (
            <div key={line.label} className="grid grid-cols-[24px_1fr_auto] sm:grid-cols-[24px_1fr_124px_86px] gap-2.5 items-center py-2">
              <span className="font-mono text-xs text-ink-muted tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
              <span className="text-ink-primary truncate">{line.label}</span>
              <span className="hidden sm:inline font-mono text-xs text-ink-secondary tabular-nums">
                {done ? line.code : '––––.––.––.––'}
              </span>
              <span
                className={`inline-flex items-center justify-end gap-1.5 text-xs font-medium whitespace-nowrap ${
                  !done ? 'text-ink-subtle' : line.tone === 'ask' ? 'text-[var(--color-warning)]' : 'text-[var(--color-success)]'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                <span>{done ? line.status : 'En cola'}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
