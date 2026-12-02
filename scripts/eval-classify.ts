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
import { writeEvalReportFiles } from './eval/export-report';
import { configureEvalPipelinePorts } from './eval/openrouter-fallback';
import { logProgress, printVisualReport, type EvalReportPayload } from './eval/report';
import { runStandaloneTrapsReport, runUnclassifiableTrapsSuite } from './eval/trap-runner';
import {
  collectEvalMisses, loadEvalGoldenSet, parseEvalFlags, runRetrievalOnlyCases,
  runWithSingleRetry, sleepMs, summarizeByBlock, summarizeClarifyResults,
  toClarifyCaseResult, toFailedClarifyCaseResult, type ClarifyCaseResult,
} from './eval/runner-helpers';

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  process.loadEnvFile?.(envPath);
}

const SAMPLE_MISSES_CAP = 15;
const CLARIFY_CONFIDENCE_THRESHOLD = 75;
const MAX_SAMPLE_QUERY_CHARS = 65;

async function main(): Promise<void> {
  const [
    { classifyInvoiceBatch, resolveEmbeddingModel, rgiModel, summarizeEvalResults },
    { createPrismaPipelinePorts },
  ] = await Promise.all([import('@tariffos/agent'), import('../apps/web/src/lib/agent/prisma-ports')]);
  const flags = parseEvalFlags(process.argv.slice(2));
  const runStart = performance.now();
  if (flags.suite === 'traps' && flags.retrievalOnly) {
    await runStandaloneTrapsReport({ countryCode: flags.countryCode, jsonOutput: flags.jsonOutput, ids: flags.ids, runStart });
    return;
  }
  try {
  const { totalCasesInFile, cases } = loadEvalGoldenSet(flags.datasetPath, flags.limit, flags.ids);
  const classifyCases = cases.filter(
    (c): c is GoldenCase & { expectedHs10: string } =>
      c.expectedBehavior !== 'clarify' && typeof c.expectedHs10 === 'string' && c.expectedHs10.length > 0,
  );
  const clarifyCases = cases.filter((c) => c.expectedBehavior === 'clarify');
  const { ports, initialModelUsed, getFallbackStats } = configureEvalPipelinePorts(
    (override) => createPrismaPipelinePorts(override, { rethrowRewriteErrors: true }),
    {
      provider: flags.provider,
      retrievalOnly: flags.retrievalOnly,
      fallbackOpenRouter: flags.fallbackOpenRouter,
      baseModel: rgiModel(false),
      deepModel: rgiModel(true),
      openRouterApiKey: process.env.OPENROUTER_API_KEY,
    },
  );
  const results: EvalCaseResult[] = flags.retrievalOnly
    ? await runRetrievalOnlyCases(classifyCases, ports, flags.countryCode)
    : [];

  let verifiedPct: number | undefined;
  let modelUsed = flags.retrievalOnly ? resolveEmbeddingModel() : (initialModelUsed ?? rgiModel(false));
  const classifierCandidatesById = new Map<string, string[]>();
  const evalPorts = {
    ...ports,
    runRgiReasoning: async (input: Parameters<typeof ports.runRgiReasoning>[0]) => {
      if (!classifierCandidatesById.has(input.item.lineId)) {
        classifierCandidatesById.set(input.item.lineId, input.candidates.map((c) => c.hsCode));
      }
      return ports.runRgiReasoning(input);
    },
  };

  if (!flags.retrievalOnly && classifyCases.length > 0) {
    let verifiedTotal = 0;
    for (let i = 0; i < classifyCases.length; i += flags.concurrency) {
      const chunk = classifyCases.slice(i, i + flags.concurrency);
      const chunkResults = await Promise.all(
        chunk.map(async (item) => {
          const { line, latencyMs } = await runWithSingleRetry(item.id, async () => {
            const batch = await classifyInvoiceBatch(
              [{ lineId: item.id, description: item.query, originCountry: 'CN', cifValue: 1000 }],
              evalPorts,
              { tenantId: 'eval-tenant', countryCode: flags.countryCode, deepMode: false },
            );
            return batch.lines[0];
          });
          return { item, line, latencyMs };
        }),
      );
      verifiedTotal += chunkResults.filter((r) => r.line?.verifiedAgainstDb).length;
      const firstModel = chunkResults.find((r) => r.line?.modelUsed)?.line?.modelUsed;
      if (firstModel) modelUsed = firstModel;
      for (const { item, line, latencyMs } of chunkResults) {
        const retrievedHsCodes =
          classifierCandidatesById.get(item.id) ??
          (await ports.searchTariffCandidates(flags.countryCode, item.query).catch(() => [])).map((c) => c.hsCode);
        results.push({
          id: item.id,
          query: item.query,
          expectedHs10: item.expectedHs10,
          acceptableHs10: item.acceptableHs10,
          predictedHs: line?.hsCode ?? null,
          retrievedHsCodes,
          latencyMs,
        });
      }
      const avgMs = Math.round(chunkResults.reduce((acc, r) => acc + r.latencyMs, 0) / chunkResults.length);
      logProgress(Math.min(i + chunk.length, classifyCases.length), classifyCases.length, 'RGI full', `chunk ${avgMs}ms/item`);
      if (i + flags.concurrency < classifyCases.length) await sleepMs(flags.paceMs);
    }
    verifiedPct = Number(((verifiedTotal / classifyCases.length) * 100).toFixed(1));
  }

  if (!flags.retrievalOnly && classifyCases.length > 0 && clarifyCases.length > 0) {
    await sleepMs(flags.paceMs);
  }

  const clarifyResults: ClarifyCaseResult[] = [];
  if (!flags.retrievalOnly && clarifyCases.length > 0) {
    for (let i = 0; i < clarifyCases.length; i += flags.concurrency) {
      const chunk = clarifyCases.slice(i, i + flags.concurrency);
      const chunkLines = await Promise.all(
        chunk.map(async (item) => ({
          item,
          ...(await runWithSingleRetry(item.id, async () => {
            const batch = await classifyInvoiceBatch(
              [{ lineId: item.id, description: item.query, originCountry: 'CN', cifValue: 1000 }],
              ports,
              { tenantId: 'eval-tenant', countryCode: flags.countryCode, deepMode: false },
            );
            return batch.lines[0];
          })),
        })),
      );
      logProgress(Math.min(i + chunk.length, clarifyCases.length), clarifyCases.length, 'clarify', 'chunk');
      for (const { item, line } of chunkLines) {
        clarifyResults.push(
          line ? toClarifyCaseResult(line, item, CLARIFY_CONFIDENCE_THRESHOLD) : toFailedClarifyCaseResult(item),
        );
      }
      if (i + flags.concurrency < clarifyCases.length) await sleepMs(flags.paceMs);
    }
  }

  const summary = summarizeEvalResults(results);
  const { blockById, byBlock } = summarizeByBlock(classifyCases, results);
  const misses = collectEvalMisses(results, blockById, flags.retrievalOnly);
  const clarifySummary = summarizeClarifyResults(clarifyResults);
  const trapSummary = flags.suite === 'commercial' ? undefined : await runUnclassifiableTrapsSuite({ countryCode: flags.countryCode, fullPipeline: !flags.retrievalOnly, ports: evalPorts, ids: flags.ids });

  const payload: EvalReportPayload = {
    mode: flags.retrievalOnly ? 'retrieval-only' : 'full-pipeline',
    countryCode: flags.countryCode,
    modelUsed,
    totalDurationMs: Math.round(performance.now() - runStart),
    totalCasesInFile,
    selectedCases: cases.length,
    evaluatedClassifyCases: classifyCases.length,
    evaluatedClarifyCases: clarifyResults.length,
    summary,
    ...(verifiedPct !== undefined ? { verifiedAgainstDbPct: verifiedPct } : {}),
    ...(flags.retrievalOnly ? {} : { byBlock }),
    ...(clarifySummary ? { clarifySummary } : {}),
    ...(trapSummary ? { trapSummary } : {}),
    missCount: misses.length,
    sampleMisses: misses.slice(0, SAMPLE_MISSES_CAP).map((m) => ({
      ...m,
      query: m.query.slice(0, MAX_SAMPLE_QUERY_CHARS),
    })),
    allMisses: misses,
  };

  const { fallbackSuccesses } = getFallbackStats();
  if (fallbackSuccesses > 0) {
    process.stderr.write(`[INFO] OpenRouter fallback usado en ${fallbackSuccesses} llamadas\n`);
  }

  if (flags.jsonOutput) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    const { mdPath, htmlPath } = writeEvalReportFiles(payload);
    printVisualReport(payload);
    console.log(`Reportes guardados:\n  - Markdown: ${mdPath}\n  - HTML:     ${htmlPath}\n`);
  }
  } finally {
    const { prisma } = await import('@tariffos/database');
    await prisma.$disconnect().catch(() => undefined);
  }
}

main().catch((err: unknown) => {
  console.error('Evaluation runner failed:', err);
  process.exit(1);
});
