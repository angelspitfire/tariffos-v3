import type {
  ExchangeRateSnapshot,
  IsoDateStr,
  JurisdictionScheduleSnapshot,
} from '../../lib/pipeline/duty-v2-types.js';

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
