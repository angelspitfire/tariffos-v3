import type { A2UIEnvelope } from '@tariffos/shared-types';

export interface ExtractedDocumentMeta {
  documentReference?: string;
  documentDate?: string;
  shipper?: string;
  consignee?: string;
  countryOfOrigin?: string;
  routeOrIncoterm?: string;
  totalDeclaredValue?: string;
}

function cleanMatch(value: string | undefined): string | undefined {
  const trimmed = value?.replace(/\s+/g, ' ').trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Extracts invoice/manifest metadata from the assistant's prose when older or
 * partial tool outputs omitted structured header fields.
 */
export function extractDocumentMetaFromText(text: string): ExtractedDocumentMeta {
  if (!text.trim()) return {};
  const invoiceMatch = /\bfactura\s+(?:N[º°o.]?|#)?\s*([A-Z0-9][A-Z0-9-]{3,})/i.exec(text);
  const dateMatch = /\bfactura\b[^.\n]*?\((\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\)/i.exec(text);
  const consigneeMatch = /\bconsignatario\s+([^\n]+?)(?=\s+en\s+[A-ZÁÉÍÓÚ]|,\s*(?:Incoterm|total)|(?<!\b[A-Z])\.\s|$)/i.exec(text);
  const shipperMatch = /\b(?:exportador|shipper|remitente)\s+([^,.\n]+)/i.exec(text);
  const originMatch = /\b(?:de\s+|con\s+)?origen\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)(?=\s+y\s+destino|\s*\(|,|\.|$)/i.exec(text);
  const incotermMatch = /\bIncoterm\s+([^,.\n]+?)(?=\s+y\s+total|\s*,|\s*\.|$)/i.exec(text);
  const totalMatches = Array.from(
    text.matchAll(/\btotal\s+(?:declarado\s+de\s+)?((?:US\$|USD|EUR)\s*\d+(?:[.,]\d+)*)/gi),
  );
  const totalMatch = totalMatches.length === 1 ? totalMatches[0] : null;

  return {
    ...(cleanMatch(invoiceMatch?.[1]) ? { documentReference: cleanMatch(invoiceMatch?.[1]) } : {}),
    ...(cleanMatch(dateMatch?.[1]) ? { documentDate: cleanMatch(dateMatch?.[1]) } : {}),
    ...(cleanMatch(shipperMatch?.[1]) ? { shipper: cleanMatch(shipperMatch?.[1]) } : {}),
    ...(cleanMatch(consigneeMatch?.[1]) ? { consignee: cleanMatch(consigneeMatch?.[1]) } : {}),
    ...(cleanMatch(originMatch?.[1]) ? { countryOfOrigin: cleanMatch(originMatch?.[1]) } : {}),
    ...(cleanMatch(incotermMatch?.[1]) ? { routeOrIncoterm: cleanMatch(incotermMatch?.[1]) } : {}),
    ...(cleanMatch(totalMatch?.[1]) ? { totalDeclaredValue: cleanMatch(totalMatch?.[1]) } : {}),
  };
}

export function isZeroDeclaredValue(val: string | undefined): boolean {
  return Boolean(val && /^[^\d]*0+(?:[.,]0+)?\s*$/i.test(val.trim()));
}

function isFilenameReference(ref: string | undefined): boolean {
  return Boolean(ref && /\.(pdf|xlsx?|csv|docx?|png|jpe?g)$/i.test(ref.trim()));
}

function isProseTotalForManifest(
  compRef: string | undefined,
  proseRef: string | undefined,
): boolean {
  if (!compRef?.trim() || isFilenameReference(compRef) || !proseRef?.trim()) return true;
  return compRef.trim().toLowerCase() === proseRef.trim().toLowerCase();
}

/** Backfills missing batch_manifest & document_summary header fields from turn prose. */
export function enrichEnvelopeDocumentMeta(
  envelope: A2UIEnvelope | null,
  plainText: string,
): A2UIEnvelope | null {
  if (!envelope) return envelope;
  const hasBatch = envelope.canvasComponents.some((c) => c.type === 'batch_manifest');
  const hasDoc = envelope.inlineComponents.some((c) => c.type === 'document_summary');
  if (!hasBatch && !hasDoc) return envelope;

  const docSummary = envelope.inlineComponents.find((c) => c.type === 'document_summary');
  const proseMeta = plainText.trim() ? extractDocumentMetaFromText(plainText) : {};
  const meta: ExtractedDocumentMeta = {
    documentReference: proseMeta.documentReference ?? (docSummary?.type === 'document_summary' ? docSummary.documentReference : undefined),
    documentDate: proseMeta.documentDate,
    shipper: proseMeta.shipper ?? (docSummary?.type === 'document_summary' ? docSummary.shipper : undefined),
    consignee: proseMeta.consignee ?? (docSummary?.type === 'document_summary' ? docSummary.consignee : undefined),
    countryOfOrigin: proseMeta.countryOfOrigin,
    routeOrIncoterm: proseMeta.routeOrIncoterm ?? (docSummary?.type === 'document_summary' ? docSummary.routeOrIncoterm : undefined),
    totalDeclaredValue:
      proseMeta.totalDeclaredValue ??
      (docSummary?.type === 'document_summary' && !isZeroDeclaredValue(docSummary.totalDeclaredValue)
        ? docSummary.totalDeclaredValue
        : undefined),
  };
  if (Object.values(meta).every((v) => !v)) return envelope;

  return {
    ...envelope,
    inlineComponents: envelope.inlineComponents.map((comp) => {
      if (comp.type !== 'document_summary') return comp;
      const existingTotal = isZeroDeclaredValue(comp.totalDeclaredValue) ? undefined : comp.totalDeclaredValue;
      return {
        ...comp,
        shipper: comp.shipper ?? meta.shipper,
        consignee: comp.consignee ?? meta.consignee,
        routeOrIncoterm: comp.routeOrIncoterm ?? meta.routeOrIncoterm,
        totalDeclaredValue: existingTotal ?? meta.totalDeclaredValue,
      };
    }),
    canvasComponents: envelope.canvasComponents.map((comp) => {
      if (comp.type !== 'batch_manifest') return comp;
      const existingTotal = isZeroDeclaredValue(comp.totalDeclaredValue) ? undefined : comp.totalDeclaredValue;
      const isFilenameRef = isFilenameReference(comp.documentReference);
      const fallbackTotal = isProseTotalForManifest(comp.documentReference, proseMeta.documentReference)
        ? meta.totalDeclaredValue
        : undefined;
      return {
        ...comp,
        documentReference: (isFilenameRef ? meta.documentReference : comp.documentReference) ?? meta.documentReference ?? comp.documentReference,
        documentDate: comp.documentDate ?? meta.documentDate,
        shipper: comp.shipper ?? meta.shipper,
        consignee: comp.consignee ?? meta.consignee,
        countryOfOrigin: comp.countryOfOrigin ?? meta.countryOfOrigin,
        routeOrIncoterm: comp.routeOrIncoterm ?? meta.routeOrIncoterm,
        totalDeclaredValue: existingTotal ?? fallbackTotal ?? comp.totalDeclaredValue,
      };
    }),
  };
}
