'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminPlanRecord } from '@tariffos/shared-types';
import { Plus } from 'lucide-react';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';
import { adminFetchJson } from '@/lib/admin/admin-fetch';
import { AdminPlanCard } from '../molecules/AdminPlanCard';
import { PlanFormModal } from '../molecules/PlanFormModal';

type PlanFilterTab = 'active' | 'archived' | 'all';

export function PlansManagerPanel() {
  const [plans, setPlans] = useState<AdminPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modalPlan, setModalPlan] = useState<AdminPlanRecord | null | 'new'>(null);
  const [filterTab, setFilterTab] = useState<PlanFilterTab>('active');

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const json = await adminFetchJson<{ plans?: AdminPlanRecord[] }>('/api/admin/plans');
      setPlans(json.plans ?? []);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo cargar el catálogo de planes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const patchPlan = async (planId: string, body: Record<string, unknown>, fallbackMsg: string) => {
    setErrorMessage(null);
    try {
      await adminFetchJson(`/api/admin/plans/${planId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      await loadPlans();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  const activeCount = plans.filter((p) => !p.isArchived).length;
  const archivedCount = plans.filter((p) => p.isArchived).length;
  const filteredPlans = plans.filter((p) => {
    if (filterTab === 'active') return !p.isArchived;
    if (filterTab === 'archived') return p.isArchived;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink-primary">Gestión de Planes SaaS</h1>
          <p className="text-xs text-ink-muted">
            Publica u oculta planes al público general, ajusta cupos globales y administra tarifas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalPlan('new')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-brand-hover cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Crear plan
        </button>
      </div>

      <div className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 text-xs">
        {(
          [
            { id: 'active', label: `Activos (${activeCount})` },
            { id: 'archived', label: `Archivados (${archivedCount})` },
            { id: 'all', label: `Todos (${plans.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              filterTab === tab.id
                ? 'bg-surface-panel text-ink-primary shadow-xs'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage ? (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
          {errorMessage}
        </div>
      ) : null}

      {loading ? (
        <FunnelCard padding="p-6" className="text-xs text-ink-muted">
          Cargando catálogo de planes...
        </FunnelCard>
      ) : filteredPlans.length === 0 ? (
        <FunnelCard padding="p-6" className="text-xs text-ink-muted">
          No hay planes en esta vista.
        </FunnelCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPlans.map((plan) => (
            <AdminPlanCard
              key={plan.id}
              plan={plan}
              onEdit={setModalPlan}
              onTogglePublic={(p) =>
                void patchPlan(p.id, { isPublic: !p.isPublic }, 'No se pudo cambiar la visibilidad del plan.')
              }
              onToggleArchive={(p) =>
                void patchPlan(p.id, { isArchived: !p.isArchived }, 'No se pudo actualizar el estado del plan.')
              }
            />
          ))}
        </div>
      )}

      {modalPlan !== null && (
        <PlanFormModal
          initial={modalPlan === 'new' ? null : modalPlan}
          onClose={() => setModalPlan(null)}
          onSaved={() => {
            setModalPlan(null);
            void loadPlans();
          }}
        />
      )}
    </div>
  );
}
