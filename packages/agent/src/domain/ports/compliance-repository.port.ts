import type { ActiveExemption } from '@tariffos/shared-types';
import type { IsoDateStr } from '../../lib/pipeline/duty-v2-types.js';

export interface TariffPermitRequirementRecord {
  code: string;
  agency: string;
  description: string;
  mandatory: boolean;
}

/**
 * Hexagonal repository port for non-tariff measures (permits, legal regimes)
 * and temporally valid statutory exemptions.
 */
export interface ComplianceRepositoryPort {
  listPermitRequirements(
    countryCode: string,
    hsCode: string,
  ): Promise<TariffPermitRequirementRecord[]>;
  findActiveExemptionAtDate(
    countryCode: string,
    hsCode: string,
    calculationDate: IsoDateStr,
  ): Promise<ActiveExemption | null>;
}
