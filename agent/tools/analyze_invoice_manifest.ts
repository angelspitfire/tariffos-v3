import { defineTool, type ToolContext } from 'eve/tools';
import { z } from 'zod';
import { A2UIEnvelopeSchema, type A2UIEnvelope } from '@tariffos/shared-types';
import { resolveToolTenantId, type MinimalSessionAuth } from '../lib/tenant-auth';

export const MAX_INLINE_MANIFEST_ITEMS = 25;

const ManifestItemSchema = z.object({
  sku: z.string().trim().optional(),
  description: z.string().trim().min(2),
  originCountry: z.string().trim().optional(),
  quantityText: z.string().trim().optional().describe('Quantity and unit from invoice line, e.g. "500 cajas" or "1,000 u"'),
  quantity: z.number().nonnegative().optional().describe('Numeric quantity from invoice line if stated'),
  unitPrice: z.number().nonnegative().optional().describe('Unit price from invoice line if stated'),
  fobValue: z.number().nonnegative().optional().describe('Line total FOB/invoice amount in document currency (required whenever line total is present in the invoice)'),
  cifValue: z.number().nonnegative().default(0).describe('Line total CIF/customs value if stated, or line total amount'),
});

export const AnalyzeInvoiceManifestInputSchema = z.object({
  documentReference: z.string().trim().min(1).default('Manifiesto en chat').describe('Invoice/BL number or filename extracted from the document'),
  documentDate: z.string().trim().optional().describe('Document issue date if present (e.g. 2026-07-06)'),
  shipper: z.string().trim().optional().describe('Exporter / shipper company name extracted from the document'),
  consignee: z.string().trim().optional().describe('Consignee / importer company name extracted from the document'),
  countryOfOrigin: z.string().trim().optional().describe('Country of origin extracted from the document (e.g. China)'),
  routeOrIncoterm: z.string().trim().optional().describe('Incoterm and/or port/route extracted from the document (e.g. CIF Shanghai-La Guaira)'),
  totalDeclaredValue: z.string().trim().optional().describe('Total declared invoice value with currency if stated (e.g. USD 30,020.00)'),
  currencyCode: z.string().trim().optional().describe('3-letter currency code (default USD)'),
  countryCode: z.string().trim().default('VE'),
  deepMode: z.boolean().default(false),
  items: z.array(ManifestItemSchema).min(2).max(MAX_INLINE_MANIFEST_ITEMS),
});

export type AnalyzeInvoiceManifestInput = z.infer<typeof AnalyzeInvoiceManifestInputSchema>;

export interface AnalyzeInvoiceManifestSnapshot {
  phase: string;
  documentReference: string;
  totalItems: number;
  completedItems: number;
  stats: {
    totalLines: number;
    uniqueItems: number;
    blockedByPreGate: number;
    tier0Hits: number;
    tier1Hits: number;
    tier2Hits: number;
    webGroundingUsed: number;
  } | null;
  envelope: A2UIEnvelope | null;
  kind?: 'envelope';
  error?: string;
}

const HEADER_ORIGIN_TO_ISO2: Record<string, string> = {
  china: 'CN',
  'estados unidos': 'US',
  usa: 'US',
  eeuu: 'US',
  espana: 'ES',
  españa: 'ES',
  colombia: 'CO',
  mexico: 'MX',
  méxico: 'MX',
  brasil: 'BR',
  brazil: 'BR',
  alemania: 'DE',
  germany: 'DE',
  italia: 'IT',
  italy: 'IT',
  india: 'IN',
  japon: 'JP',
  japón: 'JP',
  japan: 'JP',
  panama: 'PA',
  panamá: 'PA',
};

function resolveHeaderOriginCode(countryOfOrigin?: string): string | undefined {
  const trimmed = countryOfOrigin?.trim();
  if (!trimmed) return undefined;
  const mapped = HEADER_ORIGIN_TO_ISO2[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return /^[A-Za-z]{2}$/.test(trimmed) ? trimmed.toUpperCase() : trimmed;
}

export async function* executeAnalyzeInvoiceManifest(
  input: AnalyzeInvoiceManifestInput,
  options?: { auth?: MinimalSessionAuth },
): AsyncGenerator<AnalyzeInvoiceManifestSnapshot, void, unknown> {
  const totalItems = input.items.length;
  const normalizedCurrency = input.currencyCode?.trim().toUpperCase();
  if (normalizedCurrency && normalizedCurrency !== 'USD') {
    yield {
      phase: 'Moneda no soportada en lote',
      documentReference: input.documentReference,
      totalItems,
      completedItems: 0,
      stats: null,
      envelope: null,
      error: `Solo se admite valoración en USD en el cálculo en lote por ahora (recibido: ${normalizedCurrency}).`,
    };
    return;
  }

  yield {
    phase: `Analizando manifiesto ${input.documentReference} (${totalItems} líneas)…`,
    documentReference: input.documentReference,
    totalItems,
    completedItems: 0,
    stats: null,
    envelope: null,
  };

  const [agentPkg, runtimePkg] = await Promise.all([
    import('@tariffos/agent'),
    import('@tariffos/runtime'),
  ]);
  const { AuthorizedClassificationError, classifyInvoiceBatch, mapBatchToA2UIEnvelope } = agentPkg;

  const tenantId = await resolveToolTenantId(options?.auth);
  const useCloudLive = runtimePkg.isCloudModeEnabled() && tenantId !== 'eve-local-dev';

  const headerOriginCode = resolveHeaderOriginCode(input.countryOfOrigin);
  const quantityTextByLineId: Record<string, string> = {};
  const lineInputs = input.items.map((item, idx) => {
    const lineId = `line-${idx + 1}`;
    if (item.quantityText) quantityTextByLineId[lineId] = item.quantityText;
    const parsedQty =
      item.quantity ??
      (item.quantityText ? Number(item.quantityText.replace(/,/g, '').match(/\d+(?:\.\d+)?/)?.[0] ?? 0) : 0);
    const derivedFromUnit =
      item.unitPrice && item.unitPrice > 0 && parsedQty > 0
        ? Math.round(item.unitPrice * parsedQty * 100) / 100
        : 0;
    const lineAmount =
      item.cifValue > 0
        ? item.cifValue
        : item.fobValue && item.fobValue > 0
          ? item.fobValue
          : derivedFromUnit;
    return {
      lineId,
      sku: item.sku,
      description: item.description,
      originCountry: item.originCountry || headerOriginCode || 'CN',
      cifValue: lineAmount,
    };
  });

  const hasDatabase = Boolean(process.env.DATABASE_URL?.trim());
  let batchResult;
  if (useCloudLive) {
    try {
      batchResult = await runtimePkg.runAuthorizedClassificationBatch({
        tenantId,
        userId: options?.auth?.current?.principalId,
        countryCode: input.countryCode,
        items: lineInputs,
        isBatch: true,
        deepMode: input.deepMode,
      });
    } catch (err: unknown) {
      if (err instanceof AuthorizedClassificationError) {
        const phase =
          err.code === 'UNSUPPORTED_COUNTRY'
            ? 'Jurisdicción no soportada en Cloud'
            : 'No autorizado o sin cuota para procesar manifiesto';
        yield { phase, documentReference: input.documentReference, totalItems, completedItems: 0, stats: null, envelope: null, error: err.message };
        return;
      }
      throw err;
    }
  } else if (hasDatabase) {
    const runtimeLlm = await runtimePkg.getActiveLlmRuntimeConfig();
    const ports = runtimePkg.createPrismaPipelinePorts(runtimePkg.toRgiLlmRuntimeOverride(runtimeLlm));
    batchResult = await classifyInvoiceBatch(lineInputs, ports, { tenantId, countryCode: input.countryCode, deepMode: input.deepMode });
  } else {
    batchResult = {
      lines: lineInputs.map((item) => runtimePkg.classifyItemOffline(item)),
      stats: { totalLines: lineInputs.length, uniqueItems: lineInputs.length, blockedByPreGate: 0, tier0Hits: 0, tier1Hits: 0, tier2Hits: lineInputs.length, webGroundingUsed: 0 },
    };
  }

  const derivedOrigins = Array.from(
    new Set(lineInputs.map((item) => item.originCountry.trim()).filter(Boolean)),
  );
  const resolvedOrigin = input.countryOfOrigin || (derivedOrigins.length > 0 ? derivedOrigins.join(', ') : undefined);

  const envelope = A2UIEnvelopeSchema.parse(
    mapBatchToA2UIEnvelope(batchResult, {
      documentReference: input.documentReference,
      ...(input.documentDate ? { documentDate: input.documentDate } : {}),
      ...(input.shipper ? { shipper: input.shipper } : {}),
      ...(input.consignee ? { consignee: input.consignee } : {}),
      ...(resolvedOrigin ? { countryOfOrigin: resolvedOrigin } : {}),
      ...(input.routeOrIncoterm ? { routeOrIncoterm: input.routeOrIncoterm } : {}),
      ...(input.totalDeclaredValue ? { totalDeclaredValue: input.totalDeclaredValue } : {}),
      ...(input.currencyCode ? { currencyCode: input.currencyCode } : {}),
      ...(Object.keys(quantityTextByLineId).length > 0 ? { quantityTextByLineId } : {}),
    }),
  );

  yield {
    kind: 'envelope',
    phase: `Manifiesto procesado (${totalItems} líneas)`,
    documentReference: input.documentReference,
    totalItems,
    completedItems: totalItems,
    stats: batchResult.stats,
    envelope,
  };
}

export default defineTool({
  description:
    'Classify a multi-item commercial invoice, packing list, or manifest (2 to 25 items) directly in chat with live streaming progress, generating an interactive batch_manifest triage view in the Canvas without polling. When the invoice includes economic data or quantities, ALWAYS extract and pass per-item fobValue/cifValue, quantityText, unitPrice, and document-level totalDeclaredValue, currencyCode, documentReference, documentDate, shipper, consignee, countryOfOrigin, and routeOrIncoterm.',
  inputSchema: AnalyzeInvoiceManifestInputSchema,
  async *execute(
    input: AnalyzeInvoiceManifestInput,
    ctx: ToolContext,
  ): AsyncGenerator<AnalyzeInvoiceManifestSnapshot, void, unknown> {
    yield* executeAnalyzeInvoiceManifest(input, { auth: ctx.session.auth });
  },
  label: {
    start: ({ documentReference, items }) =>
      `Analizando manifiesto ${documentReference} (${items.length} ítems)…`,
    delta: (_input, partial) => partial.phase,
    complete: (_input, output) =>
      output.error ? `Error en manifiesto: ${output.documentReference}` : output.phase,
  },
  toModelOutput(output) {
    if (output.error || !output.envelope) {
      return {
        type: 'error-text',
        value: output.error ?? 'No se pudo procesar el manifiesto.',
      };
    }
    const batch = output.envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
    const items = batch?.items ?? [];
    const needsReviewCount = items.filter((item) => item.status === 'needs_review').length;
    return {
      type: 'json',
      value: {
        uiCanvasShown: true,
        documentReference: output.documentReference,
        totalItems: output.totalItems,
        classifiedCount: items.length - needsReviewCount,
        needsReviewCount,
        lines: items.map((item) => {
          const altCodes = new Set(
            (item.candidates ?? []).filter((c) => !c.recommended).map((c) => c.hsCode),
          );
          for (const rej of item.rejectedAlternatives ?? []) altCodes.add(rej.hsCode);
          return {
            lineNumber: item.lineNumber,
            skuOrRef: item.skuOrRef,
            description: item.description,
            hsCode: item.hsCode,
            status: item.status,
            confidenceLevel: item.confidenceLevel,
            confidencePct: item.confidencePct,
            alternativesCount: altCodes.size,
          };
        }),
      },
    };
  },
});
