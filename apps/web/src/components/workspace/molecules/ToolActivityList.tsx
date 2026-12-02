'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { getEveToolActivity } from '@/lib/workspace/eve-message-mapper';

export interface ToolActivityItem {
  toolCallId: string;
  toolName: string;
  args?: unknown;
  completed: boolean;
  isError?: boolean;
  preliminaryPhase?: string;
}

const INTERNAL_SKILL_TOOLS = new Set([
  'eve__skill',
  've-rgi-classification',
  'cif-duty-liquidation',
  'chat-manifest-analysis',
  'oga-compliance-review',
]);

function partitionToolActivity(items: readonly ToolActivityItem[]) {
  const hasDomainTools = items.some((item) => !INTERNAL_SKILL_TOOLS.has(item.toolName));
  const visible = items.filter((item) => {
    if (item.isError) return true;
    if (!INTERNAL_SKILL_TOOLS.has(item.toolName)) return true;
    return !item.completed && !hasDomainTools;
  });

  const runningItems = visible.filter((item) => !item.completed && !item.isError);
  const completedItems = visible.filter((item) => item.completed && !item.isError);
  const seenErrKeys = new Set<string>();
  const errorItems =
    completedItems.length > 0
      ? []
      : visible.filter((item) => {
          if (!item.isError) return false;
          const { label, detail } = getEveToolActivity(item.toolName, true, item.args, item.preliminaryPhase, true);
          const key = `${label}::${detail ?? ''}`;
          if (seenErrKeys.has(key)) return false;
          seenErrKeys.add(key);
          return true;
        });

  return {
    visible,
    activeItem: runningItems[runningItems.length - 1],
    lastCompleted: completedItems[completedItems.length - 1],
    completedItems,
    errorItems,
  };
}

function ActiveToolBanner({
  activeItem,
  lastCompleted,
}: {
  activeItem: ToolActivityItem;
  lastCompleted?: ToolActivityItem;
}) {
  const activeLabel = getEveToolActivity(activeItem.toolName, false, activeItem.args, activeItem.preliminaryPhase).label;
  if (!lastCompleted) {
    return (
      <div className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft/60 px-2.5 py-1 text-[11px] font-medium text-accent-ink">
        <Loader2 className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span className="truncate">{activeLabel}</span>
      </div>
    );
  }
  const doneLabel = getEveToolActivity(lastCompleted.toolName, true, lastCompleted.args, lastCompleted.preliminaryPhase).label;
  return (
    <div aria-label="Pasos del agente" className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft/60 px-2.5 py-1 text-[11px] font-medium text-accent-ink">
      <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
      <span className="max-w-36 truncate text-ink-secondary">{doneLabel}</span>
      <span className="text-ink-subtle" aria-hidden="true">·</span>
      <Loader2 className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span className="truncate font-semibold">{activeLabel}</span>
    </div>
  );
}

function CompletedToolsSummary({
  completedItems,
  expanded,
  onToggle,
}: {
  completedItems: readonly ToolActivityItem[];
  expanded: boolean;
  onToggle: () => void;
}) {
  if (completedItems.length === 1) {
    const single = completedItems[0]!;
    const { label, detail } = getEveToolActivity(single.toolName, true, single.args, single.preliminaryPhase);
    return (
      <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted/80 px-2.5 py-1 text-[11px] font-medium text-ink-secondary">
        <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
        <span className="truncate">{label}</span>
        {detail ? <span className="max-w-36 truncate font-mono text-[10px] text-ink-muted">{detail}</span> : null}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted/80 px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
        <span>Completado · {completedItems.length} pasos</span>
        {expanded ? <ChevronUp className="h-3 w-3 opacity-70" aria-hidden="true" /> : <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />}
      </button>
      {expanded ? (
        <ul aria-label="Historial de pasos del agente" className="max-w-md space-y-1 rounded-card border border-border-hairline bg-surface-panel/80 px-3 py-2">
          {completedItems.map((item) => {
            const { label, detail } = getEveToolActivity(item.toolName, true, item.args, item.preliminaryPhase);
            return (
              <li key={item.toolCallId} className="flex items-center gap-2 text-[11px] text-ink-secondary">
                <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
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

export function ToolActivityList({ items }: { items: readonly ToolActivityItem[] }) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;

  const { visible, activeItem, lastCompleted, completedItems, errorItems } = partitionToolActivity(items);
  if (visible.length === 0) return null;

  return (
    <div className="space-y-1.5" aria-live="polite">
      {activeItem ? <ActiveToolBanner activeItem={activeItem} lastCompleted={lastCompleted} /> : null}
      {errorItems.map((item) => {
        const { label, detail } = getEveToolActivity(item.toolName, true, item.args, item.preliminaryPhase, true);
        return (
          <div key={item.toolCallId} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-error)]">
            <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
            {detail ? <span className="max-w-36 truncate font-mono text-[10px] opacity-80">{detail}</span> : null}
          </div>
        );
      })}
      {!activeItem && errorItems.length === 0 && completedItems.length > 0 ? (
        <CompletedToolsSummary completedItems={completedItems} expanded={expanded} onToggle={() => setExpanded((p) => !p)} />
      ) : null}
    </div>
  );
}
