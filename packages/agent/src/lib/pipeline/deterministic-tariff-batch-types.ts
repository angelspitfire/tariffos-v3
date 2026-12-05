import type { IncotermCode } from '@tariffos/shared-types';
import type { DutyEngineResult } from './duty-types.js';
import type { TariffAuditResult } from './tariff-validator.js';
import type { TariffCandidateRecord } from './types.js';

export interface DeterministicTariffBatchItemInput {
  lineNumber: number;
  sku?: string;
  description?: string;
  hsCode?: string;
  originCode?: string;
  quantity?: number;
  unitValue?: number;
  totalValue?: number;
  originChargesAmount?: number;
  freightAmount?: number;
  insuranceAmount?: number;
  adValoremRate?: number;
  ivaRate?: number;
  customsFeeRate?: number;
  exchangeRate?: number;
  applyExemption?: boolean;
  hasCertificateOfOrigin?: boolean;
  preferentialDiscountOverridePercent?: number | null;
  applyAntidumping?: boolean;
  antidumpingPercent?: number;
  officialRecord?: TariffCandidateRecord | null;
}

export interface DeterministicTariffBatchInput {
  jurisdictionId?: string;
  incoterm?: IncotermCode;
  evaluationDate?: string;
  items: ReadonlyArray<DeterministicTariffBatchItemInput>;
}

export interface DeterministicTariffBatchItemResult {
  lineNumber: number;
  sku?: string;
  description?: string;
  hsCode: string;
  originCode: string;
  quantity: number;
  unitValue: number;
  invoiceAmount: number;
  duties: DutyEngineResult;
  audit?: TariffAuditResult;
}

export interface DeterministicTariffBatchTotals {
  customsValue: number;
  adValoremAmount: number;
  antidumpingAmount: number;
  customsFeeAmount: number;
  vatAmount: number;
  totalTaxes: number;
  landedCost: number;
}

export interface DeterministicTariffBatchResult {
  engineVersion: string;
  inputHash: string;
  jurisdictionId: string;
  incoterm: IncotermCode;
  itemCount: number;
  items: DeterministicTariffBatchItemResult[];
  totals: DeterministicTariffBatchTotals;
}
