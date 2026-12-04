import type { A2UIBatchItem } from '@tariffos/shared-types';
import { PdfDocumentBuilder } from './pdf-writer';

const STATUS_LABELS: Record<A2UIBatchItem['status'], string> = {
  classified: 'Clasificado',
  needs_review: 'Pendiente',
};

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function sanitizeFilenameBase(title: string): string {
  return (
    title
      .trim()
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'manifiesto'
  );
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function buildBatchCsvFilename(title: string): string {
  return `Lote-Haforis-${sanitizeFilenameBase(title)}.csv`;
}

export function buildBatchPdfFilename(title: string): string {
  return `Manifiesto-Haforis-${sanitizeFilenameBase(title)}.pdf`;
}

/** Builds a UTF-8 BOM CSV string for a classified batch manifest. */
export function buildBatchManifestCsv(
  title: string,
  currencyCode: string,
  items: readonly A2UIBatchItem[],
): string {
  const header = [
    'Lote',
    'Ítem',
    'SKU/Ref',
    'Descripción',
    'Documento',
    'Cantidad',
    'Código SA',
    'Ad-Valorem (%)',
    'IVA (%)',
    'Régimen Legal',
    'FOB',
    'Moneda',
    'Estado',
    'Confianza (%)',
    'Permisos OGA',
    'Descripción Oficial',
  ];

  const rows = items.map((item) => {
    const permitsText = (item.permits ?? [])
      .map((p) => `${p.code} (${p.organism})`)
      .join('; ');
    return [
      title,
      String(item.lineNumber),
      item.skuOrRef ?? '',
      item.description,
      item.sourceDoc,
      item.quantityText,
      item.hsCode,
      String(item.adValoremPercent),
      String(item.vatPercent),
      item.legalRegime,
      item.fobValue.toFixed(2),
      item.currencyCode || currencyCode,
      STATUS_LABELS[item.status],
      item.confidencePct !== undefined ? String(item.confidencePct) : '',
      permitsText,
      item.officialDescription ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `\uFEFF${[header.join(','), ...rows].join('\n')}`;
}

export function downloadBatchManifestCsv(
  title: string,
  currencyCode: string,
  items: readonly A2UIBatchItem[],
): string {
  const filename = buildBatchCsvFilename(title);
  const csv = buildBatchManifestCsv(title, currencyCode, items);
  triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
  return filename;
}

export function buildBatchManifestPdfBytes(
  title: string,
  currencyCode: string,
  items: readonly A2UIBatchItem[],
  jurisdictionName = 'Venezuela (SENIAT)',
): Uint8Array {
  const doc = new PdfDocumentBuilder();
  const generatedAt = new Date().toISOString().slice(0, 10);
  const classifiedCount = items.filter((i) => i.status === 'classified').length;
  const pendingCount = items.length - classifiedCount;
  const totalFob = items.reduce((sum, i) => sum + i.fobValue, 0);
  const estimatedAdValorem = items.reduce((sum, i) => sum + i.fobValue * (i.adValoremPercent / 100), 0);

  doc.drawBanner('HAFORIS - RESUMEN DE MANIFIESTO CLASIFICADO', `${jurisdictionName} | Emitido: ${generatedAt}`);
  doc.drawTextLines(`Manifiesto: ${title}`, { font: 'F3', size: 12, color: '0.059 0.090 0.165', lineHeight: 16 });
  doc.drawTextLines(
    `Ítems: ${items.length} (${classifiedCount} clasificados · ${pendingCount} pendientes) | FOB total: ${currencyCode} ${totalFob.toFixed(2)} | Ad-Valorem est.: ${currencyCode} ${estimatedAdValorem.toFixed(2)}`,
    { size: 9.2, color: '0.278 0.333 0.412' },
  );
  doc.addGap(6);
  doc.drawRule();
  doc.drawSectionTitle('Detalle de Subpartidas por Ítem');

  for (const item of items) {
    const sku = item.skuOrRef ? ` [${item.skuOrRef}]` : '';
    const statusLabel = STATUS_LABELS[item.status];
    doc.drawTextLines(`#${item.lineNumber}${sku} · SA ${item.hsCode} · ${statusLabel}`, {
      font: 'F3',
      size: 9.5,
      color: '0.059 0.090 0.165',
    });
    doc.drawTextLines(
      `${item.description} (${item.quantityText}) — FOB ${item.currencyCode || currencyCode} ${item.fobValue.toFixed(2)} | Adv ${item.adValoremPercent}% | IVA ${item.vatPercent}% | Régimen: ${item.legalRegime}`,
      { indent: 8, size: 8.8 },
    );
    doc.addGap(3);
  }

  return doc.toBytes();
}

export function buildBatchManifestPdfBlob(
  title: string,
  currencyCode: string,
  items: readonly A2UIBatchItem[],
  jurisdictionName?: string,
): Blob {
  const bytes = buildBatchManifestPdfBytes(title, currencyCode, items, jurisdictionName);
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export function downloadBatchManifestPdf(
  title: string,
  currencyCode: string,
  items: readonly A2UIBatchItem[],
  jurisdictionName?: string,
): string {
  const filename = buildBatchPdfFilename(title);
  const blob = buildBatchManifestPdfBlob(title, currencyCode, items, jurisdictionName);
  triggerBlobDownload(blob, filename);
  return filename;
}
