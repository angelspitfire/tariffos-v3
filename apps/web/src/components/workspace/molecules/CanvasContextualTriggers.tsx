'use client';

import { Bell, Calculator, GitCompareArrows } from 'lucide-react';
import type { CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';

const CONTEXTUAL_TRIGGER_META: ReadonlyArray<{
  kind: 'calculator' | 'rgi_comparator' | 'regulatory_diff';
  label: string;
  Icon: typeof Calculator;
}> = [
  { kind: 'calculator', label: '+ CIF', Icon: Calculator },
  { kind: 'rgi_comparator', label: '+ Comparar', Icon: GitCompareArrows },
  { kind: 'regulatory_diff', label: '+ Normativa', Icon: Bell },
];

export interface CanvasContextualTriggersProps {
  availableKinds?: readonly CanvasArtifactKind[];
  openKinds: ReadonlySet<CanvasArtifactKind>;
  onOpenKind?: (kind: CanvasArtifactKind) => void;
}

export function CanvasContextualTriggers({
  availableKinds = [],
  openKinds,
  onOpenKind,
}: CanvasContextualTriggersProps) {
  if (!onOpenKind || availableKinds.length === 0) return null;
  const availableSet = new Set(availableKinds);
  const triggers = CONTEXTUAL_TRIGGER_META.filter(
    (item) => availableSet.has(item.kind) && !openKinds.has(item.kind),
  );
  if (triggers.length === 0) return null;

  return (
    <div className="hidden shrink-0 items-center gap-1 md:flex" role="group" aria-label="Accesos contextuales">
      {triggers.map(({ kind, label, Icon }) => (
        <button
          key={kind}
          type="button"
          onClick={() => onOpenKind(kind)}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-muted/70 px-2 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
