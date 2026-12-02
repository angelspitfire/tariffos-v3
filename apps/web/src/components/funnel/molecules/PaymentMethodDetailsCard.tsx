'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import type { ManualPaymentMethod } from '@tariffos/shared-types';
import {
  buildWhatsAppSupportUrl,
  resolvePaymentCoordinates,
  SUPPORT_EMAIL,
} from '@/lib/funnel/payment-methods';

export interface PaymentMethodDetailsCardProps {
  method: ManualPaymentMethod;
  planName: string;
  expectedUsd: number;
  bcvRate?: number | null;
  bcvDate?: string | null;
  bcvLoading?: boolean;
  onRefreshBcv?: () => void;
}

function buildPaymentDetailsViewModel(props: PaymentMethodDetailsCardProps) {
  const info = resolvePaymentCoordinates(props.method);
  const whatsAppUrl = buildWhatsAppSupportUrl(
    `Hola equipo TariffOS, quiero coordinar mi pago para activar ${props.planName} ($${props.expectedUsd} USD).`,
  );
  const hasBcvRate = Boolean(props.bcvRate && props.bcvRate > 0);
  const vesEquivalent =
    info.isVesMethod && hasBcvRate
      ? Number((props.expectedUsd * (props.bcvRate ?? 0)).toFixed(2))
      : null;

  return {
    info,
    whatsAppUrl,
    vesEquivalent,
    bcvRateText: hasBcvRate ? (props.bcvRate ?? 0).toFixed(2) : '',
    bcvDateText: props.bcvDate ?? 'hoy',
    mailHref: `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Activación ${props.planName}`)}`,
  };
}

function BcvRateStrip({
  vesEquivalent,
  bcvDateText,
  bcvRateText,
  bcvLoading,
  onRefreshBcv,
}: {
  vesEquivalent: number | null;
  bcvDateText: string;
  bcvRateText: string;
  bcvLoading: boolean;
  onRefreshBcv?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-hairline text-[11px]">
      <span className="text-ink-secondary">
        {vesEquivalent ? (
          <>
            Tasa BCV ({bcvDateText}): <strong className="font-mono text-ink-primary">Bs. {bcvRateText}</strong>
            {' · '}Monto exacto:{' '}
            <strong className="font-mono text-accent-ink tabular-nums">
              Bs. {vesEquivalent.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </>
        ) : (
          'Consultando tasa oficial BCV del día...'
        )}
      </span>
      {onRefreshBcv ? (
        <button
          type="button"
          disabled={bcvLoading}
          onClick={onRefreshBcv}
          className="inline-flex items-center gap-1 font-medium text-accent-ink hover:underline cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${bcvLoading ? 'animate-spin' : ''}`} />
          Actualizar BCV
        </button>
      ) : null}
    </div>
  );
}

export function PaymentMethodDetailsCard(props: PaymentMethodDetailsCardProps) {
  const [copied, setCopied] = useState(false);
  const vm = buildPaymentDetailsViewModel(props);

  const handleCopy = async () => {
    if (!vm.info.coordinates || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(vm.info.coordinates).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-xl border border-accent-border bg-accent-soft/45 p-3.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-ink-primary">{vm.info.title}</span>
        {vm.info.coordinates ? (
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border-subtle bg-surface-panel text-[11px] font-medium text-ink-primary hover:bg-surface-hover cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copiado' : 'Copiar datos'}
          </button>
        ) : null}
      </div>

      {vm.info.coordinates ? (
        <p className="font-mono text-[11px] text-ink-primary whitespace-pre-line bg-surface-panel/80 rounded-lg px-2.5 py-2 border border-border-hairline">
          {vm.info.coordinates}
        </p>
      ) : (
        <p className="text-[11px] text-ink-secondary leading-relaxed">{vm.info.fallbackHint}</p>
      )}

      {vm.info.isVesMethod ? (
        <BcvRateStrip
          vesEquivalent={vm.vesEquivalent}
          bcvDateText={vm.bcvDateText}
          bcvRateText={vm.bcvRateText}
          bcvLoading={Boolean(props.bcvLoading)}
          onRefreshBcv={props.onRefreshBcv}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
        {vm.whatsAppUrl ? (
          <a
            href={vm.whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-accent-ink hover:underline"
          >
            Confirmar por WhatsApp
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : null}
        <a href={vm.mailHref} className="text-ink-muted hover:text-ink-primary hover:underline">
          {SUPPORT_EMAIL}
        </a>
      </div>
    </div>
  );
}
