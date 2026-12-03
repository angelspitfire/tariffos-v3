'use client';

import { Pause, Play } from 'lucide-react';

const RING_CIRCUMFERENCE = 53.4;

export interface DemoStatusRingProps {
  label: string;
  progress: number;
  isCompleted: boolean;
  isPaused: boolean;
  onTogglePause: () => void;
}

export function DemoStatusRing({
  label,
  progress,
  isCompleted,
  isPaused,
  onTogglePause,
}: DemoStatusRingProps) {
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      data-testid="demo-status-ring"
      className="inline-flex items-center gap-2 rounded-full border border-border-hairline bg-surface-muted px-2.5 py-1 text-xs text-ink-secondary"
    >
      <svg width="18" height="18" viewBox="0 0 22 22" aria-hidden="true" className="shrink-0">
        <circle
          cx="11"
          cy="11"
          r="8.5"
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="2.8"
        />
        <circle
          cx="11"
          cy="11"
          r="8.5"
          fill="none"
          stroke={isCompleted ? 'var(--color-success)' : 'var(--accent-brand)'}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 11 11)"
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
        />
      </svg>
      <span aria-live="polite" className="font-medium text-ink-primary whitespace-nowrap">
        {label}
      </span>
      <button
        type="button"
        onClick={onTogglePause}
        aria-label={isPaused ? 'Reanudar demo automática' : 'Pausar demo automática'}
        className="w-6 h-6 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink-primary hover:bg-surface-hover transition-colors cursor-pointer"
      >
        {isPaused ? (
          <Play className="w-3 h-3" aria-hidden="true" />
        ) : (
          <Pause className="w-3 h-3" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
