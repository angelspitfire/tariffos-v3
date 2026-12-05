import { z } from 'zod';
import { A2UIPermitItemSchema } from './a2ui-inline.js';
import { A2UIMerceologicalSheetSchema } from './a2ui-merceology.js';
import {
  A2UIClassificationFlagSchema,
  A2UIRejectedAlternativeSchema,
  A2UIRgiPathStepSchema,
  BatchItemCandidateSchema,
  FiscalOptimizationProposalSchema,
  HitlClarifyingQuestionSchema,
  type A2UIClassificationFlag,
  type A2UIRejectedAlternative,
  type A2UIRgiPathStep,
  type BatchItemCandidate,
  type HitlClarifyingQuestion,
} from './a2ui-shared.js';

export {
  A2UIClassificationFlagSchema,
  A2UIPermitItemSchema,
  A2UIRejectedAlternativeSchema,
  A2UIRgiPathStepSchema,
  BatchItemCandidateSchema,
  FiscalOptimizationProposalSchema,
  HitlClarifyingQuestionSchema,
  type A2UIClassificationFlag,
  type A2UIRejectedAlternative,
  type A2UIRgiPathStep,
  type BatchItemCandidate,
  type HitlClarifyingQuestion,
};

export const A2UIBatchItemSchema = z.object({
  lineNumber: z.number().int().positive(),
  skuOrRef: z.string().optional(),
  description: z.string(),
  sourceDoc: z.string(),
  quantityText: z.string(),
  fobValue: z.number(),
  currencyCode: z.string(),
  hsCode: z.string(),
  adValoremPercent: z.number(),
  vatPercent: z.number(),
  legalRegime: z.string(),
  status: z.enum(['classified', 'needs_review']),
  workflowItemState: z.enum(['classified', 'proposed_review']).optional(),
  merceologyStatus: z.literal('PENDING_MERCEOLOGY').optional(),
  notes: z.string().optional(),
  confidenceLevel: z.enum(['Alto', 'Medio', 'Bajo']).optional(),
  confidencePct: z.number().optional(),
  confidenceReason: z.string().optional(),
  merceologicalSheet: A2UIMerceologicalSheetSchema.optional(),
  candidates: z.array(BatchItemCandidateSchema).optional(),
  clarifyingQuestions: z.array(HitlClarifyingQuestionSchema).optional(),
  operatorAnswers: z.record(z.string(), z.string()).optional(),
  rgiPath: z.array(A2UIRgiPathStepSchema).optional(),
  rejectedAlternatives: z.array(A2UIRejectedAlternativeSchema).optional(),
  flags: z.array(A2UIClassificationFlagSchema).optional(),
  officialDescription: z.string().optional(),
  statisticalUnit: z.string().optional(),
  legalNotes: z.array(z.string()).optional(),
  technicalSpecs: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  permits: z.array(z.object({ code: z.string(), name: z.string(), organism: z.string() })).optional(),
  ntmRequirements: z.array(A2UIPermitItemSchema).optional(),
  fiscalProposals: z.array(FiscalOptimizationProposalSchema).optional(),
  unresolved: z.array(z.string()).optional(),
});

export const A2UIBatchManifestComponentSchema = z.object({
  type: z.literal('batch_manifest'),
  id: z.string(),
  title: z.string(),
  documentReference: z.string().optional(),
  documentDate: z.string().optional(),
  shipper: z.string().optional(),
  consignee: z.string().optional(),
  countryOfOrigin: z.string().optional(),
  routeOrIncoterm: z.string().optional(),
  totalDeclaredValue: z.string().optional(),
  currencyCode: z.string(),
  items: z.array(A2UIBatchItemSchema),
});

export type A2UIBatchItem = z.infer<typeof A2UIBatchItemSchema>;
export type A2UIBatchManifestComponent = z.infer<typeof A2UIBatchManifestComponentSchema>;
