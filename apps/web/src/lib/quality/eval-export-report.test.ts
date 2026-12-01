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
    expect(md).toContain('| ve-1 | A-direct | `8471.30.90.90` | `8471.30.10.00` | Line 1 \\| col Line 2 Line 3 |');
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
