'use client';

import { useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';
import { getEveToolActivity } from '@/lib/workspace/eve-message-mapper';
import { buildAgentThinkingSummary } from '@/lib/workspace/eve-turn-helpers';
import { useElapsedSeconds } from '@/lib/workspace/use-elapsed-seconds';
import {
  ExpandableThinkingPill,
  StaticThinkingPill,
  ThinkingDetailsPanel,
} from './AgentThinkingParts';
import type { ToolActivityItem } from './ToolActivityList';

export interface AgentThinkingChainProps {
  isRunning: boolean;
  reasoningText: string;
  toolItems: readonly ToolActivityItem[];
  hasVisibleText: boolean;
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
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {hasHeader && expanded && canExpand ? (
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
