'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Clock, Search } from 'lucide-react';
import type { ManualPaymentRecord, ManualPaymentStatus } from '@tariffos/shared-types';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';
import { PaymentQueueCard } from '@/components/funnel/molecules/PaymentQueueCard';
import {
  createAdminBillingClient,
  type AdminBillingPort,
} from '@/lib/admin/admin-billing-client';

export interface AdminBillingQueueProps {
  billingPort?: AdminBillingPort;
  headerAction?: ReactNode;
}

export function AdminBillingQueue({ billingPort, headerAction }: AdminBillingQueueProps) {
  const port = useMemo(
    () => billingPort ?? createAdminBillingClient(),
    [billingPort],
  );
  const [items, setItems] = useState<ManualPaymentRecord[]>([]);
  const [filter, setFilter] = useState<ManualPaymentStatus>('pending_verification');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      setErrorMessage(null);
      const list = await port.listPayments();
      setItems(list);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo cargar la cola de pagos.');
    }
  }, [port]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const counts = useMemo(() => {
    const pending = items.filter((i) => i.status === 'pending_verification');
    const verified = items.filter((i) => i.status === 'verified');
    const rejected = items.filter((i) => i.status === 'rejected');
    const pendingAmount = pending.reduce((acc, i) => acc + i.amount, 0);
    return {
      pending: pending.length,
      verified: verified.length,
      rejected: rejected.length,
      pendingAmount,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (i.status !== filter) return false;
      if (!q) return true;
      return (
        i.referenceCode.toLowerCase().includes(q) ||
        i.userEmail.toLowerCase().includes(q) ||
        (i.companyName ?? '').toLowerCase().includes(q)
      );
    });
  }, [filter, items, query]);

  const handleApprove = async (paymentId: string) => {
    setBusyId(paymentId);
    setErrorMessage(null);
    try {
      const updated = await port.approvePayment(paymentId);
      setItems((prev) =>
        prev.map((row) => (row.paymentId === updated.paymentId ? updated : row)),
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo aprobar el pago.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (paymentId: string, reason: string) => {
    setBusyId(paymentId);
    setErrorMessage(null);
    try {
      const updated = await port.rejectPayment(paymentId, reason);
      setItems((prev) =>
        prev.map((row) => (row.paymentId === updated.paymentId ? updated : row)),
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo rechazar el pago.');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: ReadonlyArray<{ id: ManualPaymentStatus; label: string }> = [
    { id: 'pending_verification', label: `Pendientes (${counts.pending})` },
    { id: 'verified', label: `Verificados (${counts.verified})` },
    { id: 'rejected', label: `Rechazados (${counts.rejected})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink-primary">
            Cola de verificación de pagos manuales
          </h1>
          <p className="text-xs text-ink-muted">
            Revisa comprobantes reportados por clientes y activa sus planes al instante.
          </p>
        </div>
        {headerAction}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="font-semibold underline cursor-pointer">
            Cerrar
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <FunnelCard padding="p-3.5">
          <div className="text-[11px] text-ink-muted">Pendientes</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">{counts.pending}</div>
        </FunnelCard>
        <FunnelCard padding="p-3.5">
          <div className="text-[11px] text-ink-muted">Monto pendiente</div>
          <div className="text-xl font-bold font-mono tabular-nums text-ink-primary mt-0.5">${counts.pendingAmount.toLocaleString('en-US')}</div>
        </FunnelCard>
        <FunnelCard padding="p-3.5">
          <div className="text-[11px] text-ink-muted">Verificados</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">{counts.verified}</div>
        </FunnelCard>
        <FunnelCard padding="p-3.5">
          <div className="text-[11px] text-ink-muted">Rechazados</div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">{counts.rejected}</div>
        </FunnelCard>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filtrar solicitudes de pago" className="inline-flex flex-wrap items-center gap-1 p-1 bg-surface-subtle rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id} type="button" role="tab" aria-selected={filter === tab.id} onClick={() => setFilter(tab.id)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filter === tab.id ? 'bg-surface-panel text-ink-primary shadow-xs' : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px] flex-1 sm:max-w-xs text-xs">
          <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por empresa, correo o referencia..."
            aria-label="Buscar pagos"
            className="w-full rounded-lg border border-border-strong bg-surface-input pl-8 pr-3 py-1.5 text-ink-primary"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <FunnelCard padding="p-8" className="text-center space-y-2">
          <Clock className="w-6 h-6 text-ink-subtle mx-auto" />
          <div className="text-sm font-semibold text-ink-primary">Sin pagos en esta vista</div>
          <p className="text-xs text-ink-muted">Cuando un cliente reporte un pago manual en /activate-plan aparecerá aquí.</p>
        </FunnelCard>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <PaymentQueueCard
              key={item.paymentId}
              item={item}
              isBusy={busyId === item.paymentId}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          ))}
        </div>
      )}
    </div>
  );
}
