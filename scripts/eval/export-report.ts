import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EvalReportPayload } from './report';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function renderMarkdownReport(report: EvalReportPayload): string {
  const s = report.summary;
  const lines: string[] = [
    `# TariffOS Eval Report (${report.mode} · ${report.countryCode})`,
    '',
    `- **Generado:** ${new Date().toISOString()}`,
    ...(report.modelUsed ? [`- **Modelo:** \`${report.modelUsed}\``] : []),
    ...(typeof report.totalDurationMs === 'number'
      ? [`- **Duración total:** ${(report.totalDurationMs / 1000).toFixed(1)}s`]
      : []),
    `- **Casos:** ${report.totalCasesInFile} totales (${report.evaluatedClassifyCases} classify, ${report.evaluatedClarifyCases} clarify)`,
    '',
  ];

  if (s.total > 0) {
    lines.push('## Resumen Global', '');
    lines.push('| hit4% | hit6% | hit10% | recall@5% | recall@10% | verifiedDB% | p50 (ms) | p95 (ms) |');
    lines.push('| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
    lines.push(
      `| ${s.hit4Pct}% | ${s.hit6Pct}% | ${s.hit10Pct}% | ${s.recallAt5Pct}% | ${s.recallAt10Pct}% | ${report.verifiedAgainstDbPct ?? 'N/A'}% | ${s.p50LatencyMs} | ${s.p95LatencyMs} |`,
    );
    lines.push('');
  }

  if (report.byBlock && Object.keys(report.byBlock).length > 0) {
    lines.push('## Desglose por Bloque', '');
    lines.push('| Bloque | Total | hit4% | hit6% | hit10% | recall@10% |');
    lines.push('| :--- | :---: | :---: | :---: | :---: | :---: |');
    for (const [block, bs] of Object.entries(report.byBlock)) {
      lines.push(`| \`${block}\` | ${bs.total} | ${bs.hit4Pct}% | ${bs.hit6Pct}% | ${bs.hit10Pct}% | ${bs.recallAt10Pct}% |`);
    }
    lines.push('');
  }

  if (report.clarifySummary) {
    const c = report.clarifySummary;
    lines.push('## Calibración Clarify / Ambiguos', '');
    lines.push(`- **Total:** ${c.total} | **Clarified:** ${c.clarifiedPct}% | **Clarified/LowConf:** ${c.clarifiedOrLowConfPct}% | **VerifiedDB:** ${c.verifiedAgainstDbPct}% | **Avg Alternatives:** ${c.avgAlternatives}`);
    lines.push('');
  }

  lines.push(`## Fallos (${report.missCount})`, '');
  if (report.sampleMisses.length > 0) {
    lines.push('| ID | Bloque | Esperado | Obtenido | Query |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const m of report.sampleMisses) {
      lines.push(`| ${m.id} | ${m.block} | \`${m.expected}\` | \`${m.got ?? 'null'}\` | ${m.query.replaceAll('|', '\\|')} |`);
    }
  }
  return `${lines.join('\n')}\n`;
}

export function renderHtmlReport(report: EvalReportPayload): string {
  const s = report.summary;
  const blockRows = Object.entries(report.byBlock ?? {})
    .map(
      ([b, bs]) =>
        `<tr><td><code>${escapeHtml(b)}</code></td><td>${bs.total}</td><td>${bs.hit4Pct}%</td><td>${bs.hit6Pct}%</td><td>${bs.hit10Pct}%</td><td>${bs.recallAt10Pct}%</td></tr>`,
    )
    .join('');
  const missRows = report.sampleMisses
    .map(
      (m) =>
        `<tr><td>${escapeHtml(m.id)}</td><td>${escapeHtml(m.block)}</td><td><code>${escapeHtml(m.expected)}</code></td><td><code>${escapeHtml(m.got ?? 'null')}</code></td><td>${escapeHtml(m.query)}</td></tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" />
<title>TariffOS Eval Report (${escapeHtml(report.mode)})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 980px; color: #0f172a; line-height: 1.5; padding: 0 1rem; }
  h1, h2 { margin-top: 1.5rem; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .75rem; margin: 1rem 0; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: .75rem 1rem; background: #f8fafc; }
  .card .k { font-size: .75rem; color: #64748b; text-transform: uppercase; }
  .card .v { font-size: 1.35rem; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin: .75rem 0 1.5rem; font-size: .9rem; }
  th, td { border: 1px solid #e2e8f0; padding: .5rem .65rem; text-align: left; }
  th { background: #f1f5f9; }
  code { background: #f1f5f9; padding: .1rem .3rem; border-radius: 4px; }
</style></head><body>
<h1>TariffOS Eval Report · ${escapeHtml(report.mode.toUpperCase())} · ${escapeHtml(report.countryCode)}</h1>
<p>Casos: <strong>${report.totalCasesInFile}</strong> totales (${report.evaluatedClassifyCases} classify, ${report.evaluatedClarifyCases} clarify)${report.modelUsed ? ` · Modelo: <code>${escapeHtml(report.modelUsed)}</code>` : ''}</p>
<div class="cards">
  <div class="card"><div class="k">hit4</div><div class="v">${s.hit4Pct}%</div></div>
  <div class="card"><div class="k">hit6</div><div class="v">${s.hit6Pct}%</div></div>
  <div class="card"><div class="k">hit10</div><div class="v">${s.hit10Pct}%</div></div>
  <div class="card"><div class="k">recall@10</div><div class="v">${s.recallAt10Pct}%</div></div>
  <div class="card"><div class="k">p50 / p95</div><div class="v">${s.p50LatencyMs} / ${s.p95LatencyMs}ms</div></div>
  ${typeof report.totalDurationMs === 'number' ? `<div class="card"><div class="k">Duración</div><div class="v">${(report.totalDurationMs / 1000).toFixed(1)}s</div></div>` : ''}
  ${typeof report.verifiedAgainstDbPct === 'number' ? `<div class="card"><div class="k">verifiedDB</div><div class="v">${report.verifiedAgainstDbPct}%</div></div>` : ''}
</div>
${blockRows ? `<h2>Desglose por Bloque</h2><table><thead><tr><th>Bloque</th><th>Total</th><th>hit4</th><th>hit6</th><th>hit10</th><th>recall@10</th></tr></thead><tbody>${blockRows}</tbody></table>` : ''}
${report.clarifySummary ? `<h2>Calibración Clarify / Ambiguos</h2><p>Total: ${report.clarifySummary.total} | Clarified: <strong>${report.clarifySummary.clarifiedPct}%</strong> | Clarified/LowConf: <strong>${report.clarifySummary.clarifiedOrLowConfPct}%</strong> | VerifiedDB: <strong>${report.clarifySummary.verifiedAgainstDbPct}%</strong> | Avg Alts: ${report.clarifySummary.avgAlternatives}</p>` : ''}
<h2>Fallos (${report.missCount})</h2>
${missRows ? `<table><thead><tr><th>ID</th><th>Bloque</th><th>Esperado</th><th>Obtenido</th><th>Query</th></tr></thead><tbody>${missRows}</tbody></table>` : '<p>Sin fallos.</p>'}
</body></html>
`;
}

export function writeEvalReportFiles(report: EvalReportPayload, outDir = 'out'): { mdPath: string; htmlPath: string } {
  const absDir = path.resolve(process.cwd(), outDir);
  fs.mkdirSync(absDir, { recursive: true });
  const mdPath = path.join(absDir, 'eval-report.md');
  const htmlPath = path.join(absDir, 'eval-report.html');
  fs.writeFileSync(mdPath, renderMarkdownReport(report), 'utf8');
  fs.writeFileSync(htmlPath, renderHtmlReport(report), 'utf8');
  return { mdPath, htmlPath };
}
