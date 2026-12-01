/**
 * Reproducible VE classification & hybrid retrieval evaluator.
 *
 * Usage:
 *   pnpm eval:classify --retrieval-only
 *   pnpm eval:classify --full --limit 10
 *   pnpm eval:classify --full --json
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EvalCaseResult, GoldenCase } from '@tariffos/agent';
import { formatHsCode } from '@tariffos/shared-types';
import { logProgress, printVisualReport, type ClarifySummaryReport, type EvalReportPayload } from './eval/report';
import { writeEvalReportFiles } from './eval/export-report';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  process.loadEnvFile?.(envPath);
}

const FULL_CHUNK_SIZE = 3;

interface CliFlags {
  retrievalOnly: boolean;
  jsonOutput: boolean;
  limit?: number;
  countryCode: string;
  datasetPath: string;
}

function parseFlags(argv: string[]): CliFlags {
  const retrievalOnly = argv.includes('--retrieval-only') || !argv.includes('--full');
  const jsonOutput = argv.includes('--json');
  const limitIdx = argv.indexOf('--limit');
  const limitVal = limitIdx >= 0 ? Number.parseInt(argv[limitIdx + 1] ?? '', 10) : Number.NaN;
  const countryIdx = argv.indexOf('--country');
  const countryCode = (countryIdx >= 0 ? argv[countryIdx + 1] : undefined) || 'VE';
  const datasetIdx = argv.indexOf('--dataset');
  const datasetPath =
    (datasetIdx >= 0 ? argv[datasetIdx + 1] : undefined) || 'scripts/eval/ve-golden-set.json';
  return {
    retrievalOnly,
    jsonOutput,
    limit: Number.isFinite(limitVal) && limitVal > 0 ? limitVal : undefined,
    countryCode,
    datasetPath,
  };
}

function loadGoldenSet(datasetArg: string, limit?: number): GoldenCase[] {
  const datasetPath = path.resolve(process.cwd(), datasetArg);
  const raw = JSON.parse(fs.readFileSync(datasetPath, 'utf8')) as GoldenCase[];
  return limit ? raw.slice(0, limit) : raw;
}

async function main(): Promise<void> {
  const [{ classifyInvoiceBatch, resolveEmbeddingModel, rgiModel, summarizeEvalResults }, { createPrismaPipelinePorts }] =
    await Promise.all([
      import('@tariffos/agent'),
      import('../apps/web/src/lib/agent/prisma-ports'),
    ]);

  const flags = parseFlags(process.argv.slice(2));
  const runStart = performance.now();
  const cases = loadGoldenSet(flags.datasetPath, flags.limit);
  const classifyCases = cases.filter(
    (c): c is GoldenCase & { expectedHs10: string } =>
      c.expectedBehavior !== 'clarify' && typeof c.expectedHs10 === 'string' && c.expectedHs10.length > 0,
  );
  const clarifyCases = cases.filter((c) => c.expectedBehavior === 'clarify');
  const ports = createPrismaPipelinePorts();
  const results: EvalCaseResult[] = [];
  const retrievedById = new Map<string, string[]>();

  for (let idx = 0; idx < classifyCases.length; idx += 1) {
    const item = classifyCases[idx]!;
    const t0 = performance.now();
    const retrieved = await ports.searchTariffCandidates(flags.countryCode, item.query);
    const codes = retrieved.map((c) => c.hsCode);
    const ms = Math.round(performance.now() - t0);
    retrievedById.set(item.id, codes);
    if (flags.retrievalOnly) {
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
    } else {
      logProgress(idx + 1, classifyCases.length, 'retrieval', `${item.id} (${ms}ms)`);
    }
  }

  let verifiedPct = 100;
  let modelUsed = flags.retrievalOnly ? resolveEmbeddingModel() : rgiModel(false);
  if (!flags.retrievalOnly && classifyCases.length > 0) {
    let verifiedTotal = 0;
    for (let i = 0; i < classifyCases.length; i += FULL_CHUNK_SIZE) {
      const chunk = classifyCases.slice(i, i + FULL_CHUNK_SIZE);
      const t0 = performance.now();
      const batch = await classifyInvoiceBatch(
        chunk.map((item) => ({
          lineId: item.id,
          description: item.query,
          originCountry: 'CN',
          cifValue: 1000,
        })),
        ports,
        { tenantId: 'eval-tenant', countryCode: flags.countryCode, deepMode: false },
      );
      const avgMs = Math.round((performance.now() - t0) / chunk.length);
      verifiedTotal += batch.lines.filter((l) => l.verifiedAgainstDb).length;
      if (batch.lines[0]?.modelUsed) modelUsed = batch.lines[0].modelUsed;
      const lineById = new Map(batch.lines.map((l) => [l.lineId, l]));
      for (const item of chunk) {
        const line = lineById.get(item.id);
        results.push({
          id: item.id,
          query: item.query,
          expectedHs10: item.expectedHs10,
          acceptableHs10: item.acceptableHs10,
          predictedHs: line?.hsCode ?? null,
          retrievedHsCodes: retrievedById.get(item.id) ?? [],
          latencyMs: avgMs,
        });
      }
      logProgress(Math.min(i + chunk.length, classifyCases.length), classifyCases.length, 'RGI full', `chunk ${avgMs}ms/item`);
    }
    verifiedPct = Number(((verifiedTotal / classifyCases.length) * 100).toFixed(1));
  }

  const clarifyResults: Array<{
    id: string;
    hsCode: string;
    verifiedAgainstDb: boolean;
    clarified: boolean;
    expectsClarification: boolean;
    clarifiedOrLowConf: boolean;
    alternativesCount: number;
  }> = [];

  if (!flags.retrievalOnly && clarifyCases.length > 0) {
    const clarifyCaseById = new Map(clarifyCases.map((c) => [c.id, c]));
    for (let i = 0; i < clarifyCases.length; i += 3) {
      const chunk = clarifyCases.slice(i, i + 3);
      const batch = await classifyInvoiceBatch(
        chunk.map((item) => ({
          lineId: item.id,
          description: item.query,
          originCountry: 'CN',
          cifValue: 1000,
        })),
        ports,
        { tenantId: 'eval-tenant', countryCode: flags.countryCode, deepMode: false },
      );
      logProgress(Math.min(i + chunk.length, clarifyCases.length), clarifyCases.length, 'clarify', 'chunk');
      for (const line of batch.lines) {
        const fixture = clarifyCaseById.get(line.lineId);
        const expectsClarification = (fixture?.missingCriticalParams?.length ?? 0) > 0;
        const clarified = line.unresolved.length > 0;
        clarifyResults.push({
          id: line.lineId,
          hsCode: line.hsCode,
          verifiedAgainstDb: line.verifiedAgainstDb,
          clarified,
          expectsClarification,
          clarifiedOrLowConf:
            line.confidencePct < 75 || line.confidenceLevel !== 'Alto' || line.unresolved.length > 0,
          alternativesCount: line.alternatives.length,
        });
      }
    }
  }

  const summary = summarizeEvalResults(results);
  const blockById = new Map(classifyCases.map((c) => [c.id, c.block ?? 'default']));
  const byBlock: Record<string, ReturnType<typeof summarizeEvalResults>> = {};
  for (const blockName of new Set(blockById.values())) {
    byBlock[blockName] = summarizeEvalResults(results.filter((r) => blockById.get(r.id) === blockName));
  }

  const misses = results
    .filter((r) => {
      const targets = [r.expectedHs10, ...(r.acceptableHs10 ?? [])];
      return flags.retrievalOnly
        ? !r.retrievedHsCodes
            .slice(0, 10)
            .some((c) => targets.some((t) => c.replace(/\./g, '').startsWith(t.replace(/\./g, '').slice(0, 6))))
        : !targets.some((t) => (r.predictedHs ?? '').replace(/\./g, '') === t.replace(/\./g, ''));
    })
    .map((r) => ({
      id: r.id,
      block: blockById.get(r.id) ?? 'default',
      query: r.query.slice(0, 65),
      expected: formatHsCode(r.expectedHs10),
      got: r.predictedHs ? formatHsCode(r.predictedHs) : null,
    }));

  const clarifySummary: ClarifySummaryReport | undefined =
    clarifyResults.length > 0
      ? {
          total: clarifyResults.length,
          clarifiedPct: Number(((clarifyResults.filter((r) => r.clarified).length / clarifyResults.length) * 100).toFixed(1)),
          clarifiedOrLowConfPct: Number(((clarifyResults.filter((r) => r.clarifiedOrLowConf).length / clarifyResults.length) * 100).toFixed(1)),
          verifiedAgainstDbPct: Number(((clarifyResults.filter((r) => r.verifiedAgainstDb).length / clarifyResults.length) * 100).toFixed(1)),
          avgAlternatives: Number((clarifyResults.reduce((acc, r) => acc + r.alternativesCount, 0) / clarifyResults.length).toFixed(1)),
          overconfidentCases: clarifyResults.filter((r) => !r.clarifiedOrLowConf).map((r) => r.id),
          unclarifiedCases: clarifyResults.filter((r) => r.expectsClarification && !r.clarified).map((r) => r.id),
          unverifiedCases: clarifyResults.filter((r) => !r.verifiedAgainstDb).map((r) => ({ id: r.id, hsCode: r.hsCode })),
        }
      : undefined;

  const payload: EvalReportPayload = {
    mode: flags.retrievalOnly ? 'retrieval-only' : 'full-pipeline',
    countryCode: flags.countryCode,
    modelUsed,
    totalDurationMs: Math.round(performance.now() - runStart),
    totalCasesInFile: cases.length,
    evaluatedClassifyCases: classifyCases.length,
    evaluatedClarifyCases: clarifyResults.length,
    summary,
    ...(flags.retrievalOnly ? {} : { verifiedAgainstDbPct: verifiedPct, byBlock }),
    ...(clarifySummary ? { clarifySummary } : {}),
    missCount: misses.length,
    sampleMisses: misses.slice(0, 15),
  };

  if (flags.jsonOutput) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    const { mdPath, htmlPath } = writeEvalReportFiles(payload);
    printVisualReport(payload);
    console.log(`Reportes guardados:\n  - Markdown: ${mdPath}\n  - HTML:     ${htmlPath}\n`);
  }
}

main().catch((err: unknown) => {
  console.error('Evaluation runner failed:', err);
  process.exit(1);
});
