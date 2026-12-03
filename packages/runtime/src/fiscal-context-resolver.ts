import {
  isTemporallyValid,
  type ExchangeRateSnapshot,
  type FiscalContextResolverPort,
  type JurisdictionScheduleSnapshot,
  type ResolveExchangeRateParams,
  type ResolveScheduleParams,
  type TaxComponentRule,
} from '@tariffos/agent';
import { prisma } from '@tariffos/database';
import { getCachedBcvRates, type CachedBcvRatesResponse } from './bcv/index.js';
import { buildHsCodeLookupVariants } from './prisma-ports/prisma-tariff-verify.js';

export interface TariffScheduleRowLike {
  hsCode: string;
  adValorem?: number | null;
  iva?: number | null;
  customsFee?: number | null;
  validFromDate?: Date | null;
  validToDate?: Date | null;
}

export interface PrismaFiscalContextResolverDeps {
  findTariffRow?: (
    countryCode: string,
    variants: string[],
  ) => Promise<TariffScheduleRowLike | null>;
  getBcvRates?: () => Promise<Pick<CachedBcvRatesResponse, 'rates'>>;
}

const FALLBACK_EFFECTIVE_FROM = '2024-01-01';
const USD_POLICY = {
  code: 'USD',
  minorUnits: 2,
  stepPrecision: 6,
  roundingMode: 'HALF_UP' as const,
};

function settlementCurrencyForJurisdiction(countryCode: string): typeof USD_POLICY {
  if (countryCode.startsWith('VE')) {
    return { ...USD_POLICY, code: 'VES' };
  }
  return USD_POLICY;
}

function toIsoDay(date?: Date | null): string | undefined {
  return date ? date.toISOString().slice(0, 10) : undefined;
}

/**
 * Prisma-backed `FiscalContextResolverPort` resolving tariff schedules from
 * `NationalTariff` and official FX rates from `getCachedBcvRates()`.
 */
export function createPrismaFiscalContextResolver(
  deps: PrismaFiscalContextResolverDeps = {},
): FiscalContextResolverPort {
  const findTariffRow =
    deps.findTariffRow ??
    (async (countryCode: string, variants: string[]) =>
      prisma.nationalTariff.findFirst({
        where: {
          countryCode,
          hsCode: { in: variants },
          isActive: true,
          isDerogated: false,
        },
        select: {
          hsCode: true,
          adValorem: true,
          iva: true,
          customsFee: true,
          validFromDate: true,
          validToDate: true,
        },
      }));
  const loadBcvRates = deps.getBcvRates ?? getCachedBcvRates;

  return {
    async resolveScheduleAtDate(
      params: ResolveScheduleParams,
    ): Promise<JurisdictionScheduleSnapshot | null> {
      const countryCode = params.jurisdictionCode.trim().slice(0, 2).toUpperCase();
      const variants = buildHsCodeLookupVariants(params.tariffCode);
      const row = await findTariffRow(countryCode, variants);
      if (!row) return null;

      const effectiveFrom = toIsoDay(row.validFromDate) ?? FALLBACK_EFFECTIVE_FROM;
      const effectiveTo = toIsoDay(row.validToDate);
      if (!isTemporallyValid(params.calculationDate, effectiveFrom, effectiveTo)) {
        return null;
      }

      const taxes: TaxComponentRule[] = [
        {
          taxCode: 'AD_VALOREM',
          label: 'Ad Valorem',
          sequence: 1,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'AD_VALOREM',
          rate: String(row.adValorem ?? 0),
        },
      ];
      if (typeof row.customsFee === 'number') {
        taxes.push({
          taxCode: 'CUSTOMS_FEE',
          label: 'Tasa Aduanera',
          sequence: 2,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'AD_VALOREM',
          rate: String(row.customsFee),
        });
      }
      taxes.push({
        taxCode: 'IVA',
        label: 'IVA',
        sequence: 3,
        baseSelector: 'ACCUMULATED',
        formula: 'AD_VALOREM',
        rate: String(row.iva ?? 16),
      });

      return {
        jurisdictionCode: countryCode,
        scheduleVersionId: `${countryCode.toLowerCase()}-${row.hsCode}`,
        tariffCode: row.hsCode,
        effectiveFrom,
        ...(effectiveTo ? { effectiveTo } : {}),
        valuationBasis: countryCode === 'US' ? 'FOB' : 'CIF',
        valuationCurrency: USD_POLICY,
        settlementCurrency: settlementCurrencyForJurisdiction(countryCode),
        taxes,
        preferences: [],
      };
    },

    async resolveExchangeRateAtDate(
      params: ResolveExchangeRateParams,
    ): Promise<ExchangeRateSnapshot | null> {
      const from = params.fromCurrency.trim().toUpperCase();
      const to = params.toCurrency.trim().toUpperCase();
      if (from === to) {
        return {
          sourceAuthority: 'IDENTITY',
          fromCurrency: from,
          toCurrency: to,
          rate: '1',
          publishedAt: params.calculationDate,
          effectiveFrom: params.calculationDate,
        };
      }

      const pair = `${from}/${to}` as keyof CachedBcvRatesResponse['rates'];
      if (pair !== 'USD/VES' && pair !== 'EUR/VES') return null;

      const bcv = await loadBcvRates();
      const quote = bcv.rates[pair];
      if (!quote || quote.rate <= 0) return null;

      const publishedDay = quote.valueDate.slice(0, 10) || params.calculationDate;
      return {
        sourceAuthority: 'BCV',
        fromCurrency: from,
        toCurrency: to,
        rate: String(quote.rate),
        publishedAt: publishedDay,
        effectiveFrom: publishedDay <= params.calculationDate ? publishedDay : params.calculationDate,
      };
    },
  };
}
