import { z } from 'zod';
import { DecimalStrSchema, DutyIncotermSchema } from '../pipeline/duty-v2-types.js';

export const ExtractedTechnicalHintsSchema = z.object({
  materialComposition: z.string().trim().optional(),
  intendedUse: z.string().trim().optional(),
  brandAndModel: z.string().trim().optional(),
});

export type ExtractedTechnicalHints = z.infer<typeof ExtractedTechnicalHintsSchema>;

export const ExtractedCommercialLineSchema = z.object({
  lineNumber: z.number().int().positive(),
  pageNumber: z.number().int().positive().default(1),
  sku: z.string().trim().optional(),
  description: z.string().trim().min(1),
  quantity: DecimalStrSchema,
  unitCode: z.string().trim().min(1).default('u'),
  netWeightKg: DecimalStrSchema.optional(),
  unitPrice: DecimalStrSchema,
  lineTotal: DecimalStrSchema,
  originCountryIso2: z.string().trim().length(2).optional(),
  supplierSuggestedHsCode: z.string().trim().optional(),
  technicalHints: ExtractedTechnicalHintsSchema.optional(),
  needsHumanReview: z.boolean().default(false),
  reviewReason: z.string().trim().optional(),
});

export type ExtractedCommercialLine = z.infer<typeof ExtractedCommercialLineSchema>;

export const ExtractedInvoiceTotalsSchema = z.object({
  merchandiseSubtotal: DecimalStrSchema.optional(),
  internationalFreight: DecimalStrSchema.default('0'),
  insuranceAmount: DecimalStrSchema.default('0'),
  discounts: DecimalStrSchema.default('0'),
  invoiceGrandTotal: DecimalStrSchema,
});

export type ExtractedInvoiceTotals = z.infer<typeof ExtractedInvoiceTotalsSchema>;

export const ExtractedCommercialInvoiceSchema = z.object({
  documentType: z.enum(['COMMERCIAL_INVOICE', 'PACKING_LIST', 'PROFORMA', 'AIR_WAYBILL']).default('COMMERCIAL_INVOICE'),
  documentReference: z.string().trim().optional(),
  currencyCode: z.string().trim().min(3).max(5).default('USD'),
  incoterm: DutyIncotermSchema.optional(),
  totals: ExtractedInvoiceTotalsSchema,
  lines: z.array(ExtractedCommercialLineSchema).min(1),
});

export type ExtractedCommercialInvoice = z.infer<typeof ExtractedCommercialInvoiceSchema>;

export interface InvoiceMathIssue {
  scope: 'LINE' | 'DOCUMENT';
  lineNumber?: number;
  pageNumber?: number;
  code: 'LINE_MATH_MISMATCH' | 'DOCUMENT_TOTAL_MISMATCH' | 'LINE_NEEDS_HUMAN_REVIEW';
  expected?: string;
  actual?: string;
  message: string;
}

export interface InvoiceMathVerificationResult {
  mathReconciled: boolean;
  requiresHitlReview: boolean;
  linesSum: string;
  expectedGrandTotalWithCharges: string;
  declaredGrandTotal: string;
  issues: InvoiceMathIssue[];
}

export interface AllocatedLineCharges {
  lineNumber: number;
  allocatedFreight: string;
  allocatedInsurance: string;
}

export interface PdfTextQualityAssessment {
  requiresVlm: boolean;
  totalPages: number;
  sparsePages: number[];
  mojibakePages: number[];
  reason?: string;
}

export interface DocumentIngestionResult {
  invoice: ExtractedCommercialInvoice;
  extractionPath: 'text_llm' | 'vlm_fallback' | 'vlm_direct';
  pagesProcessed: number;
  pageWindowsCount: number;
  mathVerification: InvoiceMathVerificationResult;
  allocatedCharges: AllocatedLineCharges[];
  requiresHitlReview: boolean;
}
