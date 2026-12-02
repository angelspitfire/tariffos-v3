'use client';

import { Pause, Play } from 'lucide-react';
import { useCometPathLoop } from '../hooks/use-comet-path-loop';
import { LandingLoopSvg } from '../molecules/LandingLoopSvg';
import { LOOP_STAGES } from '../molecules/landing-loop-data';

export function LandingLoopHero() {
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
  } = useCometPathLoop(LOOP_STAGES);

  return (
    <div
      ref={containerRef}
      data-loop=""
      className="relative w-full max-w-[1380px] mx-auto select-none pt-2 pb-4"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[68%] h-[72%] rounded-full blur-3xl opacity-55 dark:opacity-35 bg-[radial-gradient(ellipse_at_40%_45%,rgba(56,189,248,0.28),transparent_60%),radial-gradient(ellipse_at_62%_55%,rgba(37,99,235,0.28),transparent_60%)]"
      />

      <LandingLoopSvg
        pathRef={pathRef}
        trailRef={trailRef}
        glowRef={glowRef}
        dotRef={dotRef}
        activeStageIndex={activeStageIndex}
        onJumpToStage={jumpToStage}
      />

      <div className="flex justify-center mt-2">
        <button
          type="button"
          data-loop-toggle=""
          onClick={() => setIsPaused((prev) => !prev)}
          aria-label={isPaused ? 'Reanudar ciclo animado' : 'Pausar ciclo animado'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono text-ink-muted hover:text-ink-primary bg-white/55 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] backdrop-blur-sm transition-colors cursor-pointer"
        >
          {isPaused ? (
            <>
              <Play className="w-3 h-3" aria-hidden="true" />
              <span>Reanudar ciclo</span>
            </>
          ) : (
            <>
              <Pause className="w-3 h-3" aria-hidden="true" />
              <span>Pausar ciclo</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
