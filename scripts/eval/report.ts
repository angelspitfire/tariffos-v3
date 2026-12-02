import type { EvalFailureStage, EvalSummary, TrapSuiteSummary } from '@tariffos/agent';

export interface EvalMissRow {
  id: string;
  block: string;
  query: string;
  expected: string;
  got: string | null;
  stage?: EvalFailureStage;
  inPool?: boolean;
}

export interface ClarifySummaryReport {
  total: number;
  clarifiedPct: number;
  clarifiedOrLowConfPct: number;
  verifiedAgainstDbPct: number;
  avgAlternatives: number;
  overconfidentCases: string[];
  unclarifiedCases: string[];
  unverifiedCases: Array<{ id: string; hsCode: string }>;
}

export interface EvalReportPayload {
  mode: 'retrieval-only' | 'full-pipeline';
  countryCode: string;
  modelUsed?: string;
  totalDurationMs?: number;
  totalCasesInFile: number;
  selectedCases?: number;
  evaluatedClassifyCases: number;
  evaluatedClarifyCases: number;
  summary: EvalSummary;
  verifiedAgainstDbPct?: number;
  byBlock?: Record<string, EvalSummary>;
  clarifySummary?: ClarifySummaryReport;
  trapSummary?: TrapSuiteSummary;
  missCount: number;
  sampleMisses: EvalMissRow[];
  allMisses?: EvalMissRow[];
}

export function logProgress(current: number, total: number, label: string, detail: string): void {
  const pct = total > 0 ? Math.round((current / total) * 100) : 100;
  const barWidth = 20;
  const filled = Math.round((pct / 100) * barWidth);
  const bar = `${'█'.repeat(filled)}${'░'.repeat(barWidth - filled)}`;
  process.stderr.write(`\r[${bar}] ${pct}% (${current}/${total}) ${label} ${detail}\n`);
}

function pad(value: string | number, width: number): string {
  return String(value).padEnd(width, ' ');
}

export function printVisualReport(report: EvalReportPayload): void {
  const s = report.summary;
  console.log('\n==============================================================');
  console.log(`  TariffOS Eval Report · ${report.mode.toUpperCase()} · ${report.countryCode}`);
  console.log('==============================================================');
  const casesLabel =
    report.selectedCases !== undefined && report.selectedCases !== report.totalCasesInFile
      ? `${report.selectedCases}/${report.totalCasesInFile} seleccionados`
      : `${report.totalCasesInFile} totales`;
  console.log(
    `  Casos: ${casesLabel} | ${report.evaluatedClassifyCases} classify | ${report.evaluatedClarifyCases} clarify`,
  );
  if (report.modelUsed) {
    console.log(`  Modelo: ${report.modelUsed}`);
  }
  if (typeof report.totalDurationMs === 'number') {
    console.log(`  Duración total: ${(report.totalDurationMs / 1000).toFixed(1)}s`);
  }

  if (s.total > 0) {
    console.log('\n[Resumen Global]');
    console.log(
      `  hit4: ${s.hit4Pct}%  |  hit6: ${s.hit6Pct}%  |  hit10: ${s.hit10Pct}%  |  recall@5: ${s.recallAt5Pct}%  |  recall@10: ${s.recallAt10Pct}%`,
    );
    const verifiedLabel =
      typeof report.verifiedAgainstDbPct === 'number'
        ? `  |  verifiedDB: ${report.verifiedAgainstDbPct}%`
        : '';
    console.log(`  Latencia p50: ${s.p50LatencyMs}ms  |  p95: ${s.p95LatencyMs}ms${verifiedLabel}`);
  }

  if (report.trapSummary && report.trapSummary.total > 0) {
    const t = report.trapSummary;
    const badge = t.meetsTarget ? 'PASS' : 'FAIL';
    console.log('\n[Abstention Precision / Hallucination Resistance (OMA Traps)]');
    console.log(
      `  Resultado: ${t.passed}/${t.total} (${t.abstentionPrecisionPct}%) · Meta >= 93.3% [${badge}] | Trampas proveedor caídas: ${t.supplierTrapsFallen}`,
    );
    for (const f of t.failures) {
      console.log(`  - ${f.caseId} [${f.failureCode}]: ${f.reason ?? ''}`);
    }
  }

  if (report.byBlock && Object.keys(report.byBlock).length > 0) {
    console.log('\n[Desglose por Bloque]');
    console.log(`  ${pad('Bloque', 20)} ${pad('Total', 7)} ${pad('hit4%', 8)} ${pad('hit6%', 8)} ${pad('hit10%', 8)} ${pad('rec@10%', 8)}`);
    console.log(`  ${'-'.repeat(61)}`);
    for (const [block, bs] of Object.entries(report.byBlock)) {
      console.log(
        `  ${pad(block, 20)} ${pad(bs.total, 7)} ${pad(bs.hit4Pct, 8)} ${pad(bs.hit6Pct, 8)} ${pad(bs.hit10Pct, 8)} ${pad(bs.recallAt10Pct, 8)}`,
      );
    }
  }

  if (report.clarifySummary) {
    const c = report.clarifySummary;
    console.log('\n[Calibración Clarify / Ambiguos]');
    console.log(
      `  Total: ${c.total} | Clarified: ${c.clarifiedPct}% | Clarified/LowConf: ${c.clarifiedOrLowConfPct}% | VerifiedDB: ${c.verifiedAgainstDbPct}% | Avg Alts: ${c.avgAlternatives}`,
    );
    if (c.unclarifiedCases.length > 0) {
      console.log(`  Unclarified: ${c.unclarifiedCases.join(', ')}`);
    }
    if (c.overconfidentCases.length > 0) {
      console.log(`  Overconfident: ${c.overconfidentCases.join(', ')}`);
    }
    if (c.unverifiedCases.length > 0) {
      console.log(`  Unverified: ${c.unverifiedCases.map((u) => `${u.id}:${u.hsCode}`).join(', ')}`);
    }
  }

  console.log(`\n[Fallos: ${report.missCount}]`);
  for (const m of report.sampleMisses) {
    console.log(`  - ${pad(m.id, 7)} ${pad(m.block, 17)} exp=${pad(m.expected, 14)} got=${pad(m.got ?? 'null', 14)} | ${m.query}`);
  }
  console.log('');
}
