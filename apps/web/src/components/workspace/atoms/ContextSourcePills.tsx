'use client';

import { useState } from 'react';
import { BookOpen, Calculator, ChevronDown, ChevronUp, DollarSign, FileText, GitBranch, Globe, Scale, ShieldAlert } from 'lucide-react';
import type { ContextSourceKind, ContextSourcePill } from '@/lib/workspace/context-sources';

const ICON_BY_KIND: Record<ContextSourceKind, typeof BookOpen> = {
  tariff: BookOpen,
  legal: Scale,
  permit: ShieldAlert,
  bcv: DollarSign,
  web: Globe,
  calculator: Calculator,
  attachment: FileText,
  rgi: GitBranch,
};

function SourcePillList({ sources }: { sources: readonly ContextSourcePill[] }) {
  return (
    <>
      {sources.map((source) => {
        const Icon = ICON_BY_KIND[source.kind];
        return (
          <span
            key={source.id}
            className="inline-flex max-w-48 items-center gap-1 rounded-full border border-border-hairline bg-surface-muted/70 px-2 py-0.5 text-[10px] font-medium text-ink-secondary"
          >
            <Icon className="h-2.5 w-2.5 shrink-0 text-accent-ink" aria-hidden="true" />
            <span className="truncate">{source.label}</span>
          </span>
        );
      })}
    </>
  );
}

/** Subtle horizontal pills displaying the consulted legal, tariff, rate, and file context used in a turn. */
export function ContextSourcePills({ sources }: { sources: readonly ContextSourcePill[] }) {
  const [expanded, setExpanded] = useState(false);

  if (sources.length === 0) return null;

  if (sources.length <= 2) {
    return (
      <div aria-label="Contexto y fuentes consultadas" className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span className="text-[10px] font-medium text-ink-subtle">Fuentes:</span>
        <SourcePillList sources={sources} />
      </div>
    );
  }

  return (
    <div aria-label="Contexto y fuentes consultadas" className="space-y-1.5 pt-0.5">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-hairline bg-surface-muted/70 px-2.5 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <BookOpen className="h-2.5 w-2.5 shrink-0 text-accent-ink" aria-hidden="true" />
        <span>{sources.length} fuentes consultadas</span>
        {expanded ? <ChevronUp className="h-2.5 w-2.5 shrink-0 text-ink-muted" aria-hidden="true" /> : <ChevronDown className="h-2.5 w-2.5 shrink-0 text-ink-muted" aria-hidden="true" />}
      </button>
      {expanded ? (
        <div className="tos-disclosure-in flex flex-wrap items-center gap-1.5">
          <SourcePillList sources={sources} />
        </div>
      ) : null}
    </div>
  );
}
