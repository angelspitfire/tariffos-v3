'use client';

const NCM_CODE = '8413.70.10.00';

const CANDIDATES = [
  { code: '84.13', label: 'Bombas para líquidos', score: '0.96', width: '96%', winner: true },
  { code: '84.14', label: 'Bombas de aire, compresores', score: '0.03', width: '3%', winner: false },
  { code: '85.01', label: 'Motores eléctricos', score: '0.01', width: '1%', winner: false },
] as const;

export interface JourneyVisualStagesProps {
  activeStep: number;
  digitProgress: number;
}

export function JourneyVisualStages({ activeStep, digitProgress }: JourneyVisualStagesProps) {
  const digits = [...NCM_CODE];
  const nonDotCount = digits.filter((ch) => ch !== '.').length;
  let seenDigits = 0;

  return (
    <div className="lg:col-span-7 relative min-h-[380px] sm:min-h-[420px] lg:border-l lg:border-[var(--border-navy)] flex items-center justify-center p-6 sm:p-10">
      {activeStep === 0 ? (
        <div className="w-full max-w-[520px] rounded-[22px] border border-white/12 bg-white/5 p-6 backdrop-blur-xs space-y-1 tos-fade">
          <h3 className="font-mono text-xs text-[var(--ink-navy-muted)] pb-3">
            factura_0842.pdf, línea 3
          </h3>
          {[
            ['Descripción', 'Bomba centrífuga sumergible trifásica'],
            ['Material', 'Acero inoxidable AISI 304'],
            ['Potencia', '2 HP, 120 L/min'],
            ['Uso', 'Pozo profundo'],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-4 py-2.5 border-b border-white/8 last:border-b-0 text-sm"
            >
              <span className="text-[var(--ink-navy-muted)]">{label}</span>
              <span className="text-ink-on-inverted font-medium text-right">{value}</span>
            </div>
          ))}
        </div>
      ) : null}

      {activeStep === 1 ? (
        <div className="w-full max-w-[520px] rounded-[22px] border border-white/12 bg-white/5 p-6 backdrop-blur-xs space-y-2 tos-fade">
          <h3 className="font-mono text-xs text-[var(--ink-navy-muted)] pb-2">
            Partidas candidatas
          </h3>
          {CANDIDATES.map((cand) => (
            <div
              key={cand.code}
              className={`rounded-xl px-3.5 py-2.5 space-y-1.5 text-sm ${
                cand.winner ? 'bg-accent-brand/22 text-ink-on-inverted' : 'text-[var(--ink-navy-muted)]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-semibold shrink-0">{cand.code}</span>
                  <span className="truncate">{cand.label}</span>
                </div>
                <span className="font-mono text-xs tabular-nums shrink-0">{cand.score}</span>
              </div>
              <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-[var(--wave-cyan)]" style={{ width: cand.width }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {activeStep === 2 ? (
        <div className="w-full max-w-[520px] rounded-[22px] border border-white/12 bg-white/5 p-6 backdrop-blur-xs space-y-5 tos-fade">
          <h3 className="font-mono text-xs text-[var(--ink-navy-muted)]">
            Verificación contra Arancel 2026
          </h3>
          <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 font-mono text-2xl sm:text-4xl font-medium">
            {digits.map((ch, idx) => {
              if (ch === '.') {
                return (
                  <span key={`dot-${idx}`} className="text-[var(--ink-navy-muted)] px-0.5">
                    .
                  </span>
                );
              }
              const pos = seenDigits++;
              const verified = digitProgress >= pos / nonDotCount;
              return (
                <span
                  key={`d-${idx}`}
                  className={`px-2 py-2 min-w-[1.2em] text-center rounded-lg transition-colors duration-200 ${
                    verified ? 'bg-emerald-500/25 text-ink-on-inverted' : 'bg-white/8 text-[var(--ink-navy-muted)]'
                  }`}
                >
                  {ch}
                </span>
              );
            })}
          </div>
          <div className="flex justify-between gap-2 text-xs text-[var(--ink-navy-muted)]">
            <span>Capítulo 84, partida 13</span>
            <span>Subpartida nacional 10.00</span>
          </div>
        </div>
      ) : null}

      {activeStep === 3 ? (
        <div className="relative w-full max-w-[460px] rounded-[18px] bg-surface-panel text-ink-primary p-6 shadow-2xl tos-fade">
          <div className="font-display text-lg font-semibold pb-3 border-b border-border-subtle">
            Dictamen EXP-2026-0842
          </div>
          <div className="divide-y divide-border-hairline text-sm">
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-ink-muted">Código NCM</span>
              <span className="font-mono font-semibold">{NCM_CODE}</span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-ink-muted">Fundamento</span>
              <span className="text-right">RGI 1 y 6 · Nota 2 Cap. 84</span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-ink-muted">Tributos</span>
              <span>AEC 14 % · IVA 16 %</span>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <span className="text-ink-muted">Régimen</span>
              <span className="font-semibold text-[var(--color-error)]">RL 9 · COMEX</span>
            </div>
            <div className="flex justify-between gap-3 pt-2.5">
              <span className="text-ink-muted">Firma</span>
              <span>Agente de Aduanas</span>
            </div>
          </div>
          <div
            aria-label="Verificado Arancel 2026"
            className="mt-4 sm:mt-0 sm:absolute sm:right-5 sm:bottom-5 inline-flex items-center gap-1.5 rounded-xl border-2 border-accent-brand px-2.5 py-1 text-[11px] font-bold text-accent-ink -rotate-6 bg-surface-panel/90"
          >
            <svg width="16" height="16" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r="17"
                stroke="currentColor"
                strokeWidth="5"
                strokeDasharray="86 21"
                strokeLinecap="round"
                transform="rotate(-30 24 24)"
              />
              <path
                d="M16 25l6 6 11-13"
                stroke="var(--accent-brand)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Verificado · Arancel 2026</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
