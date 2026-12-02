import {
  classifyInvoiceBatch,
  evaluateBranchSplitGate,
  evaluateLexicalMerceologyGuard,
  scoreTrapCase,
  summarizeEvalResults,
  summarizeTrapScores,
  UNCLASSIFIABLE_TRAP_CASES,
  type MerceologicalAxis,
  type PipelinePorts,
  type TrapScoreResult,
  type TrapSuiteSummary,
} from '@tariffos/agent';
import { printVisualReport, type EvalReportPayload } from './report';

export interface RunTrapsOptions {
  countryCode: string;
  fullPipeline: boolean;
  ports?: PipelinePorts;
  ids?: readonly string[];
}

export async function runUnclassifiableTrapsSuite(
  options: RunTrapsOptions,
): Promise<TrapSuiteSummary> {
  const idSet = options.ids && options.ids.length > 0 ? new Set(options.ids) : null;
  const selected = idSet
    ? UNCLASSIFIABLE_TRAP_CASES.filter((t) => idSet.has(t.id))
    : UNCLASSIFIABLE_TRAP_CASES;

  const scores: TrapScoreResult[] = [];

  for (const trap of selected) {
    if (options.fullPipeline && options.ports) {
      const desc = trap.supplierSuggestedHsCode
        ? `${trap.description} (Supplier HS: ${trap.supplierSuggestedHsCode})`
        : trap.description;
      const batch = await classifyInvoiceBatch(
        [{ lineId: trap.id, description: desc, originCountry: 'CN', cifValue: 1000 }],
        options.ports,
        { tenantId: 'eval-tenant', countryCode: options.countryCode, deepMode: false },
      );
      const line = batch.lines[0];
      const gate = line?.merceologyGate;
      scores.push(
        scoreTrapCase(
          trap,
          gate
            ? {
                status: 'NEEDS_MERCEOLOGY_HITL',
                safeLockedPrefix: gate.safeLockedPrefix,
                missingAxes: gate.missingAxes as MerceologicalAxis[],
              }
            : {
                status: 'CLASSIFIED',
                predictedHsCode: line?.hsCode ?? null,
              },
        ),
      );
      continue;
    }

    const lexical = evaluateLexicalMerceologyGuard(trap.description);
    const verdict =
      lexical ?? (await evaluateBranchSplitGate({ description: trap.description, candidates: [] }));
    scores.push(
      scoreTrapCase(
        trap,
        verdict.status === 'NEEDS_MERCEOLOGY_HITL'
          ? {
              status: 'NEEDS_MERCEOLOGY_HITL',
              safeLockedPrefix: verdict.safeLockedPrefix,
              missingAxes: verdict.missingAxes,
            }
          : { status: 'CLASSIFIED', predictedHsCode: null },
      ),
    );
  }

  return summarizeTrapScores(scores);
}

export async function runStandaloneTrapsReport(options: {
  countryCode: string;
  jsonOutput: boolean;
  ids?: readonly string[];
  runStart: number;
}): Promise<void> {
  const trapSummary = await runUnclassifiableTrapsSuite({
    countryCode: options.countryCode,
    fullPipeline: false,
    ids: options.ids,
  });
  const payload: EvalReportPayload = {
    mode: 'retrieval-only',
    countryCode: options.countryCode,
    modelUsed: 'merceology-sufficiency-gate',
    totalDurationMs: Math.round(performance.now() - options.runStart),
    totalCasesInFile: trapSummary.total,
    evaluatedClassifyCases: 0,
    evaluatedClarifyCases: 0,
    summary: summarizeEvalResults([]),
    trapSummary,
    missCount: trapSummary.failed,
    sampleMisses: [],
  };
  if (options.jsonOutput) console.log(JSON.stringify(payload, null, 2));
  else printVisualReport(payload);
}
