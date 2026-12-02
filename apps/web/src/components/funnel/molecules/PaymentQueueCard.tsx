'use client';

import { useState } from 'react';
import type { ManualPaymentRecord } from '@tariffos/shared-types';
import { MANUAL_PAYMENT_METHOD_OPTIONS } from '@/lib/funnel/billing-port';
import { FunnelBadge } from '../atoms/FunnelBadge';
import { FunnelCard } from '../atoms/FunnelCard';
import { PaymentQueueActions, PaymentReceiptControl } from './PaymentQueueControls';

export interface PaymentQueueCardProps {
  item: ManualPaymentRecord;
  isBusy: boolean;
  onApprove: (paymentId: string) => Promise<void>;
  onReject: (paymentId: string, reason: string) => Promise<void>;
}

const STATUS_META = {
  verified: { variant: 'success', label: 'Verificado y activo' },
  rejected: { variant: 'danger', label: 'Rechazado' },
  pending_verification: { variant: 'warning', label: 'Pendiente' },
} as const;

function resolveQueueMeta(item: ManualPaymentRecord) {
  const statusBadge = STATUS_META[item.status] ?? STATUS_META.pending_verification;
  const methodLabel = MANUAL_PAYMENT_METHOD_OPTIONS.find((m) => m.id === item.method)?.label ?? item.method;
  return {
    statusBadge,
    methodLabel,
    cycleLabel: item.billingCycle === 'annual' ? 'Anual' : 'Mensual',
    companyLabel: item.companyName || 'Operador independiente',
    hasStoredReceipt: Boolean(item.receiptStorageKey?.includes('/')),
    isPending: item.status === 'pending_verification',
    rejectionText:
      item.status === 'rejected' && item.rejectionReason ? `Motivo de rechazo: ${item.rejectionReason}` : null,
  };
}

export function PaymentQueueCard({ item, isBusy, onApprove, onReject }: PaymentQueueCardProps) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [openingReceipt, setOpeningReceipt] = useState(false);
  const meta = resolveQueueMeta(item);

  const handleOpenReceipt = async () => {
    if (!item.receiptStorageKey) return;
    setOpeningReceipt(true);
    try {
      const res = await fetch(`/api/admin/billing/receipts?key=${encodeURIComponent(item.receiptStorageKey)}`);
      if (!res.ok) return;
      const json = (await res.json()) as { signedUrl?: string };
      if (json.signedUrl) window.open(json.signedUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setOpeningReceipt(false);
    }
  };

  const handleConfirmReject = async () => {
    await onReject(item.paymentId, reason);
    setRejectOpen(false);
    setReason('');
  };

  return (
    <FunnelCard padding="p-4" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-ink-primary">#{item.paymentId}</span>
            <FunnelBadge variant={meta.statusBadge.variant}>{meta.statusBadge.label}</FunnelBadge>
            <span className="text-xs font-semibold text-accent-ink">Plan {item.planName} ({meta.cycleLabel})</span>
          </div>
          <div className="text-xs text-ink-primary font-medium">
            {meta.companyLabel} <span className="text-ink-muted font-normal">· {item.userEmail}</span>
          </div>
          <div className="text-[11px] text-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Medio: {meta.methodLabel}</span>
            <span>Ref: <strong className="font-mono text-ink-primary">{item.referenceCode}</strong></span>
            <span>Fecha pago: {item.paidAt}</span>
          </div>
          {item.notes ? <p className="text-[11px] text-ink-secondary italic">“{item.notes}”</p> : null}
          {meta.rejectionText ? <p className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">{meta.rejectionText}</p> : null}
        </div>
        <div className="text-right shrink-0 space-y-1.5">
          <div className="font-mono text-base font-bold text-ink-primary tabular-nums">${item.amount.toLocaleString('en-US')} {item.currency}</div>
          <PaymentReceiptControl
            receiptKey={item.receiptStorageKey}
            hasStoredReceipt={meta.hasStoredReceipt}
            openingReceipt={openingReceipt}
            onOpenReceipt={() => void handleOpenReceipt()}
          />
        </div>
      </div>
      {meta.isPending ? (
        <div className="pt-2.5 border-t border-border-hairline space-y-2.5">
          <PaymentQueueActions
            rejectOpen={rejectOpen}
            reason={reason}
            isBusy={isBusy}
            onChangeReason={setReason}
            onOpenReject={() => setRejectOpen(true)}
            onCancelReject={() => { setRejectOpen(false); setReason(''); }}
            onConfirmReject={() => void handleConfirmReject()}
            onApprove={() => void onApprove(item.paymentId)}
          />
        </div>
      ) : null}
    </FunnelCard>
  );
}
