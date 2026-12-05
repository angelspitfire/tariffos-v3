import { resolveDeterministicTariffBatch } from '@tariffos/agent/client';
import type { IncotermCode } from '@tariffos/shared-types';
import {
  detectSourceFormat,
  normalizeScannerRows,
  parseDelimitedTextToRows,
} from './csv-parser';
import type { ScannerAuditSummary, ScannerParseResult, ScannerRow } from './types';
import { parseBrowserXlsxBuffer } from './xlsx-browser-parser';

function buildSummary(
  rows: ScannerRow[],
  fileName: string,
  sourceFormat: ScannerAuditSummary['sourceFormat'],
): ScannerAuditSummary {
  let missingHsCount = 0;
  let invalidHsCount = 0;
  let missingOriginCount = 0;
  let missingCostCount = 0;
  let rowsWithFindings = 0;

  for (const row of rows) {
    if (row.findings.length > 0) rowsWithFindings += 1;
    if (row.findings.includes('MISSING_HS_CODE')) missingHsCount += 1;
    if (row.findings.includes('INVALID_HS_FORMAT')) invalidHsCount += 1;
    if (row.findings.includes('MISSING_ORIGIN')) missingOriginCount += 1;
    if (row.findings.includes('MISSING_COST_OR_VALUE')) missingCostCount += 1;
  }

  return {
    fileName,
    sourceFormat,
    totalRows: rows.length,
    validRows: rows.length - rowsWithFindings,
    rowsWithFindings,
    missingHsCount,
    invalidHsCount,
    missingOriginCount,
    missingCostCount,
  };
}

/** Audits already-extracted tabular rows and runs deterministic valuation via `@tariffos/agent/client`. */
export async function scanRawRows(
  rawRows: string[][],
  meta: {
    fileName: string;
    kind: 'csv' | 'xlsx';
    jurisdictionId?: string;
    incoterm?: IncotermCode;
  },
): Promise<ScannerParseResult> {
  const headers = rawRows[0] ?? [];
  const sourceFormat = detectSourceFormat(headers, meta.kind);
  const rows = normalizeScannerRows(rawRows);
  const summary = buildSummary(rows, meta.fileName, sourceFormat);

  const resolvableRows = rows.filter(
    (row) =>
      !row.findings.includes('MISSING_HS_CODE') &&
      !row.findings.includes('INVALID_HS_FORMAT'),
  );

  if (resolvableRows.length === 0) {
    return { summary, rows, deterministicBatch: null };
  }

  const deterministicBatch = await resolveDeterministicTariffBatch({
    jurisdictionId: meta.jurisdictionId ?? 'VE',
    incoterm: meta.incoterm ?? 'CIF',
    items: resolvableRows.map((row) => ({
      lineNumber: row.lineNumber,
      sku: row.sku,
      description: row.description,
      hsCode: row.hsCode,
      originCode: row.originCode,
      quantity: row.quantity,
      unitValue: row.unitValue ?? undefined,
      totalValue: row.totalValue ?? undefined,
    })),
  });

  return { summary, rows, deterministicBatch };
}

/** Parses and audits a CSV or XLSX `File` 100% locally in the browser (0 bytes uploaded). */
export async function scanClientFile(
  file: File,
  options?: { jurisdictionId?: string; incoterm?: IncotermCode },
): Promise<ScannerParseResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    const buffer = await file.arrayBuffer();
    const rawRows = await parseBrowserXlsxBuffer(buffer);
    return scanRawRows(rawRows, {
      fileName: file.name,
      kind: 'xlsx',
      jurisdictionId: options?.jurisdictionId,
      incoterm: options?.incoterm,
    });
  }

  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const rawRows = parseDelimitedTextToRows(text);
    return scanRawRows(rawRows, {
      fileName: file.name,
      kind: 'csv',
      jurisdictionId: options?.jurisdictionId,
      incoterm: options?.incoterm,
    });
  }

  throw new Error(`Formato no soportado (${file.name}). Sube un archivo .csv o .xlsx.`);
}

/** Formats rows needing RGI 1–6 classification into a structured workspace prompt. */
export function buildAutoclassifyPrompt(rows: ScannerRow[]): string {
  const needsClassification = rows.filter(
    (r) =>
      r.findings.includes('MISSING_HS_CODE') ||
      r.findings.includes('INVALID_HS_FORMAT'),
  );
  const targetRows = needsClassification.length > 0 ? needsClassification : rows;
  const lines = targetRows.slice(0, 50).map((row) => {
    const origin = row.originCode || 'Origen por definir';
    const val = row.unitValue ?? row.totalValue ?? 0;
    return `- SKU ${row.sku}: ${row.description} | Cantidad: ${row.quantity} | Valor: $${val} | Origen: ${origin}`;
  });

  return [
    `Autoclasificar ${targetRows.length} líneas importadas desde el Escáner Público con recorrido RGI 1–6:`,
    ...lines,
  ].join('\n');
}
