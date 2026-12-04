'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AdminLeadRecord, LeadStatus } from '@tariffos/shared-types';
import { ArrowRight, Search } from 'lucide-react';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';
import { CopyTextButton } from '../atoms/CopyTextButton';
import { LeadStatusBadge } from '../atoms/LeadStatusBadge';

export function LeadsInboxPanel() {
  const [leads, setLeads] = useState<AdminLeadRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('status');
    if (initial) setStatusFilter(initial);
  }, []);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set('q', debouncedQuery);
      const res = await fetch(`/api/admin/leads?${params.toString()}`);
      if (res.ok) {
        const json = (await res.json()) as { leads?: AdminLeadRecord[] };
        setLeads(json.leads ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const counts = useMemo(() => {
    const map: Record<LeadStatus, number> = { PENDING: 0, CONTACTED: 0, CONVERTED: 0, DISCARDED: 0 };
    for (const l of leads) map[l.status] = (map[l.status] ?? 0) + 1;
    return map;
  }, [leads]);

  const filteredLeads = useMemo(
    () => (statusFilter ? leads.filter((l) => l.status === statusFilter) : leads),
    [leads, statusFilter],
  );

  const updateStatus = async (leadId: string, status: LeadStatus) => {
    const res = await fetch(`/api/admin/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const json = (await res.json()) as { lead?: AdminLeadRecord };
      if (json.lead) {
        setLeads((prev) => prev.map((l) => (l.id === leadId ? json.lead! : l)));
      }
    }
  };

  const tabs: ReadonlyArray<{ id: string; label: string }> = [
    { id: '', label: `Todos (${leads.length})` },
    { id: 'PENDING', label: `Pendientes (${counts.PENDING})` },
    { id: 'CONTACTED', label: `Contactados (${counts.CONTACTED})` },
    { id: 'CONVERTED', label: `Convertidos (${counts.CONVERTED})` },
    { id: 'DISCARDED', label: `Descartados (${counts.DISCARDED})` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-ink-primary">Bandeja de Leads</h1>
        <p className="text-xs text-ink-muted">
          Prospectos capturados desde la landing. Conviértelos en tenants con onboarding asistido en 1 clic.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div role="tablist" aria-label="Filtrar leads por estado" className="inline-flex flex-wrap items-center gap-1 p-1 bg-surface-subtle rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id || 'ALL'}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                statusFilter === tab.id ? 'bg-surface-panel text-ink-primary shadow-xs' : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[220px] sm:max-w-xs">
          <label htmlFor="admin-leads-search" className="sr-only">
            Buscar leads
          </label>
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            id="admin-leads-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por correo, nombre o empresa..."
            className="w-full rounded-lg border border-border-strong bg-surface-input pl-8 pr-3 py-1.5 text-ink-primary"
          />
        </div>
      </div>

      {loading ? (
        <FunnelCard padding="p-6" className="text-xs text-ink-muted">
          Cargando leads...
        </FunnelCard>
      ) : filteredLeads.length === 0 ? (
        <FunnelCard padding="p-6" className="text-xs text-ink-muted text-center">
          No hay leads que coincidan con el filtro actual.
        </FunnelCard>
      ) : (
        <div className="space-y-2.5">
          {filteredLeads.map((lead) => {
            const onboardHref = `/admin/onboarding?leadId=${encodeURIComponent(lead.id)}&email=${encodeURIComponent(lead.email)}&company=${encodeURIComponent(lead.company ?? '')}&name=${encodeURIComponent(lead.name ?? '')}&country=${encodeURIComponent(lead.country)}`;
            return (
              <FunnelCard key={lead.id} padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-ink-primary">
                      {lead.company ?? lead.name ?? lead.email}
                    </span>
                    <LeadStatusBadge status={lead.status} />
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle text-ink-muted">
                      {lead.country}
                    </span>
                  </div>
                  <div className="text-xs text-ink-secondary flex items-center gap-1 flex-wrap">
                    <span>{lead.email}</span>
                    <CopyTextButton value={lead.email} label="Copiar correo" />
                    {lead.name ? <span>· {lead.name}</span> : null}
                    {lead.phone ? <span>· {lead.phone}</span> : null}
                    {lead.volume ? <span>· Vol: {lead.volume}</span> : null}
                  </div>
                  {lead.notes && <p className="text-[11px] text-ink-muted">{lead.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {lead.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(lead.id, 'CONTACTED')}
                      className="px-2.5 py-1.5 rounded-lg border border-border-strong text-ink-primary hover:bg-surface-hover cursor-pointer"
                    >
                      Marcar contactado
                    </button>
                  )}
                  {lead.status !== 'DISCARDED' && lead.status !== 'CONVERTED' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(lead.id, 'DISCARDED')}
                      className="px-2.5 py-1.5 rounded-lg border border-border-strong text-ink-muted hover:bg-surface-hover cursor-pointer"
                    >
                      Descartar
                    </button>
                  )}
                  {lead.status !== 'CONVERTED' && (
                    <Link
                      href={onboardHref}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-brand text-white font-semibold hover:bg-accent-brand-hover"
                    >
                      Convertir a Onboarding
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </FunnelCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
