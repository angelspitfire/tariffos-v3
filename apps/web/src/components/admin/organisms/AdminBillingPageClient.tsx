'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminPlanRecord, AdminTenantSummary } from '@tariffos/shared-types';
import { Plus } from 'lucide-react';
import { adminFetchJson } from '@/lib/admin/admin-fetch';
import { createAdminBillingClient } from '@/lib/admin/admin-billing-client';
import { RecordManualPaymentModal } from '../molecules/RecordManualPaymentModal';
import { AdminBillingQueue } from './AdminBillingQueue';

export function AdminBillingPageClient() {
  const [modalOpen, setModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tenants, setTenants] = useState<AdminTenantSummary[]>([]);
  const [plans, setPlans] = useState<AdminPlanRecord[]>([]);

  const billingClient = useMemo(() => createAdminBillingClient(), []);

  const loadMeta = useCallback(async () => {
    try {
      const [tJson, pJson] = await Promise.all([
        adminFetchJson<{ tenants?: AdminTenantSummary[] }>('/api/admin/tenants'),
        adminFetchJson<{ plans?: AdminPlanRecord[] }>('/api/admin/plans'),
      ]);
      setTenants(tJson.tenants ?? []);
      setPlans(pJson.plans ?? []);
    } catch {
      // Meta modal lists are optional when billing page loads without admin metadata.
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-brand-hover cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Registrar pago manual
        </button>
      </div>

      <AdminBillingQueue key={refreshKey} billingPort={billingClient} />

      {modalOpen && (
        <RecordManualPaymentModal
          tenants={tenants}
          plans={plans}
          onClose={() => setModalOpen(false)}
          onRecorded={() => {
            setModalOpen(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
