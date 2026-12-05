'use client';

import { Lock, ShieldCheck } from 'lucide-react';

export function ScannerPrivacyBanner() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-3 text-xs sm:text-sm">
      <div className="flex items-center gap-2.5 text-ink-primary">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <span>
          <strong>Privacidad verificable:</strong> Procesado localmente en tu navegador —{' '}
          <strong className="text-emerald-700 dark:text-emerald-300">0 bytes subidos</strong>.
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>CSV · XLSX · Exportación estándar Shopify</span>
      </div>
    </div>
  );
}
