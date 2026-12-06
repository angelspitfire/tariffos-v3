'use client';

import { useRef, useState } from 'react';
import type { IncotermCode } from '@tariffos/shared-types';
import { FileSpreadsheet, Sparkles, UploadCloud } from 'lucide-react';

export interface ScannerDropzoneProps {
  incoterm: IncotermCode;
  isScanning: boolean;
  onIncotermChange: (next: IncotermCode) => void;
  onSelectFile: (file: File) => void;
  onLoadSample: () => void;
}

const INCOTERM_OPTIONS: readonly IncotermCode[] = ['CIF', 'FOB', 'EXW', 'CFR', 'DDP'];

export function ScannerDropzone({
  incoterm,
  isScanning,
  onIncotermChange,
  onSelectFile,
  onLoadSample,
}: ScannerDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  return (
    <section
      aria-label="Cargar catálogo o factura para auditoría local"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) onSelectFile(file);
      }}
      className={`rounded-3xl border-2 border-dashed p-6 sm:p-8 transition-colors ${
        isDragging
          ? 'border-accent-brand bg-accent-soft/40'
          : 'border-border-subtle bg-surface-panel'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx"
        className="sr-only"
        aria-label="Seleccionar archivo CSV o XLSX"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onSelectFile(file);
          e.target.value = '';
        }}
      />

      <div className="flex flex-col items-center text-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
          <UploadCloud className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1 max-w-xl">
          <h2 className="text-lg font-semibold text-ink-primary">
            Arrastra tu CSV, XLSX o exportación de Shopify
          </h2>
          <p className="text-sm text-ink-secondary">
            Detectamos partidas faltantes, formatos HS inválidos, origen ausente y costos en cero al instante.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-accent-brand px-5 text-sm font-semibold text-ink-on-accent hover:bg-accent-brand-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden transition-colors cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>{isScanning ? 'Auditando localmente...' : 'Seleccionar archivo (.csv / .xlsx)'}</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={onLoadSample}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border-strong bg-surface-muted px-4 text-sm font-medium text-ink-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden transition-colors cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            <span>Cargar muestra Shopify</span>
          </button>

          <label className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border-subtle bg-surface-app px-3.5 py-2 text-xs text-ink-secondary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-brand">
            <span>Incoterm</span>
            <select
              aria-label="Incoterm base"
              value={incoterm}
              onChange={(e) => onIncotermChange(e.target.value as IncotermCode)}
              className="rounded-md bg-surface-input px-1.5 py-0.5 text-base sm:text-xs font-semibold text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-hidden"
            >
              {INCOTERM_OPTIONS.map((code) => (
                <option key={code} value={code} className="bg-surface-panel text-ink-primary">
                  {code}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}
