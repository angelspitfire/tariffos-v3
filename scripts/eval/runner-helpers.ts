import {
  classifyEvalFailure,
  summarizeEvalResults,
  type EvalCaseResult,
  type GoldenCase,
  type PipelinePorts,
} from '@tariffos/agent';
import { formatHsCode, type ClassificationLinePayload } from '@tariffos/shared-types';
import {
  loadEvalGoldenSet,
  parseEvalFlags,
  type EvalCliFlags,
  type EvalProviderFlag,
} from './cli-flags';
import { isRateLimitError } from './openrouter-fallback';
import { logProgress, type ClarifySummaryReport, type EvalMissRow } from './report';

export {
  isRateLimitError,
  loadEvalGoldenSet,
  parseEvalFlags,
  type EvalCliFlags,
  type EvalProviderFlag,
};

const DEFAULT_RETRY_DELAYS_MS = [8_000, 20_000] as const;
const RATE_LIMIT_RETRY_DELAYS_MS = [20_000, 45_000, 65_000] as const;

export interface ClarifyCaseResult {
  id: string;
  hsCode: string;
  verifiedAgainstDb: boolean;
  clarified: boolean;
  expectsClarification: boolean;
  clarifiedOrLowConf: boolean;
  alternativesCount: number;
}

export async function runRetrievalOnlyCases(
  classifyCases: Array<GoldenCase & { expectedHs10: string }>,
  ports: PipelinePorts,
  countryCode: string,
): Promise<EvalCaseResult[]> {
  const results: EvalCaseResult[] = [];
  for (let idx = 0; idx < classifyCases.length; idx += 1) {
    const item = classifyCases[idx]!;
    const t0 = performance.now();
    const retrieved = await ports.searchTariffCandidates(countryCode, item.query);
    const codes = retrieved.map((c) => c.hsCode);
    const ms = Math.round(performance.now() - t0);
    const formattedTop = codes[0] ? formatHsCode(codes[0]) : null;
    logProgress(idx + 1, classifyCases.length, item.id, `-> ${formattedTop ?? 'none'} (${ms}ms)`);
    results.push({
      id: item.id,
      query: item.query,
      expectedHs10: item.expectedHs10,
      acceptableHs10: item.acceptableHs10,
      predictedHs: formattedTop,
      retrievedHsCodes: codes,
      latencyMs: ms,
    });
  }
  return results;
}

export function summarizeByBlock(
  classifyCases: Array<GoldenCase & { expectedHs10: string }>,
  results: EvalCaseResult[],
) {
  const blockById = new Map(classifyCases.map((c) => [c.id, c.block ?? 'default']));
  return {
    blockById,
    byBlock: Object.fromEntries(
      Array.from(new Set(blockById.values())).map((blockName) => [
        blockName,
        summarizeEvalResults(results.filter((r) => blockById.get(r.id) === blockName)),
      ]),
    ),
  };
}

export function collectEvalMisses(
  results: EvalCaseResult[],
  blockById: Map<string, string>,
  retrievalOnly: boolean,
): EvalMissRow[] {
  const misses: EvalMissRow[] = [];
  for (const r of results) {
    const verdict = classifyEvalFailure({
      expectedHs10: r.expectedHs10,
      acceptableHs10: r.acceptableHs10,
      predictedHs: r.predictedHs,
      retrievedHsCodes: r.retrievedHsCodes,
      retrievalOnly,
    });
    if (!verdict.isMiss) continue;
    misses.push({
      id: r.id,
      block: blockById.get(r.id) ?? 'default',
      query: r.query,
      expected: formatHsCode(r.expectedHs10),
      got: r.predictedHs ? formatHsCode(r.predictedHs) : null,
      stage: verdict.stage,
      inPool: verdict.inPool,
    });
  }
  return misses;
}

export function toClarifyCaseResult(
  line: ClassificationLinePayload,
  fixture: GoldenCase | undefined,
  confThreshold: number,
): ClarifyCaseResult {
  return {
    id: line.lineId,
    hsCode: line.hsCode,
    verifiedAgainstDb: line.verifiedAgainstDb,
    clarified: line.unresolved.length > 0,
    expectsClarification: (fixture?.missingCriticalParams?.length ?? 0) > 0,
    clarifiedOrLowConf:
      line.confidencePct < confThreshold || line.confidenceLevel !== 'Alto' || line.unresolved.length > 0,
    alternativesCount: line.alternatives.length,
  };
}

export function toFailedClarifyCaseResult(fixture: GoldenCase): ClarifyCaseResult {
  return {
    id: fixture.id,
    hsCode: 'FAILED',
    verifiedAgainstDb: false,
    clarified: false,
    expectsClarification: (fixture.missingCriticalParams?.length ?? 0) > 0,
    clarifiedOrLowConf: false,
    alternativesCount: 0,
  };
}

export function summarizeClarifyResults(
  clarifyResults: ClarifyCaseResult[],
): ClarifySummaryReport | undefined {
  if (clarifyResults.length === 0) return undefined;
  const total = clarifyResults.length;
  const pct = (count: number) => Number(((count / total) * 100).toFixed(1));
  return {
    total,
    clarifiedPct: pct(clarifyResults.filter((r) => r.clarified).length),
    clarifiedOrLowConfPct: pct(clarifyResults.filter((r) => r.clarifiedOrLowConf).length),
    verifiedAgainstDbPct: pct(clarifyResults.filter((r) => r.verifiedAgainstDb).length),
    avgAlternatives: Number((clarifyResults.reduce((acc, r) => acc + r.alternativesCount, 0) / total).toFixed(1)),
    overconfidentCases: clarifyResults.filter((r) => !r.clarifiedOrLowConf).map((r) => r.id),
    unclarifiedCases: clarifyResults.filter((r) => r.expectsClarification && !r.clarified).map((r) => r.id),
    unverifiedCases: clarifyResults.filter((r) => !r.verifiedAgainstDb).map((r) => ({ id: r.id, hsCode: r.hsCode })),
  };
}

export function sleepMs(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export async function runWithSingleRetry(
  id: string,
  fn: () => Promise<ClassificationLinePayload | undefined>,
  retryDelaysMs: readonly number[] = DEFAULT_RETRY_DELAYS_MS,
  rateLimitDelaysMs: readonly number[] = RATE_LIMIT_RETRY_DELAYS_MS,
): Promise<{ line: ClassificationLinePayload | undefined; latencyMs: number }> {
  let genericFailures = 0;
  let rateLimitFailures = 0;
  while (true) {
    const attemptStart = performance.now();
    try {
      const line = await fn();
      return { line, latencyMs: Math.round(performance.now() - attemptStart) };
    } catch (err: unknown) {
      const rateLimited = isRateLimitError(err);
      const schedule = rateLimited ? rateLimitDelaysMs : retryDelaysMs;
      const used = rateLimited ? rateLimitFailures++ : genericFailures++;
      if (used >= schedule.length) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`\n[WARN] Fallo en ${id} tras ${genericFailures + rateLimitFailures} intentos: ${msg}\n`);
        return { line: undefined, latencyMs: Math.round(performance.now() - attemptStart) };
      }
      const delay = schedule[used] ?? 0;
      if (rateLimited) {
        process.stderr.write(`[RATE-LIMIT] ${id} intento ${genericFailures + rateLimitFailures}: esperando ${Math.round(delay / 1000)}s...\n`);
      }
      await sleepMs(delay);
    }
  }
}
