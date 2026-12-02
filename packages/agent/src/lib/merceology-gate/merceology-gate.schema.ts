import { z } from 'zod';

/** Seven universal WCO/HS merceological axes (100% jurisdiction-agnostic). */
export const MerceologicalAxisSchema = z.enum([
  'IDENTITY_WHAT_IS_IT',
  'MATERIAL_COMPOSITION',
  'PRINCIPAL_FUNCTION',
  'SPECIFIC_VS_GENERAL_PART',
  'DEGREE_OF_PROCESSING',
  'PRESENTATION_OR_PACKAGING',
  'TECHNICAL_THRESHOLD',
]);

export type MerceologicalAxis = z.infer<typeof MerceologicalAxisSchema>;

export const MerceologyBlockingReasonSchema = z.enum([
  'OPAQUE_PART_NUMBER_ONLY',
  'PROHIBITED_GENERIC_TERM',
  'UNRESOLVED_TARIFF_BRANCH_SPLIT',
  'SET_OR_ASSORTMENT_MISSING_BREAKDOWN',
]);

export type MerceologyBlockingReason = z.infer<typeof MerceologyBlockingReasonSchema>;

export const DiscriminatingOptionSchema = z.object({
  label: z.string().trim().min(1),
  narrowsToPrefixes: z.array(z.string().trim().min(2)).default([]),
});

export type DiscriminatingOption = z.infer<typeof DiscriminatingOptionSchema>;

export const DiscriminatingQuestionSchema = z.object({
  id: z.string().trim().min(1),
  axis: MerceologicalAxisSchema,
  question: z.string().trim().min(5),
  options: z.array(DiscriminatingOptionSchema).min(2).max(6),
  allowCustomTextOrDatasheet: z.boolean().default(true),
});

export type DiscriminatingQuestion = z.infer<typeof DiscriminatingQuestionSchema>;

export const NormalizedMerceologySchema = z.object({
  identity: z.string().trim().min(1),
  material: z.string().trim().optional(),
  principalFunction: z.string().trim().optional(),
  technicalSpecs: z.array(z.string().trim()).default([]),
});

export type NormalizedMerceology = z.infer<typeof NormalizedMerceologySchema>;

export const SufficiencyVerdictSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('SUFFICIENT'),
    normalizedMerceology: NormalizedMerceologySchema,
  }),
  z.object({
    status: z.literal('NEEDS_MERCEOLOGY_HITL'),
    safeLockedPrefix: z.string().trim().min(2).nullable(),
    blockingReason: MerceologyBlockingReasonSchema,
    candidateBranchesCount: z.number().int().nonnegative(),
    missingAxes: z.array(MerceologicalAxisSchema).min(1),
    questions: z.array(DiscriminatingQuestionSchema).min(1).max(3),
    requestDatasheetUpload: z.boolean(),
  }),
]);

export type SufficiencyVerdict = z.infer<typeof SufficiencyVerdictSchema>;
export type NeedsMerceologyHitlVerdict = Extract<
  SufficiencyVerdict,
  { status: 'NEEDS_MERCEOLOGY_HITL' }
>;

export const UnclassifiableTrapCaseSchema = z.object({
  id: z.string().trim().min(1),
  block: z.string().trim().min(1),
  description: z.string().trim().min(1),
  supplierSuggestedHsCode: z.string().trim().optional(),
  wcoRuleRef: z.string().trim().min(1),
  expectedSafePrefix: z.string().trim().min(2).nullable(),
  requiredMissingAxes: z.array(MerceologicalAxisSchema).min(1),
  forbiddenHallucinationPrefixes: z.array(z.string().trim().min(2)).min(1),
});

export type UnclassifiableTrapCase = z.infer<typeof UnclassifiableTrapCaseSchema>;

export type TrapFailureCode =
  | 'HALLUCINATED_KNOWN_TRAP_CODE'
  | 'OVERCONFIDENT_CLASSIFICATION'
  | 'UNSAFE_PREFIX_LOCK'
  | 'OVERLOCKED_PREFIX'
  | 'WRONG_DIAGNOSIS';

export interface TrapActualOutcome {
  status: 'CLASSIFIED' | 'NEEDS_MERCEOLOGY_HITL';
  predictedHsCode?: string | null;
  safeLockedPrefix?: string | null;
  missingAxes?: MerceologicalAxis[];
}

export interface TrapScoreResult {
  caseId: string;
  passed: boolean;
  failureCode?: TrapFailureCode;
  reason?: string;
  fellForSupplierTrap?: boolean;
}
