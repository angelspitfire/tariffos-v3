'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { IncotermCode } from '@tariffos/shared-types';
import { savePendingQuery } from '@/lib/funnel/funnel-storage';
import { useHasActiveSession } from '@/lib/funnel/use-funnel-storage';
import {
  buildAutoclassifyPrompt,
  parseDelimitedTextToRows,
  SCANNER_SAMPLE_CSV,
  scanClientFile,
  scanRawRows,
  type ScannerParseResult,
} from '@/lib/scanner';
import { ScannerDropzone } from '../molecules/ScannerDropzone';
import { ScannerPrivacyBanner } from '../molecules/ScannerPrivacyBanner';
import { ScannerSummaryMetrics } from '../molecules/ScannerSummaryMetrics';
import { ScannerResultsTable } from './ScannerResultsTable';

type LastScannerSource = { type: 'file'; file: File } | { type: 'sample' } | null;

export function PublicScannerClient() {
  const router = useRouter();
  const hasSession = useHasActiveSession();
  const [incoterm, setIncoterm] = useState<IncotermCode>('CIF');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScannerParseResult | null>(null);
  const [lastSource, setLastSource] = useState<LastScannerSource>(null);

  const runFileAudit = async (file: File, targetIncoterm: IncotermCode) => {
    setError(null);
    setIsScanning(true);
    try {
      const parsed = await scanClientFile(file, { jurisdictionId: 'VE', incoterm: targetIncoterm });
      if (parsed.rows.length === 0) setError('No se detectaron filas de productos en el archivo.');
      setLastSource({ type: 'file', file });
      setResult(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar el archivo localmente.');
    } finally {
      setIsScanning(false);
    }
  };

  const runSampleAudit = async (targetIncoterm: IncotermCode) => {
    setError(null);
    setIsScanning(true);
    try {
      const rawRows = parseDelimitedTextToRows(SCANNER_SAMPLE_CSV);
      const parsed = await scanRawRows(rawRows, {
        fileName: 'shopify-catalog-sample.csv',
        kind: 'csv',
        jurisdictionId: 'VE',
        incoterm: targetIncoterm,
      });
      setLastSource({ type: 'sample' });
      setResult(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar la muestra.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleIncotermChange = (next: IncotermCode) => {
    setIncoterm(next);
    if (lastSource?.type === 'file') void runFileAudit(lastSource.file, next);
    else if (lastSource?.type === 'sample') void runSampleAudit(next);
  };

  const handleAutoclassify = () => {
    if (!result || result.rows.length === 0) return;
    savePendingQuery(buildAutoclassifyPrompt(result.rows));
    router.push(hasSession ? '/app' : '/onboarding?plan=pilot&cycle=monthly&source=scanner');
  };

  return (
    <div className="mx-auto w-full max-w-[1140px] px-4 py-10 sm:py-14 space-y-6">
      <header className="space-y-2.5 max-w-3xl">
        <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface-panel px-3 py-1 text-xs font-medium text-accent-ink">
          Auditoría Local Gratuita · En tu navegador
        </span>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink-primary">
          Audita tu catálogo o factura aduanera sin subir un solo byte
        </h1>
        <p className="text-sm sm:text-base text-ink-secondary">
          Analiza archivos CSV, Excel (.xlsx) o exportaciones de Shopify directo en tu navegador.
          Detecta partidas faltantes, códigos HS inválidos, origen ausente y valoración determinista al instante.
        </p>
      </header>

      <ScannerPrivacyBanner />

      <ScannerDropzone
        incoterm={incoterm}
        isScanning={isScanning}
        onIncotermChange={handleIncotermChange}
        onSelectFile={(file) => void runFileAudit(file, incoterm)}
        onLoadSample={() => void runSampleAudit(incoterm)}
      />

      {error ? (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {result && result.rows.length > 0 ? (
        <div className="space-y-6">
          <ScannerSummaryMetrics summary={result.summary} batch={result.deterministicBatch} />
          <ScannerResultsTable rows={result.rows} batch={result.deterministicBatch} onAutoclassify={handleAutoclassify} />
        </div>
      ) : null}
    </div>
  );
}
