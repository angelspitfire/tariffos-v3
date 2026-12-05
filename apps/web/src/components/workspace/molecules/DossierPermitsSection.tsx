'use client';

import { ShieldAlert } from 'lucide-react';
import type { A2UIDossierComponent, NtmApplicability } from '@tariffos/shared-types';

const APPLICABILITY_META: Record<NtmApplicability, { label: string; tone: string }> = {
  prohibited: {
    label: 'Prohibido',
    tone: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  mandatory: {
    label: 'Obligatorio',
    tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  conditional_applies: {
    label: 'Condicional · Aplica',
    tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  conditional_exempt: {
    label: 'Exento por uso',
    tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  verify_with_broker: {
    label: 'Verificar',
    tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
};

export function DossierPermitsSection({ permits }: { permits: A2UIDossierComponent['permits'] }) {
  if (permits.length === 0) return null;

  return (
    <section className="border-l-2 border-l-amber-500/70 bg-amber-500/[0.04] px-5 py-3.5">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        Permisos y controles OGA ({permits.length})
      </h3>
      <ul className="mt-2 space-y-2">
        {permits.map((permit) => {
          const badge = permit.applicability ? APPLICABILITY_META[permit.applicability] : null;
          return (
            <li
              key={`${permit.code}-${permit.organism}`}
              className="rounded-lg bg-surface-muted/60 px-3 py-2 text-xs ring-1 ring-border-subtle"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-mono font-semibold text-ink-primary">{permit.code}</span>{' '}
                  <span className="text-ink-secondary">{permit.name}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {badge ? (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.tone}`}>
                      {badge.label}
                    </span>
                  ) : null}
                  <span className="text-[11px] font-medium text-ink-muted">{permit.organism}</span>
                </div>
              </div>
              {permit.preShipmentAction ? (
                <p className="mt-1 text-[11px] font-medium text-ink-primary">{permit.preShipmentAction}</p>
              ) : null}
              {permit.rationale ? (
                <p className="mt-0.5 text-[11px] text-ink-muted">{permit.rationale}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
