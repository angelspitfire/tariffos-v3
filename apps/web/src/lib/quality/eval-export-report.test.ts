import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EvalReportPayload } from '../../../../../scripts/eval/report';

const mocks = vi.hoisted(() => ({
  failSecondRename: false,
  renameCount: 0,
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    renameSync: (...args: Parameters<typeof actual.renameSync>) => {
      mocks.renameCount += 1;
      if (mocks.failSecondRename && mocks.renameCount === 2) {
        throw new Error('simulated rename failure');
      }
      return actual.renameSync(...args);
    },
  };
});

import {
  renderHtmlReport,
  renderMarkdownReport,
  writeEvalReportFiles,
} from '../../../../../scripts/eval/export-report';

function basePayload(overrides: Partial<EvalReportPayload> = {}): EvalReportPayload {
  return {
    mode: 'full-pipeline',
    countryCode: 'VE',
    modelUsed: 'test-model',
    totalDurationMs: 1200,
    totalCasesInFile: 100,
    selectedCases: 100,
    evaluatedClassifyCases: 1,
    evaluatedClarifyCases: 0,
    summary: {
      total: 1,
      hit4Pct: 100,
      hit6Pct: 100,
      hit10Pct: 100,
      recallAt5Pct: 100,
      recallAt10Pct: 100,
      p50LatencyMs: 250,
      p95LatencyMs: 250,
    },
    verifiedAgainstDbPct: 100,
    missCount: 0,
    sampleMisses: [],
    ...overrides,
  };
}

describe('eval report rendering and atomic publishing', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-report-'));
    mocks.failSecondRename = false;
    mocks.renameCount = 0;
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('normalizes line breaks before escaping pipes in markdown miss queries and renders selected counts', () => {
    const md = renderMarkdownReport(
      basePayload({
        totalCasesInFile: 100,
        selectedCases: 10,
        missCount: 1,
        sampleMisses: [
          {
            id: 've-1',
            block: 'A-direct',
            query: 'Line 1 | col\r\nLine 2\nLine 3',
            expected: '8471.30.90.90',
            got: '8471.30.10.00',
          },
        ],
      }),
    );

    expect(md).toContain('10/100 seleccionados');
    expect(md).toContain(
      '| ve-1 | A-direct | - | - | `8471.30.90.90` | `8471.30.10.00` | Line 1 \\| col Line 2 Line 3 |',
    );
  });

  it('renders full allMisses untruncated with Etapa and En Pool columns in Markdown and HTML and escapes dangerous chars', () => {
    const allMisses = Array.from({ length: 18 }, (_, i) => ({
      id: `case-${i + 1}`,
      block: i === 0 ? 'B|trap' : 'A-direct',
      query:
        i === 0
          ? "Script '<img src=x>`code`"
          : `Descripción larga número ${i + 1} con más de sesenta y cinco caracteres sin truncamiento`,
      expected: '8504.40.90.00',
      got: '8504.40.10.00',
      stage: (i === 0 ? 'retrieval_miss' : 'rgi_10d_miss') as 'retrieval_miss' | 'rgi_10d_miss',
      inPool: i !== 0,
    }));

    const md = renderMarkdownReport(
      basePayload({
        countryCode: 'VE|1',
        modelUsed: 'model`v1\nline2',
        missCount: 18,
        sampleMisses: allMisses.slice(0, 15),
        allMisses,
      }),
    );
    const html = renderHtmlReport(
      basePayload({ missCount: 18, sampleMisses: allMisses.slice(0, 15), allMisses }),
    );

    expect(md).toContain('# TariffOS Eval Report (full-pipeline · VE\\|1)');
    expect(md).toContain("- **Modelo:** `model'v1 line2`");

    expect(md).toContain('| ID | Bloque | Etapa | En Pool | Esperado | Obtenido | Query |');
    expect(md).toContain('case-18');
    expect(md).toContain('sin truncamiento');
    expect(md).toContain("B\\|trap | retrieval_miss | No | `8504.40.90.00` | `8504.40.10.00` | Script '&lt;img src=x&gt;'code'");

    expect(html).toContain('<th>Etapa</th><th>En Pool</th>');
    expect(html).toContain('case-18');
    expect(html).toContain('Script &#39;&lt;img src=x&gt;`code`');
    expect(html).toContain('<td>retrieval_miss</td><td>No</td>');
    expect(html).toContain('<td>rgi_10d_miss</td><td>Sí</td>');
  });

  it('hides classification metric cards when summary.total is 0 and keeps Sin fallos. when nonempty with 0 misses', () => {
    const emptyHtml = renderHtmlReport(
      basePayload({
        evaluatedClassifyCases: 0,
        summary: {
          total: 0,
          hit4Pct: 0,
          hit6Pct: 0,
          hit10Pct: 0,
          recallAt5Pct: 0,
          recallAt10Pct: 0,
          p50LatencyMs: 0,
          p95LatencyMs: 0,
        },
        verifiedAgainstDbPct: undefined,
        missCount: 0,
      }),
    );

    expect(emptyHtml).not.toContain('<div class="cards">');
    expect(emptyHtml).toContain('No se evaluaron casos de clasificación.');

    const cleanHtml = renderHtmlReport(basePayload({ missCount: 0, sampleMisses: [] }));
    expect(cleanHtml).toContain('<div class="cards">');
    expect(cleanHtml).toContain('<p>Sin fallos.</p>');
  });

  it('preserves prior md and html files intact when publishing the second output fails', () => {
    const mdPath = path.join(tmpDir, 'eval-report.md');
    const htmlPath = path.join(tmpDir, 'eval-report.html');
    fs.writeFileSync(mdPath, 'PREVIOUS MD', 'utf8');
    fs.writeFileSync(htmlPath, 'PREVIOUS HTML', 'utf8');

    mocks.failSecondRename = true;
    expect(() => writeEvalReportFiles(basePayload(), tmpDir)).toThrow('simulated rename failure');

    expect(fs.readFileSync(mdPath, 'utf8')).toBe('PREVIOUS MD');
    expect(fs.readFileSync(htmlPath, 'utf8')).toBe('PREVIOUS HTML');
  });
});
