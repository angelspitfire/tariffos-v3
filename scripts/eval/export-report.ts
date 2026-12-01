import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EvalReportPayload } from './report';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeMarkdownCell(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('`', "'");
}

function formatCasesSummary(report: EvalReportPayload): string {
  const countText =
    report.selectedCases !== undefined && report.selectedCases !== report.totalCasesInFile
      ? `${report.selectedCases}/${report.totalCasesInFile} seleccionados`
      : `${report.totalCasesInFile} totales`;
  return `${countText} (${report.evaluatedClassifyCases} classify, ${report.evaluatedClarifyCases} clarify)`;
}

export function renderMarkdownReport(report: EvalReportPayload): string {
  const s = report.summary;
  const lines: string[] = [
    `# TariffOS Eval Report (${report.mode} · ${sanitizeMarkdownCell(report.countryCode)})`,
    '',
    `- **Generado:** ${new Date().toISOString()}`,
    ...(report.modelUsed ? [`- **Modelo:** \`${sanitizeMarkdownCell(report.modelUsed)}\``] : []),
    ...(typeof report.totalDurationMs === 'number'
      ? [`- **Duración total:** ${(report.totalDurationMs / 1000).toFixed(1)}s`]
      : []),
    `- **Casos:** ${formatCasesSummary(report)}`,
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
      lines.push(`| \`${sanitizeMarkdownCell(block)}\` | ${bs.total} | ${bs.hit4Pct}% | ${bs.hit6Pct}% | ${bs.hit10Pct}% | ${bs.recallAt10Pct}% |`);
    }
    lines.push('');
  }

  if (report.clarifySummary) {
    const c = report.clarifySummary;
    lines.push('## Calibración Clarify / Ambiguos', '');
    lines.push(`- **Total:** ${c.total} | **Clarified:** ${c.clarifiedPct}% | **Clarified/LowConf:** ${c.clarifiedOrLowConfPct}% | **VerifiedDB:** ${c.verifiedAgainstDbPct}% | **Avg Alternatives:** ${c.avgAlternatives}`);
    lines.push('');
  }

  const exportMisses = report.allMisses ?? report.sampleMisses;
  if (s.total > 0) {
    lines.push(`## Fallos (${report.missCount})`, '');
    if (exportMisses.length > 0) {
      lines.push('| ID | Bloque | Etapa | En Pool | Esperado | Obtenido | Query |');
      lines.push('| :--- | :--- | :--- | :---: | :--- | :--- | :--- |');
      for (const m of exportMisses) {
        const poolLabel = m.inPool === undefined ? '-' : m.inPool ? 'Sí' : 'No';
        lines.push(
          `| ${sanitizeMarkdownCell(m.id)} | ${sanitizeMarkdownCell(m.block)} | ${sanitizeMarkdownCell(m.stage ?? '-')} | ${poolLabel} | \`${sanitizeMarkdownCell(m.expected)}\` | \`${sanitizeMarkdownCell(m.got ?? 'null')}\` | ${sanitizeMarkdownCell(m.query)} |`,
        );
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

export function renderHtmlReport(report: EvalReportPayload): string {
  const s = report.summary;
  const exportMisses = report.allMisses ?? report.sampleMisses;
  const blockRows = Object.entries(report.byBlock ?? {})
    .map(
      ([b, bs]) =>
        `<tr><td><code>${escapeHtml(b)}</code></td><td>${bs.total}</td><td>${bs.hit4Pct}%</td><td>${bs.hit6Pct}%</td><td>${bs.hit10Pct}%</td><td>${bs.recallAt10Pct}%</td></tr>`,
    )
    .join('');
  const missRows = exportMisses
    .map(
      (m) =>
        `<tr><td>${escapeHtml(m.id)}</td><td>${escapeHtml(m.block)}</td><td>${escapeHtml(m.stage ?? '-')}</td><td>${m.inPool === undefined ? '-' : m.inPool ? 'Sí' : 'No'}</td><td><code>${escapeHtml(m.expected)}</code></td><td><code>${escapeHtml(m.got ?? 'null')}</code></td><td>${escapeHtml(m.query)}</td></tr>`,
    )
    .join('');

  const metricsSection =
    s.total > 0
      ? `<div class="cards">
  <div class="card"><div class="k">hit4</div><div class="v">${s.hit4Pct}%</div></div>
  <div class="card"><div class="k">hit6</div><div class="v">${s.hit6Pct}%</div></div>
  <div class="card"><div class="k">hit10</div><div class="v">${s.hit10Pct}%</div></div>
  <div class="card"><div class="k">recall@10</div><div class="v">${s.recallAt10Pct}%</div></div>
  <div class="card"><div class="k">p50 / p95</div><div class="v">${s.p50LatencyMs} / ${s.p95LatencyMs}ms</div></div>
  ${typeof report.totalDurationMs === 'number' ? `<div class="card"><div class="k">Duración</div><div class="v">${(report.totalDurationMs / 1000).toFixed(1)}s</div></div>` : ''}
  ${typeof report.verifiedAgainstDbPct === 'number' ? `<div class="card"><div class="k">verifiedDB</div><div class="v">${report.verifiedAgainstDbPct}%</div></div>` : ''}
</div>`
      : '<p>No se evaluaron casos de clasificación.</p>';

  const missesSection =
    s.total > 0
      ? `<h2>Fallos (${report.missCount})</h2>\n${missRows ? `<table><thead><tr><th>ID</th><th>Bloque</th><th>Etapa</th><th>En Pool</th><th>Esperado</th><th>Obtenido</th><th>Query</th></tr></thead><tbody>${missRows}</tbody></table>` : '<p>Sin fallos.</p>'}`
      : '';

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
<p>Casos: <strong>${escapeHtml(formatCasesSummary(report))}</strong>${report.modelUsed ? ` · Modelo: <code>${escapeHtml(report.modelUsed)}</code>` : ''}</p>
${metricsSection}
${blockRows ? `<h2>Desglose por Bloque</h2><table><thead><tr><th>Bloque</th><th>Total</th><th>hit4</th><th>hit6</th><th>hit10</th><th>recall@10</th></tr></thead><tbody>${blockRows}</tbody></table>` : ''}
${report.clarifySummary ? `<h2>Calibración Clarify / Ambiguos</h2><p>Total: ${report.clarifySummary.total} | Clarified: <strong>${report.clarifySummary.clarifiedPct}%</strong> | Clarified/LowConf: <strong>${report.clarifySummary.clarifiedOrLowConfPct}%</strong> | VerifiedDB: <strong>${report.clarifySummary.verifiedAgainstDbPct}%</strong> | Avg Alts: ${report.clarifySummary.avgAlternatives}</p>` : ''}
${missesSection}
</body></html>
`;
}

export function writeEvalReportFiles(report: EvalReportPayload, outDir = 'out'): { mdPath: string; htmlPath: string } {
  const absDir = path.resolve(process.cwd(), outDir);
  fs.mkdirSync(absDir, { recursive: true });
  const mdContent = renderMarkdownReport(report);
  const htmlContent = renderHtmlReport(report);

  const stamp = `${process.pid}.${Date.now()}`;
  const mdPath = path.join(absDir, 'eval-report.md');
  const htmlPath = path.join(absDir, 'eval-report.html');
  const mdTmp = path.join(absDir, `.eval-report.${stamp}.md.tmp`);
  const htmlTmp = path.join(absDir, `.eval-report.${stamp}.html.tmp`);
  const mdBak = path.join(absDir, `.eval-report.${stamp}.md.bak`);

  const hadPriorMd = fs.existsSync(mdPath);
  let replacedMd = false;

  try {
    fs.writeFileSync(mdTmp, mdContent, 'utf8');
    fs.writeFileSync(htmlTmp, htmlContent, 'utf8');
    if (hadPriorMd) {
      fs.copyFileSync(mdPath, mdBak);
    }
    fs.renameSync(mdTmp, mdPath);
    replacedMd = true;
    fs.renameSync(htmlTmp, htmlPath);
    return { mdPath, htmlPath };
  } catch (err) {
    if (replacedMd) {
      try {
        if (hadPriorMd && fs.existsSync(mdBak)) {
          fs.renameSync(mdBak, mdPath);
        } else if (!hadPriorMd && fs.existsSync(mdPath)) {
          fs.unlinkSync(mdPath);
        }
      } catch {
        // Best-effort rollback when publishing fails
      }
    }
    throw err;
  } finally {
    for (const tempFile of [mdTmp, htmlTmp, mdBak]) {
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      } catch {
        // Ignore temp cleanup failure
      }
    }
  }
}
