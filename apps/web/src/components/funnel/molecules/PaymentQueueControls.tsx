'use client';

import { CheckCircle2, ExternalLink, FileText, XCircle } from 'lucide-react';
import { FunnelButton } from '../atoms/FunnelButton';
import { FunnelInput } from '../atoms/FunnelField';

export function PaymentReceiptControl({
  receiptKey,
  hasStoredReceipt,
  openingReceipt,
  onOpenReceipt,
}: {
  receiptKey?: string | null;
  hasStoredReceipt: boolean;
  openingReceipt: boolean;
  onOpenReceipt: () => void;
}) {
  if (!receiptKey) return null;
  if (!hasStoredReceipt) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-accent-ink">
        <FileText className="w-3 h-3" />
        {receiptKey}
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={openingReceipt}
      onClick={onOpenReceipt}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-ink hover:underline cursor-pointer disabled:opacity-50"
    >
      <FileText className="w-3 h-3" />
      {openingReceipt ? 'Abriendo...' : 'Ver comprobante'}
      <ExternalLink className="w-2.5 h-2.5" />
    </button>
  );
}

export function PaymentQueueActions({
  rejectOpen,
  reason,
  isBusy,
  onChangeReason,
  onOpenReject,
  onCancelReject,
  onConfirmReject,
  onApprove,
}: {
  rejectOpen: boolean;
  reason: string;
  isBusy: boolean;
  onChangeReason: (val: string) => void;
  onOpenReject: () => void;
  onCancelReject: () => void;
  onConfirmReject: () => void;
  onApprove: () => void;
}) {
  if (rejectOpen) {
    return (
      <div className="flex flex-wrap items-end gap-2">
        <FunnelInput
          label="Motivo del rechazo"
          value={reason}
          onChange={(e) => onChangeReason(e.target.value)}
          placeholder="Ej. Referencia no localizada o monto incompleto"
          containerClassName="flex-1 min-w-[220px]"
        />
        <FunnelButton variant="danger" size="sm" isLoading={isBusy} onClick={onConfirmReject}>
          Confirmar rechazo
        </FunnelButton>
        <FunnelButton variant="outline" size="sm" onClick={onCancelReject}>
          Cancelar
        </FunnelButton>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <FunnelButton variant="outline" size="sm" disabled={isBusy} leftIcon={<XCircle className="w-3.5 h-3.5 text-rose-600" />} onClick={onOpenReject}>
        Rechazar
      </FunnelButton>
      <FunnelButton variant="primary" size="sm" isLoading={isBusy} leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={onApprove}>
        Aprobar y activar plan
      </FunnelButton>
    </div>
  );
}
