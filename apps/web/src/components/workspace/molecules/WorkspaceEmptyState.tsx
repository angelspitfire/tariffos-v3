'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, FileSpreadsheet, Scale, UploadCloud } from 'lucide-react';
import {
  SAMPLE_BATCH_DOCUMENTS,
  SAMPLE_MERCHANDISE,
  type SampleBatchDocument,
  type SampleMerchandise,
} from '@/lib/workspace/jurisdictions';
import { HaforisSealAvatar } from '../atoms/HaforisSealAvatar';
import { EmptyStateQueueStrip, type EmptyStateQueueConfig } from './EmptyStateQueueStrip';

export interface WorkspaceEmptyStateProps {
  emptyQueue?: EmptyStateQueueConfig;
  onFocusComposer: () => void;
  onTriggerUpload: () => void;
  onRunSample: (sample: SampleMerchandise) => void;
  onRunBatchSample: (batch: SampleBatchDocument) => void;
}

const WORKFLOW_CARD =
  'tos-rise tos-card-lift group cursor-pointer space-y-1.5 rounded-surface border border-border-subtle bg-surface-panel p-3 text-left motion-safe:active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

const QUICK_CHIP =
  'tos-tactile inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1 text-xs text-ink-secondary motion-safe:hover:-translate-y-px hover:border-accent-brand hover:text-accent-ink hover:shadow-xs focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export function WorkspaceEmptyState({
  emptyQueue,
  onFocusComposer,
  onTriggerUpload,
  onRunSample,
  onRunBatchSample,
}: WorkspaceEmptyStateProps) {
  const firstBatch = SAMPLE_BATCH_DOCUMENTS[0];
  const [pasteShortcut, setPasteShortcut] = useState('Ctrl\u00A0V');
  const [focusShortcut, setFocusShortcut] = useState('Ctrl\u00A0K');

  useEffect(() => {
    const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    setPasteShortcut(isApple ? '⌘\u00A0V' : 'Ctrl\u00A0V');
    setFocusShortcut(isApple ? '⌘\u00A0K' : 'Ctrl\u00A0K');
  }, []);

  return (
    <div className="mx-auto my-auto flex max-w-2xl flex-col justify-center space-y-5 py-3">
      <div className="space-y-2 text-center">
        <div className="flex justify-center">
          <HaforisSealAvatar state="idle" size="lg" />
        </div>
        <h1 className="mx-auto text-2xl font-medium tracking-[-0.03em] text-ink-primary [text-wrap:balance] sm:text-3xl">
          ¿Qué mercancía clasificamos hoy?
        </h1>
        <p className="mx-auto max-w-lg text-xs leading-relaxed text-ink-secondary sm:text-sm">
          Consulta normativa aduanera, describe un producto o arrastra facturas y fichas aquí.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button type="button" onClick={onFocusComposer} className={`${WORKFLOW_CARD} tos-stagger-1`}>
          <div className="flex items-center justify-between gap-2">
            <Scale className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
            <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle transition-transform duration-200 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 group-hover:text-accent-ink" aria-hidden="true" />
          </div>
          <div className="text-xs font-semibold text-ink-primary">Clasificar producto</div>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Obtén partida HS, criterio RGI, ficha técnica y cálculo tributario CIF.
          </p>
        </button>

        <button type="button" onClick={onTriggerUpload} className={`${WORKFLOW_CARD} tos-stagger-2`}>
          <div className="flex items-center justify-between gap-2">
            <UploadCloud className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
            <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle transition-transform duration-200 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 group-hover:text-accent-ink" aria-hidden="true" />
          </div>
          <div className="text-xs font-semibold text-ink-primary">Factura, Excel, B/L o PDF</div>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Adjunta PDF, Excel, imagen o pega capturas (<span className="font-mono">{pasteShortcut}</span>) al hilo.
          </p>
        </button>

        {firstBatch ? (
          <button
            type="button"
            onClick={() => onRunBatchSample(firstBatch)}
            className={`${WORKFLOW_CARD} tos-stagger-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
              <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle transition-transform duration-200 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 group-hover:text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-xs font-semibold text-ink-primary">Probar lote manifiesto</div>
            <p className="text-[11px] leading-relaxed text-ink-muted">{firstBatch.label}</p>
          </button>
        ) : null}
      </div>

      {emptyQueue ? <EmptyStateQueueStrip {...emptyQueue} /> : null}

      <div className="space-y-2.5 pt-1 text-center">
        <div className="text-xs font-medium text-ink-muted">Pruebas rápidas en 1 clic</div>
        <div className="flex flex-wrap justify-center gap-2">
          {SAMPLE_MERCHANDISE.slice(0, 3).map((sample) => (
            <button key={sample.id} type="button" onClick={() => onRunSample(sample)} className={QUICK_CHIP}>
              <span className="font-medium text-ink-primary">{sample.label}</span>
              <span className="font-mono text-[10px] text-ink-muted">{sample.hsHint}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              onRunSample({
                id: 'bcv-query',
                label: 'Tasa oficial BCV',
                category: 'Divisas',
                description: '¿Cuál es la tasa oficial del BCV hoy?',
                origin: 'VE',
                hsHint: 'BCV',
              })
            }
            className={QUICK_CHIP}
          >
            <span className="font-medium text-ink-primary">Tasa oficial BCV</span>
          </button>
          {SAMPLE_BATCH_DOCUMENTS.slice(1, 2).map((batch) => (
            <button key={batch.id} type="button" onClick={() => onRunBatchSample(batch)} className={QUICK_CHIP}>
              <FileSpreadsheet className="h-3 w-3 text-accent-ink" aria-hidden="true" />
              <span className="font-medium text-ink-primary">{batch.label}</span>
            </button>
          ))}
        </div>
        <p className="pt-1 text-[11px] text-ink-subtle">
          <kbd className="rounded border border-border-subtle bg-surface-panel px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
            {focusShortcut}
          </kbd>{' '}
          para enfocar el compositor
        </p>
      </div>
    </div>
  );
}
