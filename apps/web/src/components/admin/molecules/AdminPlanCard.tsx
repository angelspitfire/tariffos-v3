'use client';

import { useState } from 'react';
import type { AdminPlanRecord } from '@tariffos/shared-types';
import { Archive, Check, Edit3, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';

export interface AdminPlanCardProps {
  plan: AdminPlanRecord;
  onEdit: (plan: AdminPlanRecord) => void;
  onTogglePublic: (plan: AdminPlanRecord) => void;
  onToggleArchive: (plan: AdminPlanRecord) => void;
}

export function AdminPlanCard({
  plan,
  onEdit,
  onTogglePublic,
  onToggleArchive,
}: AdminPlanCardProps) {
  const [confirmArchive, setConfirmArchive] = useState(false);

  const displayedPrice = plan.annualOnly ? plan.annualPriceUsd : plan.basePrice;
  const priceLabel = displayedPrice === 0 ? 'Gratis' : `$${displayedPrice.toLocaleString('en-US')}`;
  const cycleLabel = displayedPrice === 0 ? '' : plan.annualOnly ? '/ año' : '/ mes';

  const seatPct =
    plan.maxTrialSeats && plan.maxTrialSeats > 0
      ? Math.min(100, Math.round((plan.tenantCount / plan.maxTrialSeats) * 100))
      : null;

  return (
    <FunnelCard
      padding="p-4"
      className={`flex flex-col justify-between gap-3.5 transition-colors ${
        plan.isArchived ? 'opacity-70 border-dashed' : 'hover:border-border-strong'
      }`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary truncate">{plan.displayName}</h3>
            <p className="text-[11px] font-mono text-ink-subtle truncate">{plan.name}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePublic(plan)}
              title={plan.isPublic ? 'Ocultar del público' : 'Publicar al público'}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                plan.isPublic
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'bg-surface-subtle text-ink-muted border-border-subtle hover:text-ink-primary'
              }`}
            >
              {plan.isPublic ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              {plan.isPublic ? 'Público' : 'Privado'}
            </button>
            {plan.isArchived ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                Archivado
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
          <span className="text-2xl font-extrabold tracking-tight text-ink-primary">{priceLabel}</span>
          {cycleLabel ? <span className="text-xs text-ink-muted">{cycleLabel}</span> : null}
        </div>

        {plan.description ? (
          <p className="text-xs text-ink-muted line-clamp-2 leading-relaxed">{plan.description}</p>
        ) : null}

        <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-muted/50 border border-border-hairline px-3 py-2 text-[11px]">
          <div>
            <div className="text-ink-subtle">Clasif.</div>
            <div className="font-mono font-semibold text-ink-primary tabular-nums">
              {plan.classificationLimit.toLocaleString('en-US')}
            </div>
          </div>
          <div>
            <div className="text-ink-subtle">Usuarios</div>
            <div className="font-mono font-semibold text-ink-primary tabular-nums">{plan.maxUsers}</div>
          </div>
          <div>
            <div className="text-ink-subtle">Tenants</div>
            <div className="font-mono font-semibold text-ink-primary tabular-nums">{plan.tenantCount}</div>
          </div>
        </div>

        {plan.maxTrialSeats ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-ink-muted">Cupos globales</span>
              <span className="font-mono font-semibold text-ink-primary tabular-nums">
                {plan.tenantCount}/{plan.maxTrialSeats} cupos
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full rounded-full bg-accent-brand transition-all"
                style={{ width: `${seatPct ?? 0}%` }}
              />
            </div>
          </div>
        ) : null}

        {plan.features.length > 0 ? (
          <ul className="space-y-1 text-[11px] text-ink-secondary">
            {plan.features.slice(0, 2).map((feat) => (
              <li key={feat} className="flex items-start gap-1.5 leading-snug">
                <Check className="w-3 h-3 text-accent-ink shrink-0 mt-0.5" aria-hidden="true" />
                <span className="truncate">{feat}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border-hairline text-xs">
        {plan.isArchived ? (
          <button
            type="button"
            onClick={() => onToggleArchive(plan)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-500/20 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar
          </button>
        ) : confirmArchive ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setConfirmArchive(false);
                onToggleArchive(plan);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setConfirmArchive(false)}
              className="px-2 py-1 rounded-lg border border-border-subtle text-[11px] text-ink-muted hover:text-ink-primary cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle text-ink-muted hover:text-rose-600 hover:border-rose-300 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            Archivar
          </button>
        )}

        <button
          type="button"
          onClick={() => onEdit(plan)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-subtle text-ink-primary font-semibold hover:bg-surface-hover cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Editar
        </button>
      </div>
    </FunnelCard>
  );
}
