import type { TariffCandidateRecord } from '@tariffos/agent';
import { prisma } from '@tariffos/database';

const DEFAULT_AD_VALOREM_FALLBACK = 0;
const DEFAULT_IVA_FALLBACK = 16;
const DEFAULT_UNIT = 'u';
const EXPIRY_ALERT_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
const TRANSIENT_RETRY_DELAY_MS = 250;
const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017']);
const TRANSIENT_DB_ERROR_PATTERN =
  /can't reach database server|connection terminated|connection timeout|econnreset|etimedout|epipe|socket hang up/i;

function isTransientPrismaConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown };
  if (typeof rec.code === 'string' && TRANSIENT_PRISMA_CODES.has(rec.code)) return true;
  return typeof rec.message === 'string' && TRANSIENT_DB_ERROR_PATTERN.test(rec.message);
}

async function withSingleTransientRetry<T>(fn: () => Promise<T>, retryDelayMs: number): Promise<T> {
  try {
    return await fn();
  } catch (err: unknown) {
    if (!isTransientPrismaConnectionError(err)) throw err;
    if (retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
    return fn();
  }
}

export function buildHsCodeLookupVariants(hsCode: string): string[] {
  const trimmed = hsCode.trim();
  const compact = trimmed.replace(/[^0-9]/g, '');
  const variants = new Set<string>();
  if (trimmed) variants.add(trimmed);
  if (compact) variants.add(compact);
  if (compact.length === 10) {
    variants.add(
      `${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}.${compact.slice(8, 10)}`,
    );
  }
  return Array.from(variants);
}

export function buildHsScopeVariants(hsPrefix: string): string[] {
  const compact = hsPrefix.replace(/[^0-9]/g, '');
  if (compact.length < 4) return [];
  const variants = new Set<string>([
    compact.slice(0, 4),
    `${compact.slice(0, 2)}.${compact.slice(2, 4)}`,
  ]);
  if (compact.length >= 6) {
    variants.add(`${compact.slice(0, 4)}.${compact.slice(4, 6)}`);
    variants.add(`${compact.slice(0, 2)}.${compact.slice(2, 4)}.${compact.slice(4, 6)}`);
  }
  if (compact.length >= 8) {
    variants.add(`${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}`);
    variants.add(
      `${compact.slice(0, 2)}.${compact.slice(2, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}`,
    );
  }
  if (compact.length >= 10) {
    variants.add(
      `${compact.slice(0, 4)}.${compact.slice(4, 6)}.${compact.slice(6, 8)}.${compact.slice(8, 10)}`,
    );
  }
  return Array.from(variants);
}

export async function verifyHsCodeAgainstPrisma(
  countryCode: string,
  variants: string[],
  options: { retryDelayMs?: number } = {},
): Promise<TariffCandidateRecord | null> {
  const now = new Date();
  const retryDelayMs = options.retryDelayMs ?? TRANSIENT_RETRY_DELAY_MS;
  const exemptionDelegate = (
    prisma as unknown as {
      tariffExemptionRule?: {
        findFirst: (args: unknown) => Promise<{
          programCode: string;
          title: string;
          decreeRef: string;
          gazetteRef?: string | null;
          exemptAdValoremPct?: number | null;
          exemptVatPct?: number | null;
          requiredPermitCode?: string | null;
          conditionsSummary?: string | null;
          validToDate?: Date | null;
        } | null>;
      };
    }
  ).tariffExemptionRule;

  const [row, permits, exemption] = await withSingleTransientRetry(
    () =>
      Promise.all([
        prisma.nationalTariff.findFirst({
          where: {
            countryCode,
            hsCode: { in: variants },
            isActive: true,
            isDerogated: false,
          },
        }),
        prisma.hsPermitRequirement.findMany({
          where: { hsCode: { in: variants }, permitType: { countryCode } },
          include: { permitType: true },
        }),
        exemptionDelegate
          ? exemptionDelegate.findFirst({
              where: {
                countryCode,
                hsCode: { in: variants },
                isActive: true,
                validFromDate: { lte: now },
                OR: [{ validToDate: null }, { validToDate: { gte: now } }],
              },
            })
          : Promise.resolve(null),
      ]),
    retryDelayMs,
  );
  if (!row) return null;

  const rowExt = row as typeof row & {
    statisticalUnit?: string | null;
    baseAdValorem?: number | null;
    tariffExceptionCode?: string | null;
  };
  const validToIso = exemption?.validToDate
    ? exemption.validToDate.toISOString().slice(0, 10)
    : undefined;
  const expiringSoon = Boolean(
    exemption?.validToDate &&
      exemption.validToDate.getTime() - now.getTime() <= EXPIRY_ALERT_WINDOW_MS,
  );

  return {
    hsCode: row.hsCode,
    description: row.description,
    adValoremRate: row.adValorem ?? DEFAULT_AD_VALOREM_FALLBACK,
    ...(typeof rowExt.baseAdValorem === 'number'
      ? { baseAdValoremRate: rowExt.baseAdValorem }
      : {}),
    ...(rowExt.tariffExceptionCode
      ? { tariffExceptionCode: rowExt.tariffExceptionCode }
      : {}),
    ivaRate: row.iva ?? DEFAULT_IVA_FALLBACK,
    unit: rowExt.statisticalUnit?.trim() || DEFAULT_UNIT,
    legalRegime: row.legalNotes ?? undefined,
    prohibited: permits.some(
      (p: { permitType: { code: string } }) =>
        p.permitType.code === 'RL-1' || p.permitType.code === 'RL-2',
    ),
    permits: permits.map(
      (p: { permitType: { code: string; agency: string; name: string } }) =>
        `${p.permitType.code} (${p.permitType.agency}): ${p.permitType.name}`,
    ),
    customsFeeRate: row.customsFee ?? undefined,
    isBK: row.isBK,
    isBIT: row.isBIT,
    ...(exemption
      ? {
          activeExemption: {
            programCode: exemption.programCode,
            title: exemption.title,
            decreeRef: exemption.decreeRef,
            ...(exemption.gazetteRef ? { gazetteRef: exemption.gazetteRef } : {}),
            ...(typeof exemption.exemptAdValoremPct === 'number'
              ? { exemptAdValoremPct: exemption.exemptAdValoremPct }
              : {}),
            ...(typeof exemption.exemptVatPct === 'number'
              ? { exemptVatPct: exemption.exemptVatPct }
              : {}),
            ...(exemption.requiredPermitCode
              ? { requiredPermitCode: exemption.requiredPermitCode }
              : {}),
            ...(exemption.conditionsSummary
              ? { conditionsSummary: exemption.conditionsSummary }
              : {}),
            ...(validToIso ? { validToDate: validToIso } : {}),
            expiringSoon,
          },
        }
      : {}),
  };
}
