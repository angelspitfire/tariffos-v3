'use client';

export interface BatchTriageBannerProps {
  pendingCount: number;
  onSkip: () => void;
  onExit: () => void;
}

export function BatchTriageBanner({
  pendingCount,
  onSkip,
  onExit,
}: BatchTriageBannerProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
      <span>
        <strong className="font-semibold">Modo Triage activo:</strong> confirma para avanzar automáticamente ({pendingCount} pendientes).
      </span>
      <div className="flex items-center gap-1.5">
        {pendingCount > 1 ? (
          <button
            type="button"
            onClick={onSkip}
            className="cursor-pointer rounded-full border border-amber-600/30 bg-surface-panel px-2.5 py-1 text-[11px] font-medium text-ink-primary transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            Saltar al siguiente
          </button>
        ) : null}
        <button
          type="button"
          onClick={onExit}
          className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium text-amber-900/80 transition-colors hover:bg-amber-500/15 hover:text-amber-950 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none dark:text-amber-200"
        >
          Salir de triage
        </button>
      </div>
    </div>
  );
}
