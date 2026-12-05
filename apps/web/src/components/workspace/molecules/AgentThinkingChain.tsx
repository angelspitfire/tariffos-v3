'use client';

import { useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, ChevronDown, Loader2 } from 'lucide-react';
import { getEveToolActivity } from '@/lib/workspace/eve-message-mapper';
import { buildAgentThinkingSummary } from '@/lib/workspace/eve-turn-helpers';
import { useElapsedSeconds } from '@/lib/workspace/use-elapsed-seconds';
import { HaforisSealAvatar } from '../atoms/HaforisSealAvatar';
import type { ToolActivityItem } from './ToolActivityList';

export interface AgentThinkingChainProps {
  isRunning: boolean;
  reasoningText: string;
  toolItems: readonly ToolActivityItem[];
  hasVisibleText: boolean;
}

interface ExpandablePillProps {
  isRunning: boolean;
  expanded: boolean;
  statusLabel: string;
  elapsedSec: number;
  hasReasoning: boolean;
  stepCount: number;
  pillClasses: string;
  onToggle: () => void;
}

function ExpandableThinkingPill({
  isRunning, expanded, statusLabel, elapsedSec, hasReasoning, stepCount, pillClasses, onToggle,
}: ExpandablePillProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className={`inline-flex min-h-7 max-w-full cursor-pointer items-center gap-2 rounded-full border px-2 py-1 pr-2.5 text-[11px] font-medium transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${pillClasses}`}
    >
      <HaforisSealAvatar
        state={isRunning ? 'thinking' : 'idle'}
        size="xs"
        label={isRunning ? 'haforis. pensando' : 'Cadena de pensamiento de haforis.'}
      />
      <span className={`truncate ${isRunning ? 'motion-safe:animate-pulse' : ''}`}>{statusLabel}</span>
      {!isRunning && hasReasoning && stepCount > 1 ? (
        <span className="hidden text-[10px] text-ink-muted sm:inline">· Cadena de pensamiento</span>
      ) : null}
      {elapsedSec > 0 ? (
        <span className="font-mono text-[10px] text-ink-subtle tabular-nums">{elapsedSec}s</span>
      ) : null}
      <ChevronDown className={`h-3 w-3 shrink-0 opacity-70 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
  );
}

function StaticThinkingPill({
  isRunning,
  statusLabel,
  elapsedSec,
  singleCompletedDetail,
  pillClasses,
}: {
  isRunning: boolean;
  statusLabel: string;
  elapsedSec: number;
  singleCompletedDetail?: string | null;
  pillClasses: string;
}) {
  return (
    <div className={`inline-flex min-h-7 max-w-full items-center gap-2 rounded-full border px-2 py-1 pr-2.5 text-[11px] font-medium ${pillClasses}`}>
      {isRunning ? (
        <HaforisSealAvatar state="thinking" size="xs" label="haforis. pensando" />
      ) : (
        <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
      )}
      <span className={`truncate ${isRunning ? 'motion-safe:animate-pulse' : ''}`}>{statusLabel}</span>
      {elapsedSec > 0 ? (
        <span className="font-mono text-[10px] text-ink-subtle tabular-nums">{elapsedSec}s</span>
      ) : null}
      {singleCompletedDetail ? (
        <span className="max-w-36 truncate font-mono text-[10px] text-ink-muted">{singleCompletedDetail}</span>
      ) : null}
    </div>
  );
}

function ThinkingDetailsPanel({
  hasReasoning,
  reasoningText,
  stepItems,
}: {
  hasReasoning: boolean;
  reasoningText: string;
  stepItems: readonly ToolActivityItem[];
}) {
  return (
    <div className="tos-disclosure-in max-w-lg space-y-2 rounded-card border border-border-hairline bg-surface-panel/90 px-3 py-2.5 text-[11px] shadow-xs">
      {hasReasoning ? (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold tracking-wide text-ink-muted uppercase">Cadena de pensamiento</div>
          <p className="max-h-52 overflow-y-auto whitespace-pre-wrap leading-relaxed text-ink-secondary">{reasoningText}</p>
        </div>
      ) : null}
      {stepItems.length > 0 ? (
        <ul aria-label="Historial de pasos del agente" className={`space-y-1 ${hasReasoning ? 'border-t border-border-hairline pt-2' : ''}`}>
          {stepItems.map((item) => {
            const { label, detail } = getEveToolActivity(item.toolName, item.completed, item.args, item.preliminaryPhase);
            return (
              <li key={item.toolCallId} className="flex items-center gap-2 text-ink-secondary">
                {item.completed ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-accent-ink motion-reduce:animate-none" aria-hidden="true" />
                )}
                <span className="truncate font-medium">{label}</span>
                {detail ? <span className="ml-auto max-w-36 truncate font-mono text-[10px] text-ink-subtle">{detail}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Live Haforis thinking indicator with animated brand seal, elapsed timer, and
 * collapsed-by-default chain-of-thought disclosure (reasoning + agent tool steps).
 */
export function AgentThinkingChain({
  isRunning,
  reasoningText,
  toolItems,
  hasVisibleText,
}: AgentThinkingChainProps) {
  const [expanded, setExpanded] = useState(false);
  const reduceMotion = useReducedMotion();
  const elapsedSec = useElapsedSeconds(isRunning);
  const { stepItems, errorItems, hasReasoning, canExpand, statusLabel, singleCompletedDetail } =
    buildAgentThinkingSummary({ isRunning, reasoningText, toolItems, hasVisibleText });

  const hasHeader = isRunning || hasReasoning || stepItems.length > 0;
  if (!hasHeader && errorItems.length === 0) return null;

  const pillClasses = isRunning
    ? 'border-accent-border bg-accent-soft/65 text-accent-ink'
    : 'border-border-subtle bg-surface-panel text-ink-secondary shadow-xs';

  return (
    <div className="space-y-1.5" aria-live="polite">
      {hasHeader ? (
        <div className="space-y-1.5">
          {canExpand ? (
            <ExpandableThinkingPill
              isRunning={isRunning}
              expanded={expanded}
              statusLabel={statusLabel}
              elapsedSec={elapsedSec}
              hasReasoning={hasReasoning}
              stepCount={stepItems.length}
              pillClasses={pillClasses}
              onToggle={() => setExpanded((prev) => !prev)}
            />
          ) : (
            <StaticThinkingPill
              isRunning={isRunning}
              statusLabel={statusLabel}
              elapsedSec={elapsedSec}
              singleCompletedDetail={singleCompletedDetail}
              pillClasses={pillClasses}
            />
          )}
          <AnimatePresence initial={false}>
            {expanded && canExpand ? (
              <m.div
                key="thinking-details"
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                <ThinkingDetailsPanel hasReasoning={hasReasoning} reasoningText={reasoningText} stepItems={stepItems} />
              </m.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      {errorItems.map((item) => {
        const { label, detail } = getEveToolActivity(item.toolName, true, item.args, item.preliminaryPhase, true);
        return (
          <div
            key={item.toolCallId}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-error)]"
          >
            <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
            {detail ? <span className="max-w-36 truncate font-mono text-[10px] opacity-80">{detail}</span> : null}
          </div>
        );
      })}
    </div>
  );
}
