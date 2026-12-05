import type {
  ActiveExemption,
  AttributeProvenance,
  ClassificationLinePayload,
  ComplianceFlag,
  MerceologicalAttributeKey,
  RgiStep,
  ClassificationAlternative,
  RejectedAlternative,
  StreamProgressEvent,
  UnresolvedItem,
} from '@tariffos/shared-types';
import type { DecisionProvider } from '../decision/provider.js';
import type { FiscalAdvisorPort } from './fiscal-advisor.js';
import type { NtmDisambiguator } from './ntm-engine.js';
export { HIGH_CONFIDENCE_THRESHOLD, MEDIUM_CONFIDENCE_THRESHOLD } from './thresholds.js';

export const DEFAULT_MAX_WEB_GROUNDING_STANDARD = 12;
export const SHORT_DESCRIPTION_WORD_THRESHOLD = 4;
export const MAX_CANDIDATES_FOR_LLM = 36;

export interface InvoiceItemInput {
  lineId: string;
  sku?: string;
  description: string;
  originCountry: string;
  cifValue: number;
  quantity?: number;
  unit?: string;
  brokerNote?: string;
  imageDataUrls?: string[];
}

export interface TariffCandidateRecord {
  hsCode: string;
  description: string;
  adValoremRate: number;
  ivaRate: number;
  unit: string;
  legalRegime?: string | null;
  prohibited?: boolean;
  permits?: string[];
  score?: number;
  customsFeeRate?: number;
  baseAdValoremRate?: number;
  tariffExceptionCode?: string;
  isBK?: boolean;
  isBIT?: boolean;
  activeExemption?: ActiveExemption;
}

export interface LegalNoteRecord {
  ref: string;
  text: string;
  chapter?: string;
}

export interface SkuPrecedentRecord {
  hsCode: string;
  officialDescription: string;
  confidencePct: number;
  approvedByBroker: boolean;
}

export interface RgiModelOutput {
  hsCode: string;
  confidenceLevel: 'Alto' | 'Medio' | 'Bajo';
  confidencePct: number;
  confidenceReason: string;
  rgiSteps: RgiStep[];
  alternatives: ClassificationAlternative[];
  rejected: RejectedAlternative[];
  flags: ComplianceFlag[];
  unresolved: UnresolvedItem[];
  merceologicalAttributes?: Partial<
    Record<MerceologicalAttributeKey, { value: string; provenance: AttributeProvenance }>
  >;
  modelUsed: string;
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface TariffQueryRewrite {
  saDescription: string;
  candidateHeadings4: string[];
  saTerms: string[];
}

/** Hexagonal ports injected into the unified classification pipeline. */
export interface PipelinePorts {
  decisionProvider?: DecisionProvider;
  findSkuPrecedent: (tenantId: string, skuOrDesc: string) => Promise<SkuPrecedentRecord | null>;
  searchTariffCandidates: (countryCode: string, query: string) => Promise<TariffCandidateRecord[]>;
  searchVectorCandidates?: (countryCode: string, query: string) => Promise<TariffCandidateRecord[]>;
  rewriteQueryForTariff?: (input: {
    description: string;
    countryCode: string;
  }) => Promise<TariffQueryRewrite | null>;
  expandSiblingSubheadings?: (
    countryCode: string,
    hsPrefixes: string[],
  ) => Promise<TariffCandidateRecord[]>;
  getLegalNotes: (countryCode: string, hsPrefix: string) => Promise<LegalNoteRecord[]>;
  verifyHsCode: (countryCode: string, hsCode: string) => Promise<TariffCandidateRecord | null>;
  runRgiReasoning: (input: {
    item: InvoiceItemInput;
    candidates: TariffCandidateRecord[];
    notes: LegalNoteRecord[];
    webContext?: string;
    deepMode: boolean;
    countryCode?: string;
    correctionFeedback?: string;
  }) => Promise<RgiModelOutput>;
  fetchWebSpecs?: (query: string) => Promise<string | null>;
  evaluateMerceologyGate?: (prompt: string) => Promise<unknown>;
  evaluateNtmPermits?: NtmDisambiguator;
  adviseFiscal?: FiscalAdvisorPort;
}

export interface PipelineRunOptions {
  tenantId: string;
  countryCode: string;
  deepMode?: boolean;
  skipDedup?: boolean;
  maxWebGrounding?: number;
  onProgress?: (event: StreamProgressEvent) => void;
}

export interface BatchPipelineResult {
  lines: ClassificationLinePayload[];
  stats: {
    totalLines: number;
    uniqueItems: number;
    blockedByPreGate: number;
    pendingMerceology?: number;
    tier0Hits: number;
    tier1Hits: number;
    tier2Hits: number;
    webGroundingUsed: number;
  };
}
