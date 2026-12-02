'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Info, ShieldAlert } from 'lucide-react';
import type { A2UILegalNoticeComponent } from '@tariffos/shared-types';
import { withStableKeys } from '@/lib/react-keys';
import { StatusPill } from '../atoms/StatusPill';

interface LegalNoticeCardProps {
  component: A2UILegalNoticeComponent;
  defaultCollapsed?: boolean;
}

export function LegalNoticeCard({ component, defaultCollapsed }: LegalNoticeCardProps) {
  const hasMandatoryPermit = component.requiredPermits.some((p) => p.mandatory);
  const startsCollapsed =
    defaultCollapsed ?? (component.severity === 'info' && !hasMandatoryPermit);
  const [expanded, setExpanded] = useState(!startsCollapsed);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setExpanded(!startsCollapsed);
  }, [component.id, startsCollapsed]);

  const Icon =
    component.severity === 'restricted'
      ? ShieldAlert
      : component.severity === 'warning'
        ? AlertTriangle
        : Info;

  const toneBorder =
    component.severity === 'restricted'
      ? 'border-[var(--color-error-border)] bg-[var(--color-error-soft)]'
      : component.severity === 'warning'
        ? 'border-amber-500/30 bg-amber-500/5'
        : 'border-border-subtle bg-surface-panel';

  if (startsCollapsed && !expanded) {
    const collapsedLabel =
      component.requiredPermits.length > 0
        ? `Recaudos previos (${component.requiredPermits.length}): ${component.requiredPermits.map((p) => p.code).join(', ')}`
        : component.title;
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={() => setExpanded(true)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-panel px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate font-medium text-ink-primary">
          <Icon className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
          <span className="shrink-0 font-semibold text-accent-ink">{component.authority}</span>
          <span className="truncate">{collapsedLabel}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
      </button>
    );
  }

  const checkedCount = component.requiredPermits.filter(
    (p, idx) => checkedMap[`${p.code}-${idx}`],
  ).length;

  return (
    <section className={`rounded-card border p-4 shadow-card ${toneBorder}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-primary" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-xs font-semibold text-ink-primary">{component.title}</h3>
              <StatusPill variant={component.severity} />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{component.summary}</p>
          </div>
        </div>
        {startsCollapsed ? (
          <button
            type="button"
            aria-expanded={true}
            onClick={() => setExpanded(false)}
            aria-label="Contraer aviso normativo"
            className="cursor-pointer rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {component.requiredPermits.length > 0 ? (
        <div className="mt-3 space-y-2 border-t border-border-hairline pt-2.5">
          <div className="text-[11px] font-medium text-ink-secondary">
            Recaudos previos al despacho ({component.requiredPermits.length})
            {checkedCount > 0 ? ` — ${checkedCount} verificados` : ''}
          </div>
          <ul className="space-y-1.5">
            {withStableKeys(component.requiredPermits, (permit) => `${permit.code}:${permit.name}`).map(({ item: permit, key }) => {
              const checked = Boolean(checkedMap[key]);
              return (
                <li key={key}>
                  <label className="flex cursor-pointer flex-col gap-1 rounded-lg border border-border-subtle bg-surface-panel px-2.5 py-2 text-xs transition-colors hover:bg-surface-hover sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <span className="flex min-w-0 flex-1 items-start gap-2">
                      <input
                        type="checkbox"
                        name={key}
                        checked={checked}
                        onChange={(e) =>
                          setCheckedMap((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand"
                      />
                      <span
                        className={`min-w-0 break-words leading-snug ${checked ? 'text-ink-subtle line-through' : 'font-medium text-ink-primary'}`}
                      >
                        <span className="font-mono font-semibold">{permit.code}</span> {permit.name}
                      </span>
                    </span>
                    <span className="pl-5 text-[10px] text-ink-muted sm:max-w-[40%] sm:shrink-0 sm:pl-0 sm:text-right">
                      {permit.organism} · {permit.mandatory ? 'Obligatorio' : 'Condicional'}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
