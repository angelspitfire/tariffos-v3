'use client';

import { useState } from 'react';
import { BadgePercent, Check, X } from 'lucide-react';
import type {
  FiscalOptimizationProposal,
  FiscalProposalKind,
  FiscalProposalStatus,
} from '@tariffos/shared-types';

const KIND_LABELS: Record<FiscalProposalKind, string> = {
  trade_agreement: 'Convenio Preferencial',
  exemption_decree: 'Decreto Exoneración',
  bk_bit_benefit: 'Beneficio BK / BIT',
};

export interface DossierFiscalProposalsSectionProps {
  proposals: FiscalOptimizationProposal[];
  onDecide?: (proposalId: string, decision: 'approved' | 'rejected') => void | boolean | Promise<void | boolean>;
}

export function DossierFiscalProposalsSection({
  proposals,
  onDecide,
}: DossierFiscalProposalsSectionProps) {
  const [decisions, setDecisions] = useState<Record<string, FiscalProposalStatus>>({});
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});

  if (proposals.length === 0) return null;

  const handleDecision = async (id: string, status: 'approved' | 'rejected') => {
    if (pendingIds[id]) return;
    setPendingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const result = await onDecide?.(id, status);
      if (result === false) return;
      setDecisions((prev) => ({ ...prev, [id]: status }));
    } catch {
      // Keep proposal pending if persistence fails so the user can retry.
    } finally {
      setPendingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  return (
    <section className="border-l-2 border-l-emerald-500/70 bg-emerald-500/[0.04] px-5 py-3.5">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
        <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" />
        Convenios y exoneraciones ({proposals.length})
      </h3>
      <ul className="mt-2 space-y-2">
        {proposals.map((proposal) => {
          const status = decisions[proposal.id] ?? proposal.status;
          return (
            <li
              key={proposal.id}
              className="rounded-lg bg-surface-muted/60 px-3 py-2.5 text-xs ring-1 ring-border-subtle"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {KIND_LABELS[proposal.kind]}
                  </span>{' '}
                  <span className="font-semibold text-ink-primary">{proposal.title}</span>
                </div>
                {typeof proposal.potentialAdValoremPercent === 'number' ? (
                  <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Ad Valorem potencial: {proposal.potentialAdValoremPercent}%
                  </span>
                ) : null}
              </div>

              <p className="mt-1 text-[11px] text-ink-secondary">{proposal.rationale}</p>
              <p className="mt-1 text-[11px] font-medium text-ink-primary">
                Recaudo requerido: {proposal.requiredDocument}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                {status === 'approved' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Aprobada por despachante
                  </span>
                ) : status === 'rejected' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Descartada
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(pendingIds[proposal.id])}
                      onClick={() => void handleDecision(proposal.id, 'approved')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Aprobar propuesta
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(pendingIds[proposal.id])}
                      onClick={() => void handleDecision(proposal.id, 'rejected')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-surface-panel px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Descartar
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
