import { describe, expect, it, vi } from 'vitest';
import type { ClassificationLinePayload } from '@tariffos/shared-types';
import {
  collectEvalMisses,
  isRateLimitError,
  parseEvalFlags,
  runWithSingleRetry,
  summarizeByBlock,
  summarizeClarifyResults,
  toFailedClarifyCaseResult,
} from '../../../../../scripts/eval/runner-helpers';

describe('eval runner helpers', () => {
  it('parses CLI flags with defaults, openrouter-free provider, and rejects invalid arguments', () => {
    expect(parseEvalFlags([])).toEqual({
      suite: 'commercial',
      retrievalOnly: true,
      jsonOutput: false,
      limit: undefined,
      countryCode: 'VE',
      datasetPath: 'scripts/eval/ve-golden-set.json',
      concurrency: 1,
      paceMs: 4_000,
      provider: 'default',
      fallbackOpenRouter: true,
    });

    expect(parseEvalFlags(['--suite=traps'])).toMatchObject({ suite: 'traps' });
    expect(parseEvalFlags(['--suite', 'all'])).toMatchObject({ suite: 'all' });

    expect(
      parseEvalFlags([
        '--full',
        '--json',
        '--limit',
        '25',
        '--country',
        'CO',
        '--dataset',
        'custom.json',
        '--concurrency',
        '1',
        '--pace-ms',
        '4000',
        '--provider',
        'openrouter-free',
        '--no-fallback',
      ]),
    ).toEqual({
      suite: 'commercial',
      retrievalOnly: false,
      jsonOutput: true,
      limit: 25,
      countryCode: 'CO',
      datasetPath: 'custom.json',
      concurrency: 1,
      paceMs: 4000,
      provider: 'openrouter-free',
      fallbackOpenRouter: false,
    });

    expect(parseEvalFlags(['--full', '--concurrency', '3', '--pace-ms', '0'])).toMatchObject({
      retrievalOnly: false,
      concurrency: 3,
      paceMs: 0,
      provider: 'default',
      fallbackOpenRouter: true,
    });

    expect(() => parseEvalFlags(['--country', '--full'])).toThrow(/--country/i);
    expect(() => parseEvalFlags(['--concurrency', '0'])).toThrow(/--concurrency/i);
    expect(() => parseEvalFlags(['--pace-ms', '-5'])).toThrow(/--pace-ms/i);
    expect(() => parseEvalFlags(['--limit', '2abc'])).toThrow(/--limit/i);
    expect(() => parseEvalFlags(['--provider', 'invalid'])).toThrow(/--provider/i);
  });

  it('collects misses untruncated with failure stage and summarizes blocks and clarify', () => {
    const cases = [
      {
        id: 'c-1',
        block: 'A-direct',
        query: 'Descripción extensa sin recortar en el reporte final de evaluación',
        expectedHs4: '8504',
        expectedHs6: '8504.40',
        expectedHs10: '8504.40.90.00',
      },
      {
        id: 'c-2',
        block: 'B-legal-traps',
        query: 'Otro ítem acertado',
        expectedHs4: '8471',
        expectedHs6: '8471.30',
        expectedHs10: '8471.30.19.90',
      },
    ];
    const results = [
      {
        id: 'c-1',
        query: cases[0]!.query,
        expectedHs10: '8504.40.90.00',
        predictedHs: '8504.40.10.00',
        retrievedHsCodes: ['8504.40.10.00', '8504.40.90.00'],
        latencyMs: 100,
      },
      {
        id: 'c-2',
        query: cases[1]!.query,
        expectedHs10: '8471.30.19.90',
        predictedHs: '8471.30.19.90',
        retrievedHsCodes: ['8471.30.19.90'],
        latencyMs: 120,
      },
    ];

    const { blockById, byBlock } = summarizeByBlock(cases, results);
    expect(byBlock['A-direct']?.hit10Pct).toBe(0);
    expect(byBlock['B-legal-traps']?.hit10Pct).toBe(100);

    const misses = collectEvalMisses(results, blockById, false);
    expect(misses).toEqual([
      {
        id: 'c-1',
        block: 'A-direct',
        query: cases[0]!.query,
        expected: '8504.40.90.00',
        got: '8504.40.10.00',
        stage: 'rgi_10d_miss',
        inPool: true,
      },
    ]);

    expect(
      summarizeClarifyResults([
        {
          id: 'amb-1',
          hsCode: '2918.14.00.00',
          verifiedAgainstDb: true,
          clarified: true,
          expectsClarification: true,
          clarifiedOrLowConf: true,
          alternativesCount: 2,
        },
      ]),
    ).toEqual({
      total: 1,
      clarifiedPct: 100,
      clarifiedOrLowConfPct: 100,
      verifiedAgainstDbPct: 100,
      avgAlternatives: 2,
      overconfidentCases: [],
      unclarifiedCases: [],
      unverifiedCases: [],
    });
  });

  it('recovers from transient errors with retry backoff and degrades safely after exhaustion', async () => {
    const okLine = { lineId: '1', hsCode: '8471.30.19.90' } as ClassificationLinePayload;
    const flaky = vi
      .fn<() => Promise<ClassificationLinePayload | undefined>>()
      .mockRejectedValueOnce(new Error('transient upstream error'))
      .mockResolvedValueOnce(okLine);

    const recovered = await runWithSingleRetry('case-ok', flaky, [0, 0]);
    expect(recovered.line).toBe(okLine);
    expect(flaky).toHaveBeenCalledTimes(2);

    const alwaysFails = vi
      .fn<() => Promise<ClassificationLinePayload | undefined>>()
      .mockRejectedValue(new Error('AI_APICallError'));
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const failed = await runWithSingleRetry('case-fail', alwaysFails, [0, 0]);
    stderrSpy.mockRestore();

    expect(failed.line).toBeUndefined();
    expect(alwaysFails).toHaveBeenCalledTimes(3);
  });

  it('detects nested/circular 429 shapes, tracks independent mixed retry budgets, excludes sleep from latency, and maps failed clarify cases', async () => {
    const circular: { statusCode?: number; cause?: unknown } = {};
    circular.cause = circular;
    expect(isRateLimitError(circular)).toBe(false);
    expect(isRateLimitError({ status: 429 })).toBe(true);
    expect(isRateLimitError({ response: { status: 429 } })).toBe(true);
    expect(isRateLimitError({ cause: { statusCode: 429 } })).toBe(true);
    expect(isRateLimitError({ statusCode: 429 })).toBe(true);
    expect(isRateLimitError({ lastError: { statusCode: 429 } })).toBe(true);
    expect(isRateLimitError(new Error('HTTP 429: Too Many Requests'))).toBe(true);
    expect(isRateLimitError(new Error('Database connection timeout'))).toBe(false);
    expect(isRateLimitError(null)).toBe(false);

    const okLine = { lineId: '2', hsCode: '3901.10.10.00' } as ClassificationLinePayload;
    // Two 429s + one transient generic error must NOT prematurely abort before the generic budget is spent
    const mixedErrors = vi
      .fn<() => Promise<ClassificationLinePayload | undefined>>()
      .mockRejectedValueOnce({ status: 429 })
      .mockRejectedValueOnce({ response: { status: 429 } })
      .mockRejectedValueOnce(new Error('transient socket reset'))
      .mockResolvedValueOnce(okLine);

    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const recovered = await runWithSingleRetry('case-mixed', mixedErrors, [5, 5], [25, 25, 25]);
    stderrSpy.mockRestore();

    expect(recovered.line).toBe(okLine);
    expect(mixedErrors).toHaveBeenCalledTimes(4);
    // Latency measures the successful fn() call itself, not the ~55ms of backoff sleeps
    expect(recovered.latencyMs).toBeLessThan(40);

    const exhausted429 = vi
      .fn<() => Promise<ClassificationLinePayload | undefined>>()
      .mockRejectedValue({ statusCode: 429, message: 'Too Many Requests' });
    const stderrExhaust = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const failed429 = await runWithSingleRetry('case-429-fail', exhausted429, [0, 0], [1, 1, 1]);
    stderrExhaust.mockRestore();

    expect(failed429.line).toBeUndefined();
    expect(exhausted429).toHaveBeenCalledTimes(4);

    expect(
      toFailedClarifyCaseResult({
        id: 'amb-fail',
        query: 'Bolso',
        expectedHs4: null,
        expectedHs6: null,
        expectedHs10: null,
        missingCriticalParams: ['material'],
      }),
    ).toEqual({
      id: 'amb-fail',
      hsCode: 'FAILED',
      verifiedAgainstDb: false,
      clarified: false,
      expectsClarification: true,
      clarifiedOrLowConf: false,
      alternativesCount: 0,
    });
  });
});
