import {
  EngineDecimal,
  type AllocatedLineCharges,
  type DocumentIngestionResult,
  type ExtractedCommercialInvoice,
  type ExtractedCommercialLine,
  type InvoiceItemInput,
} from '@tariffos/agent';
import type { BatchDocumentMetadata } from './batch-file-extractor.js';

function enrichDescription(line: ExtractedCommercialLine): string {
  const hints = line.technicalHints
    ? [
        line.technicalHints.brandAndModel,
        line.technicalHints.materialComposition,
        line.technicalHints.intendedUse,
      ]
        .filter((v): v is string => Boolean(v?.trim()))
        .join(' · ')
    : '';
  const base = hints ? `${line.description.trim()} (${hints})` : line.description.trim();
  const hsHint = line.supplierSuggestedHsCode?.trim();
  if (!hsHint || base.includes('SUPPLIER HS:')) return base;
  return `${base} (SUPPLIER HS: ${hsHint})`;
}

function buildLineNotes(line: ExtractedCommercialLine): string | undefined {
  const notes = [
    line.netWeightKg ? `Peso neto: ${line.netWeightKg} kg` : undefined,
    line.needsHumanReview ? `Revisión sugerida: ${line.reviewReason ?? 'verificar factura'}` : undefined,
  ].filter((v): v is string => Boolean(v));
  return notes.length > 0 ? notes.join(' · ') : undefined;
}

function roundTwoDecimals(value: InstanceType<typeof EngineDecimal>): number {
  return value.toDecimalPlaces(2, EngineDecimal.ROUND_HALF_UP).toNumber();
}

export function mapExtractedInvoiceToBatchItems(
  invoice: ExtractedCommercialInvoice,
  allocatedCharges: readonly AllocatedLineCharges[],
  defaultOrigin = 'CN',
): {
  items: InvoiceItemInput[];
  documentMeta?: BatchDocumentMetadata;
} {
  const chargesByLine = new Map(allocatedCharges.map((c) => [c.lineNumber, c]));
  const items: InvoiceItemInput[] = [];

  for (const row of invoice.lines) {
    const description = enrichDescription(row);
    if (description.length < 2) continue;

    const alloc = chargesByLine.get(row.lineNumber);
    const lineCif = new EngineDecimal(row.lineTotal)
      .plus(alloc?.allocatedFreight ?? '0')
      .plus(alloc?.allocatedInsurance ?? '0');
    const qtyNum = Number(row.quantity);
    const origin = row.originCountryIso2?.trim().toUpperCase();
    const brokerNote = buildLineNotes(row);

    items.push({
      lineId: `line-${items.length + 1}`,
      ...(row.sku?.trim() ? { sku: row.sku.trim() } : {}),
      description,
      originCountry: origin && /^[A-Z]{2}$/.test(origin) ? origin : defaultOrigin,
      cifValue: lineCif.isFinite() && lineCif.greaterThan(0) ? roundTwoDecimals(lineCif) : 0,
      ...(Number.isFinite(qtyNum) && qtyNum > 0 ? { quantity: qtyNum } : {}),
      ...(row.unitCode.trim() ? { unit: row.unitCode.trim() } : {}),
      ...(brokerNote ? { brokerNote } : {}),
    });
  }

  const meta: BatchDocumentMetadata = {
    ...(invoice.documentReference ? { documentReference: invoice.documentReference } : {}),
    ...(invoice.incoterm ? { incoterm: invoice.incoterm } : {}),
  };

  return {
    items,
    ...(Object.keys(meta).length > 0 ? { documentMeta: meta } : {}),
  };
}

export function mapIngestionResultToBatch(
  result: DocumentIngestionResult,
  defaultOrigin = 'CN',
): {
  items: InvoiceItemInput[];
  documentMeta?: BatchDocumentMetadata;
} {
  return mapExtractedInvoiceToBatchItems(result.invoice, result.allocatedCharges, defaultOrigin);
}
