'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Info, ShieldAlert } from 'lucide-react';
import type { A2UILegalNoticeComponent } from '@tariffos/shared-types';
import { withStableKeys } from '@/lib/react-keys';
import { StatusPill } from '../atoms/StatusPill';

interface LegalNoticeCardProps {
  component: A2UILegalNoticeComponent;
  defaultCollapsed?: boolean;
}

const SEVERITY_META = {
  restricted: {
    Icon: ShieldAlert,
    toneBorder: 'border-[var(--color-error-border)] bg-[var(--color-error-soft)]',
  },
  warning: {
    Icon: AlertTriangle,
    toneBorder: 'border-amber-500/30 bg-amber-500/5',
  },
  info: {
    Icon: Info,
    toneBorder: 'border-border-subtle bg-surface-panel',
  },
} as const;

function resolveNoticeMeta(component: A2UILegalNoticeComponent, defaultCollapsed?: boolean) {
  const activePermits = component.requiredPermits.filter((p) => p.applicability !== 'conditional_exempt');
  const hasMandatoryPermit = activePermits.some((p) => p.mandatory);
  const startsCollapsed =
    defaultCollapsed ?? (component.severity === 'info' && !hasMandatoryPermit);
  const { Icon, toneBorder } = SEVERITY_META[component.severity] ?? SEVERITY_META.info;
  const collapsedLabel =
    activePermits.length > 0
      ? `Recaudos previos (${activePermits.length}): ${activePermits.map((p) => p.code).join(', ')}`
      : component.title;
  const keyedPermits = withStableKeys(
    activePermits,
    (permit) => `${permit.code}:${permit.name}`,
  );
  return { startsCollapsed, Icon, toneBorder, collapsedLabel, keyedPermits };
}

function RequiredPermitsSection({
  keyedPermits,
  checkedMap,
  onToggle,
}: {
  keyedPermits: ReturnType<typeof resolveNoticeMeta>['keyedPermits'];
  checkedMap: Record<string, boolean>;
  onToggle: (key: string, checked: boolean) => void;
}) {
  if (keyedPermits.length === 0) return null;
  const checkedCount = keyedPermits.filter(({ key }) => Boolean(checkedMap[key])).length;

  return (
    <div className="mt-3 space-y-2 border-t border-border-hairline pt-2.5">
      <div className="text-[11px] font-medium text-ink-secondary">
        Recaudos previos al despacho ({keyedPermits.length})
        {checkedCount > 0 ? ` — ${checkedCount} verificados` : ''}
      </div>
      <ul className="space-y-1.5">
        {keyedPermits.map(({ item: permit, key }) => {
          const checked = Boolean(checkedMap[key]);
          return (
            <li key={key}>
              <label className="flex cursor-pointer flex-col gap-1 rounded-lg border border-border-subtle bg-surface-panel px-2.5 py-2 text-xs transition-colors hover:bg-surface-hover sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                <span className="flex min-w-0 flex-1 items-start gap-2">
                  <input
                    type="checkbox"
                    name={key}
                    checked={checked}
                    onChange={(e) => onToggle(key, e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand"
                  />
                  <span className={`min-w-0 break-words leading-snug ${checked ? 'text-ink-subtle line-through' : 'font-medium text-ink-primary'}`}>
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
  );
}

export function LegalNoticeCard({ component, defaultCollapsed }: LegalNoticeCardProps) {
  const noticeKey = `${component.id}:${String(defaultCollapsed ?? '')}`;
  const [expandedOverride, setExpandedOverride] = useState<{ key: string; value: boolean } | null>(null);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const meta = resolveNoticeMeta(component, defaultCollapsed);
  const expanded =
    expandedOverride?.key === noticeKey ? expandedOverride.value : !meta.startsCollapsed;
  const Icon = meta.Icon;

  if (meta.startsCollapsed && !expanded) {
    return (
      <button
        type="button"
        aria-expanded={false}
        onClick={() => setExpandedOverride({ key: noticeKey, value: true })}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-panel px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate font-medium text-ink-primary">
          <Icon className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
          <span className="shrink-0 font-semibold text-accent-ink">{component.authority}</span>
          <span className="truncate">{meta.collapsedLabel}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
      </button>
    );
  }

  return (
    <section className={`tos-msg-in rounded-card border p-4 shadow-card ${meta.toneBorder}`}>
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
        {meta.startsCollapsed ? (
          <button
            type="button"
            aria-expanded={true}
            onClick={() => setExpandedOverride({ key: noticeKey, value: false })}
            aria-label="Contraer aviso normativo"
            className="cursor-pointer rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <RequiredPermitsSection
        keyedPermits={meta.keyedPermits}
        checkedMap={checkedMap}
        onToggle={(key, checked) => setCheckedMap((prev) => ({ ...prev, [key]: checked }))}
      />
    </section>
  );
}
