import type { IncotermCode } from '@tariffos/shared-types';
import { stableStringify } from '../util/stable-stringify.js';
import { calculateFullDuties, EngineDecimal } from './duties.js';
import { roundMoney } from './duty-adapters.js';
import { auditTariffAgainstOfficialSchedule } from './tariff-validator.js';
import type {
  DeterministicTariffBatchInput,
  DeterministicTariffBatchItemInput,
  DeterministicTariffBatchItemResult,
  DeterministicTariffBatchResult,
} from './deterministic-tariff-batch-types.js';

export type {
  DeterministicTariffBatchInput,
  DeterministicTariffBatchItemInput,
  DeterministicTariffBatchItemResult,
  DeterministicTariffBatchResult,
  DeterministicTariffBatchTotals,
} from './deterministic-tariff-batch-types.js';

export const DETERMINISTIC_ENGINE_VERSION = 'haforis-duty-v2.0.0';

const DEFAULT_JURISDICTION_ID = 'VE';
const DEFAULT_INCOTERM: IncotermCode = 'CIF';
const DEFAULT_IVA_RATE_VE = 16;
const DEFAULT_CUSTOMS_FEE_RATE_VE = 1;
const ZERO = new EngineDecimal(0);

async function sha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function toFiniteNonNegative(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function resolveInvoiceAmount(item: DeterministicTariffBatchItemInput): {
  quantity: number;
  unitValue: number;
  invoiceAmount: number;
} {
  const quantity = toFiniteNonNegative(item.quantity, 1);
  const qtyDec = new EngineDecimal(quantity > 0 ? quantity : 1);

  if (typeof item.totalValue === 'number' && Number.isFinite(item.totalValue) && item.totalValue >= 0) {
    const totalDec = new EngineDecimal(item.totalValue);
    const unitDec = totalDec.dividedBy(qtyDec);
    return {
      quantity: qtyDec.toNumber(),
      unitValue: roundMoney(unitDec),
      invoiceAmount: roundMoney(totalDec),
    };
  }

  const unitValue = toFiniteNonNegative(item.unitValue, 0);
  const unitDec = new EngineDecimal(unitValue);
  const totalDec = unitDec.times(qtyDec);
  return {
    quantity: qtyDec.toNumber(),
    unitValue: roundMoney(unitDec),
    invoiceAmount: roundMoney(totalDec),
  };
}

/**
 * Pure deterministic tariff batch resolver shared across `/scanner`, REST API, and workspace.
 * Computes canonical SHA-256 `inputHash`, `engineVersion`, and `EngineDecimal` duty totals.
 */
export async function resolveDeterministicTariffBatch(
  input: DeterministicTariffBatchInput,
): Promise<DeterministicTariffBatchResult> {
  const jurisdictionId = (input.jurisdictionId ?? DEFAULT_JURISDICTION_ID).trim().toUpperCase() || DEFAULT_JURISDICTION_ID;
  const incoterm = input.incoterm ?? DEFAULT_INCOTERM;
  const defaultIva = jurisdictionId === 'VE' ? DEFAULT_IVA_RATE_VE : 0;
  const defaultFee = jurisdictionId === 'VE' ? DEFAULT_CUSTOMS_FEE_RATE_VE : 0;

  const canonicalInput = {
    engineVersion: DETERMINISTIC_ENGINE_VERSION,
    jurisdictionId,
    incoterm,
    evaluationDate: input.evaluationDate ?? null,
    items: input.items.map((item) => ({
      lineNumber: item.lineNumber,
      sku: item.sku ?? null,
      hsCode: (item.hsCode ?? '').trim(),
      originCode: (item.originCode ?? '').trim().toUpperCase(),
      quantity: item.quantity ?? 1,
      unitValue: item.unitValue ?? null,
      totalValue: item.totalValue ?? null,
      adValoremRate: item.adValoremRate ?? 0,
      ivaRate: item.ivaRate ?? defaultIva,
      customsFeeRate: item.customsFeeRate ?? defaultFee,
      exchangeRate: item.exchangeRate ?? 1,
      applyExemption: Boolean(item.applyExemption),
      hasCertificateOfOrigin: Boolean(item.hasCertificateOfOrigin),
    })),
  };

  const inputHash = await sha256Hex(stableStringify(canonicalInput));

  let customsAcc = ZERO;
  let adValoremAcc = ZERO;
  let antidumpingAcc = ZERO;
  let customsFeeAcc = ZERO;
  let vatAcc = ZERO;
  let totalTaxesAcc = ZERO;
  let landedCostAcc = ZERO;

  const items: DeterministicTariffBatchItemResult[] = input.items.map((item) => {
    const hsCode = (item.hsCode ?? '').trim();
    const originCode = (item.originCode ?? '').trim().toUpperCase();
    const { quantity, unitValue, invoiceAmount } = resolveInvoiceAmount(item);
    const adValoremRate = toFiniteNonNegative(item.adValoremRate, 0);
    const ivaRate = toFiniteNonNegative(item.ivaRate, defaultIva);
    const customsFeeRate = toFiniteNonNegative(item.customsFeeRate, defaultFee);

    const duties = calculateFullDuties({
      jurisdictionId,
      hsCode,
      originCode,
      incoterm,
      invoiceAmount,
      originChargesAmount: toFiniteNonNegative(item.originChargesAmount, 0),
      freightAmount: toFiniteNonNegative(item.freightAmount, 0),
      insuranceAmount: toFiniteNonNegative(item.insuranceAmount, 0),
      baseAdValoremPercent: adValoremRate,
      vatPercent: ivaRate,
      customsFeePercent: customsFeeRate,
      exchangeRate: toFiniteNonNegative(item.exchangeRate, 1) || 1,
      applyExemption: Boolean(item.applyExemption),
      hasCertificateOfOrigin: Boolean(item.hasCertificateOfOrigin),
      preferentialDiscountOverridePercent: item.preferentialDiscountOverridePercent,
      applyAntidumping: Boolean(item.applyAntidumping),
      antidumpingPercent: toFiniteNonNegative(item.antidumpingPercent, 0),
    });

    customsAcc = customsAcc.plus(duties.customsValue);
    adValoremAcc = adValoremAcc.plus(duties.adValoremAmount);
    antidumpingAcc = antidumpingAcc.plus(duties.antidumpingAmount);
    customsFeeAcc = customsFeeAcc.plus(duties.customsFeeAmount);
    vatAcc = vatAcc.plus(duties.vatAmount);
    totalTaxesAcc = totalTaxesAcc.plus(duties.totalTaxes);
    landedCostAcc = landedCostAcc.plus(duties.landedCost);

    const audit =
      item.officialRecord !== undefined
        ? auditTariffAgainstOfficialSchedule(
            {
              proposedHsCode: hsCode,
              proposedAdValoremRate: item.adValoremRate,
              proposedIvaRate: item.ivaRate,
            },
            item.officialRecord,
          )
        : undefined;

    return {
      lineNumber: item.lineNumber,
      ...(item.sku ? { sku: item.sku } : {}),
      ...(item.description ? { description: item.description } : {}),
      hsCode,
      originCode,
      quantity,
      unitValue,
      invoiceAmount,
      duties,
      ...(audit ? { audit } : {}),
    };
  });

  return {
    engineVersion: DETERMINISTIC_ENGINE_VERSION,
    inputHash,
    jurisdictionId,
    incoterm,
    itemCount: items.length,
    items,
    totals: {
      customsValue: roundMoney(customsAcc),
      adValoremAmount: roundMoney(adValoremAcc),
      antidumpingAmount: roundMoney(antidumpingAcc),
      customsFeeAmount: roundMoney(customsFeeAcc),
      vatAmount: roundMoney(vatAcc),
      totalTaxes: roundMoney(totalTaxesAcc),
      landedCost: roundMoney(landedCostAcc),
    },
  };
}
