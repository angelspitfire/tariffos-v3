'use client';

import Link from 'next/link';
import { BookmarkCheck, CreditCard, Layers, MessageSquare, PanelLeftOpen, Plus } from 'lucide-react';
import type { WorkspacePlanStatus } from '@/lib/workspace/plan-status';
import { RailTooltip } from '../atoms/RailTooltip';

export interface SidebarRailProps {
  threadCount: number;
  runningTasksCount?: number;
  skuCount: number;
  dashboardActive: boolean;
  initials: string;
  plan: WorkspacePlanStatus;
  onExpand: () => void;
  onNewThread: () => void;
  onOpenDashboard: () => void;
  onOpenSkuCatalog: () => void;
  onOpenSettings?: () => void;
}

const RAIL_ICON_BTN =
  'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

function planTone(plan: WorkspacePlanStatus): string {
  if (plan.exhausted) return 'bg-rose-500/10 text-rose-600 dark:text-rose-400';
  if (plan.isTrial || plan.nearLimit) return 'bg-accent-soft text-accent-ink';
  return 'text-ink-secondary hover:bg-surface-hover';
}

/** 56px collapsed sidebar: primary actions as icons with hover tooltips. */
export function SidebarRail({
  threadCount,
  runningTasksCount = 0,
  skuCount,
  dashboardActive,
  initials,
  plan,
  onExpand,
  onNewThread,
  onOpenDashboard,
  onOpenSkuCatalog,
  onOpenSettings,
}: SidebarRailProps) {
  return (
    <div className="flex h-full w-14 flex-col items-center border-r border-border-subtle bg-surface-panel">
      <div className="flex h-12 w-full shrink-0 items-center justify-center border-b border-line-frost">
        <RailTooltip label="Expandir barra lateral">
          <button type="button" onClick={onExpand} aria-label="Expandir barra lateral" className={`${RAIL_ICON_BTN} rounded-full`}>
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </RailTooltip>
      </div>

      <div className="flex w-full flex-1 flex-col items-center gap-2 py-3">
        <RailTooltip label="Nueva tarea">
          <button
            type="button"
            onClick={onNewThread}
            aria-label="Nueva tarea"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface-inverted text-ink-on-inverted transition-colors hover:bg-surface-inverted-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </RailTooltip>

        <RailTooltip label="Procesos">
          <button
            type="button"
            onClick={onOpenDashboard}
            aria-label="Procesos"
            aria-current={dashboardActive ? 'page' : undefined}
            className={`${RAIL_ICON_BTN} relative ${dashboardActive ? 'bg-accent-soft text-accent-ink' : ''}`}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
          </button>
        </RailTooltip>

        <RailTooltip label={`Catálogo SKU (${skuCount})`}>
          <button type="button" onClick={onOpenSkuCatalog} aria-label={`Catálogo SKU (${skuCount})`} className={RAIL_ICON_BTN}>
            <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
          </button>
        </RailTooltip>

        <div className="my-1 w-6 border-t border-border-hairline" />

        <RailTooltip label={runningTasksCount > 0 ? `En curso (${threadCount} · ${runningTasksCount} generando)` : `En curso (${threadCount})`}>
          <button type="button" onClick={onExpand} aria-label={`En curso (${threadCount})`} className={`${RAIL_ICON_BTN} relative`}>
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {runningTasksCount > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface-panel bg-accent-brand tos-live-dot" aria-hidden="true" />
            ) : threadCount > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-border-subtle bg-surface-subtle px-1 font-mono text-[9px] leading-none font-semibold text-ink-secondary tabular-nums">
                {threadCount}
              </span>
            ) : null}
          </button>
        </RailTooltip>
      </div>

      <div className="flex w-full shrink-0 flex-col items-center gap-2 border-t border-line-frost p-2.5">
        <RailTooltip label={`${plan.planName} (${plan.quotaUsed}/${plan.isUnlimited ? '∞' : plan.quotaLimit})`}>
          <Link
            href={plan.isUnlimited ? '/admin' : '/activate-plan'}
            aria-label={`${plan.planName} (${plan.quotaUsed}/${plan.isUnlimited ? '∞' : plan.quotaLimit})`}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${planTone(plan)}`}
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          </Link>
        </RailTooltip>
        <RailTooltip label="Cuenta y ajustes">
          <button
            type="button"
            onClick={onOpenSettings ?? onExpand}
            aria-label="Cuenta y ajustes"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-accent-brand text-[11px] font-bold text-white transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:scale-100"
          >
            {initials}
          </button>
        </RailTooltip>
      </div>
    </div>
  );
}
