'use client';

import { BookOpen, Calculator, DollarSign, FileText, GitBranch, Globe, Scale, ShieldAlert } from 'lucide-react';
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

/** Subtle horizontal pills displaying the verified legal, tariff, rate, and file context used in a turn. */
export function ContextSourcePills({ sources }: { sources: readonly ContextSourcePill[] }) {
  if (sources.length === 0) return null;

  return (
    <div aria-label="Contexto y fuentes consultadas" className="flex flex-wrap items-center gap-1.5 pt-0.5">
      <span className="text-[10px] font-medium text-ink-subtle">Fuentes:</span>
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
    </div>
  );
}
