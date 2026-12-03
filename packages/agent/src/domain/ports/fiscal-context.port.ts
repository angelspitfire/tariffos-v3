import type {
  ExchangeRateSnapshot,
  IsoDateStr,
  JurisdictionScheduleSnapshot,
} from '../../lib/pipeline/duty-v2-types.js';
import { isTemporallyValid } from '../../lib/pipeline/duty-valuation.js';

export interface ResolveScheduleParams {
  jurisdictionCode: string;
  tariffCode: string;
  calculationDate: IsoDateStr;
}

export interface ResolveExchangeRateParams {
  fromCurrency: string;
  toCurrency: string;
  calculationDate: IsoDateStr;
  jurisdictionCode?: string;
}

/**
 * Hexagonal port for resolving jurisdiction fiscal schedules and official
 * exchange rates valid on a specific `calculationDate`.
 */
export interface FiscalContextResolverPort {
  resolveScheduleAtDate(
    params: ResolveScheduleParams,
  ): Promise<JurisdictionScheduleSnapshot | null>;
  resolveExchangeRateAtDate(
    params: ResolveExchangeRateParams,
  ): Promise<ExchangeRateSnapshot | null>;
}

function compactDigits(code: string): string {
  return code.replace(/[^0-9]/g, '');
}

/** Deterministic in-memory adapter for offline execution and integration tests. */
export class InMemoryFiscalContextResolver implements FiscalContextResolverPort {
  private readonly schedules: readonly JurisdictionScheduleSnapshot[];
  private readonly exchangeRates: readonly ExchangeRateSnapshot[];

  constructor(seed?: {
    schedules?: readonly JurisdictionScheduleSnapshot[];
    exchangeRates?: readonly ExchangeRateSnapshot[];
  }) {
    this.schedules = seed?.schedules ?? [];
    this.exchangeRates = seed?.exchangeRates ?? [];
  }

  async resolveScheduleAtDate(
    params: ResolveScheduleParams,
  ): Promise<JurisdictionScheduleSnapshot | null> {
    const targetDigits = compactDigits(params.tariffCode);
    const targetJur = params.jurisdictionCode.trim().toUpperCase();
    return (
      this.schedules.find(
        (s) =>
          s.jurisdictionCode.toUpperCase() === targetJur &&
          compactDigits(s.tariffCode) === targetDigits &&
          isTemporallyValid(params.calculationDate, s.effectiveFrom, s.effectiveTo),
      ) ?? null
    );
  }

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
    return (
      this.exchangeRates.find(
        (fx) =>
          fx.fromCurrency.toUpperCase() === from &&
          fx.toCurrency.toUpperCase() === to &&
          isTemporallyValid(params.calculationDate, fx.effectiveFrom, fx.effectiveTo),
      ) ?? null
    );
  }
}
