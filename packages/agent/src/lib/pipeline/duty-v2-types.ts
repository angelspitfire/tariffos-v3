import { z } from 'zod';

/** Exact base-10 decimal string (never IEEE 754 float). */
export const DecimalStrSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d+)?$/, 'Invalid decimal string');

export type DecimalStr = z.infer<typeof DecimalStrSchema>;

/** ISO-8601 calendar date (YYYY-MM-DD) or full timestamp. */
export const IsoDateStrSchema = z
  .string()
  .trim()
  .refine(
    (val) => /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(val),
    'Invalid ISO date string',
  );

export type IsoDateStr = z.infer<typeof IsoDateStrSchema>;

export const RoundingModeSchema = z.enum(['HALF_UP', 'HALF_EVEN', 'DOWN', 'UP']);
export type RoundingMode = z.infer<typeof RoundingModeSchema>;

export const CurrencyPolicySchema = z.object({
  code: z.string().trim().min(3).max(5),
  minorUnits: z.number().int().min(0).max(8),
  stepPrecision: z.number().int().min(0).max(12).default(6),
  roundingMode: RoundingModeSchema.default('HALF_UP'),
});

export type CurrencyPolicy = z.infer<typeof CurrencyPolicySchema>;

export const ExchangeRateSnapshotSchema = z.object({
  sourceAuthority: z.string().trim().min(1),
  fromCurrency: z.string().trim().min(3).max(5),
  toCurrency: z.string().trim().min(3).max(5),
  rate: DecimalStrSchema,
  publishedAt: IsoDateStrSchema,
  effectiveFrom: IsoDateStrSchema,
  effectiveTo: IsoDateStrSchema.optional(),
});

export type ExchangeRateSnapshot = z.infer<typeof ExchangeRateSnapshotSchema>;

export const ValuationBasisSchema = z.enum(['CIF', 'FOB']);
export type ValuationBasis = z.infer<typeof ValuationBasisSchema>;

export const DutyIncotermSchema = z.enum([
  'EXW',
  'FCA',
  'FOB',
  'CFR',
  'CPT',
  'CIF',
  'CIP',
  'DAP',
  'DDP',
]);
export type DutyIncoterm = z.infer<typeof DutyIncotermSchema>;

export const TaxBaseSelectorSchema = z.enum(['CUSTOMS_VALUE', 'ACCUMULATED', 'PHYSICAL_UNIT']);
export type TaxBaseSelector = z.infer<typeof TaxBaseSelectorSchema>;

export const TaxFormulaSchema = z.enum(['AD_VALOREM', 'SPECIFIC', 'FIXED_FEE']);
export type TaxFormula = z.infer<typeof TaxFormulaSchema>;

export const TaxComponentRuleSchema = z.object({
  taxCode: z.string().trim().min(1),
  label: z.string().trim().min(1),
  sequence: z.number().int().nonnegative(),
  baseSelector: TaxBaseSelectorSchema,
  formula: TaxFormulaSchema,
  rate: DecimalStrSchema,
  unitKey: z.string().trim().min(1).optional(),
  minCapInValuationCurrency: DecimalStrSchema.optional(),
  maxCapInValuationCurrency: DecimalStrSchema.optional(),
});

export type TaxComponentRule = z.infer<typeof TaxComponentRuleSchema>;

export const AppliedPreferenceOrExemptionSchema = z.object({
  authorityRef: z.string().trim().min(1),
  targetTaxCode: z.string().trim().min(1),
  reductionPct: DecimalStrSchema,
  effectiveFrom: IsoDateStrSchema,
  effectiveTo: IsoDateStrSchema.optional(),
});

export type AppliedPreferenceOrExemption = z.infer<typeof AppliedPreferenceOrExemptionSchema>;

export const JurisdictionScheduleSnapshotSchema = z.object({
  jurisdictionCode: z.string().trim().min(2),
  scheduleVersionId: z.string().trim().min(1),
  tariffCode: z.string().trim().min(4),
  effectiveFrom: IsoDateStrSchema,
  effectiveTo: IsoDateStrSchema.optional(),
  valuationBasis: ValuationBasisSchema,
  statutoryInsuranceRatePct: DecimalStrSchema.optional(),
  valuationCurrency: CurrencyPolicySchema,
  settlementCurrency: CurrencyPolicySchema,
  taxes: z.array(TaxComponentRuleSchema),
  preferences: z.array(AppliedPreferenceOrExemptionSchema).default([]),
});

export type JurisdictionScheduleSnapshot = z.infer<typeof JurisdictionScheduleSnapshotSchema>;

export const CommercialItemValuationInputSchema = z.object({
  calculationDate: IsoDateStrSchema,
  incoterm: DutyIncotermSchema,
  invoiceAmount: DecimalStrSchema,
  originInlandFreight: DecimalStrSchema.optional(),
  internationalFreight: DecimalStrSchema.optional(),
  insuranceAmount: DecimalStrSchema.optional(),
  wtoAdditions: DecimalStrSchema.optional(),
  wtoDeductions: DecimalStrSchema.optional(),
  physicalQuantities: z.record(z.string(), DecimalStrSchema).optional(),
});

export type CommercialItemValuationInput = z.infer<typeof CommercialItemValuationInputSchema>;

export const TaxStepTraceSchema = z.object({
  taxCode: z.string(),
  label: z.string(),
  sequence: z.number().int(),
  formula: TaxFormulaSchema,
  baseSelector: TaxBaseSelectorSchema,
  baseAmount: DecimalStrSchema,
  nominalRate: DecimalStrSchema,
  reductionPct: DecimalStrSchema,
  effectiveRate: DecimalStrSchema,
  appliedPreferences: z.array(z.string()),
  rawAmount: DecimalStrSchema,
  cappedAmount: DecimalStrSchema,
  amountInValuationCurrency: DecimalStrSchema,
  amountInSettlementCurrency: DecimalStrSchema,
});

export type TaxStepTrace = z.infer<typeof TaxStepTraceSchema>;

export const DutyCalculationResultSchema = z.object({
  engineVersion: z.literal('2.0'),
  calculationDate: IsoDateStrSchema,
  jurisdictionCode: z.string(),
  scheduleVersionId: z.string(),
  tariffCode: z.string(),
  valuationBasis: ValuationBasisSchema,
  incoterm: DutyIncotermSchema,
  valuationCurrency: z.string(),
  settlementCurrency: z.string(),
  invoiceAmount: DecimalStrSchema,
  addedOriginFreight: DecimalStrSchema,
  addedInternationalFreight: DecimalStrSchema,
  addedInsurance: DecimalStrSchema,
  wtoAdditions: DecimalStrSchema,
  wtoDeductions: DecimalStrSchema,
  customsValue: DecimalStrSchema,
  totalTaxes: DecimalStrSchema,
  landedCost: DecimalStrSchema,
  settlementCustomsValue: DecimalStrSchema,
  settlementTotalTaxes: DecimalStrSchema,
  settlementLandedCost: DecimalStrSchema,
  fxApplied: ExchangeRateSnapshotSchema.nullable(),
  steps: z.array(TaxStepTraceSchema),
});

export type DutyCalculationResult = z.infer<typeof DutyCalculationResultSchema>;
