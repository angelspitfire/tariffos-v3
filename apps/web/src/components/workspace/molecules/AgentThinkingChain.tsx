'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { getEveToolActivity } from '@/lib/workspace/eve-message-mapper';
import { buildAgentThinkingSummary } from '@/lib/workspace/eve-turn-helpers';
import { LupiMascot } from '../atoms/LupiMascot';
import type { ToolActivityItem } from './ToolActivityList';

export interface AgentThinkingChainProps {
  isRunning: boolean;
  reasoningText: string;
  toolItems: readonly ToolActivityItem[];
  hasVisibleText: boolean;
}

function ExpandableThinkingPill({
  isRunning,
  expanded,
  statusLabel,
  hasReasoning,
  stepCount,
  pillClasses,
  onToggle,
}: {
  isRunning: boolean;
  expanded: boolean;
  statusLabel: string;
  hasReasoning: boolean;
  stepCount: number;
  pillClasses: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className={`inline-flex min-h-7 max-w-full cursor-pointer items-center gap-2 rounded-full border px-2 py-1 pr-2.5 text-[11px] font-medium transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${pillClasses}`}
    >
      <LupiMascot
        state={isRunning ? 'scanning' : 'idle'}
        size="sm"
        label={isRunning ? 'Haforis pensando' : 'Cadena de pensamiento de Haforis'}
        className="h-5 px-1.5"
      />
      <span className={`truncate ${isRunning ? 'motion-safe:animate-pulse' : ''}`}>{statusLabel}</span>
      {!isRunning && hasReasoning && stepCount > 1 ? (
        <span className="hidden text-[10px] text-ink-muted sm:inline">· Cadena de pensamiento</span>
      ) : null}
      {expanded ? (
        <ChevronUp className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
      )}
    </button>
  );
}

function StaticThinkingPill({
  isRunning,
  statusLabel,
  singleCompletedDetail,
  pillClasses,
}: {
  isRunning: boolean;
  statusLabel: string;
  singleCompletedDetail?: string | null;
  pillClasses: string;
}) {
  return (
    <div className={`inline-flex min-h-7 max-w-full items-center gap-2 rounded-full border px-2 py-1 pr-2.5 text-[11px] font-medium ${pillClasses}`}>
      {isRunning ? (
        <LupiMascot state="scanning" size="sm" label="Haforis pensando" className="h-5 px-1.5" />
      ) : (
        <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
      )}
      <span className={`truncate ${isRunning ? 'motion-safe:animate-pulse' : ''}`}>{statusLabel}</span>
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
    <div className="max-w-lg space-y-2 rounded-card border border-border-hairline bg-surface-panel/85 px-3 py-2.5 text-[11px]">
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
 * Live Haforis thinking indicator with animated brand mascot (Lupi) and
 * collapsed-by-default chain-of-thought disclosure (reasoning + agent tool steps).
 */
export function AgentThinkingChain({
  isRunning,
  reasoningText,
  toolItems,
  hasVisibleText,
}: AgentThinkingChainProps) {
  const [expanded, setExpanded] = useState(false);
  const { stepItems, errorItems, hasReasoning, canExpand, statusLabel, singleCompletedDetail } =
    buildAgentThinkingSummary({ isRunning, reasoningText, toolItems, hasVisibleText });

  const hasHeader = isRunning || hasReasoning || stepItems.length > 0;
  if (!hasHeader && errorItems.length === 0) return null;

  const pillClasses = isRunning
    ? 'border-accent-border bg-accent-soft/65 text-accent-ink'
    : 'border-border-subtle bg-surface-muted/80 text-ink-secondary';

  return (
    <div className="space-y-1.5" aria-live="polite">
      {hasHeader ? (
        <div className="space-y-1.5">
          {canExpand ? (
            <ExpandableThinkingPill
              isRunning={isRunning}
              expanded={expanded}
              statusLabel={statusLabel}
              hasReasoning={hasReasoning}
              stepCount={stepItems.length}
              pillClasses={pillClasses}
              onToggle={() => setExpanded((prev) => !prev)}
            />
          ) : (
            <StaticThinkingPill
              isRunning={isRunning}
              statusLabel={statusLabel}
              singleCompletedDetail={singleCompletedDetail}
              pillClasses={pillClasses}
            />
          )}
          {expanded && canExpand ? (
            <ThinkingDetailsPanel hasReasoning={hasReasoning} reasoningText={reasoningText} stepItems={stepItems} />
          ) : null}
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
