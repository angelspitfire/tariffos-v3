import { describe, expect, it } from 'vitest';
import { classifyEvalFailure } from './eval-failure.js';

describe('classifyEvalFailure', () => {
  it('marks exact 10-digit match as hit and tracks whether target was in retrieved pool', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: '8471.30.19.90',
        retrievedHsCodes: ['8471.30.12.90', '8471.30.19.90'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: false, inPool: true });
  });

  it('supports acceptableHs10 targets for both hits and pool membership', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '8504.40.50.00',
        acceptableHs10: ['8504.40.90.00'],
        predictedHs: '8504.40.90.00',
        retrievedHsCodes: ['8504409000'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: false, inPool: true });
  });

  it('classifies retrieval_miss when target 6-digit subheading never entered candidate pool', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '3901.10.20.90',
        predictedHs: '3907.10.91.00',
        retrievedHsCodes: ['3907.10.91.00', '3907.20.00.00'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'retrieval_miss', inPool: false });
  });

  it('classifies rgi_4d_miss and rgi_6d_miss when target subheading was in pool', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '1902.19.00.10',
        predictedHs: '2106.90.60.10',
        retrievedHsCodes: ['2106.90.60.10', '1902.19.00.10'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'rgi_4d_miss', inPool: true });

    expect(
      classifyEvalFailure({
        expectedHs10: '8504.21.00.00',
        predictedHs: '8504.22.00.00',
        retrievedHsCodes: ['8504.22.00.00', '8504.21.00.00'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'rgi_6d_miss', inPool: true });
  });

  it('classifies rgi_10d_miss distinguishing inPool true vs sibling truncation (inPool false)', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '8504.40.90.00',
        predictedHs: '8504.40.10.00',
        retrievedHsCodes: ['8504.40.10.00', '8504.40.90.00'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'rgi_10d_miss', inPool: true });

    expect(
      classifyEvalFailure({
        expectedHs10: '8504.40.90.00',
        predictedHs: '8504.40.10.00',
        retrievedHsCodes: ['8504.40.10.00', '8504.40.20.00'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'rgi_10d_miss', inPool: false });
  });

  it('evaluates retrievalOnly against top 10 retrieved 6-digit subheadings', () => {
    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: '8471.30.12.90',
        retrievedHsCodes: ['8471.30.12.90'],
        retrievalOnly: true,
      }),
    ).toEqual({ isMiss: false, inPool: true });

    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: null,
        retrievedHsCodes: ['8504.40.10.00'],
        retrievalOnly: true,
      }),
    ).toEqual({ isMiss: true, stage: 'retrieval_miss', inPool: false });
  });

  it('respects exact top-10 boundary in retrievalOnly, predictedHs null in full mode, and hit10 with inPool false', () => {
    const nineWrong = Array.from({ length: 9 }, (_, i) => `990${i}.00.00.00`);
    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: null,
        retrievedHsCodes: [...nineWrong, '8471.30.12.90'],
        retrievalOnly: true,
      }),
    ).toEqual({ isMiss: false, inPool: true });

    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: null,
        retrievedHsCodes: [...nineWrong, '9999.00.00.00', '8471.30.12.90'],
        retrievalOnly: true,
      }),
    ).toEqual({ isMiss: true, stage: 'retrieval_miss', inPool: false });

    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: null,
        retrievedHsCodes: ['8471.30.19.90'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: true, stage: 'rgi_4d_miss', inPool: true });

    expect(
      classifyEvalFailure({
        expectedHs10: '8471.30.19.90',
        predictedHs: '8471.30.19.90',
        retrievedHsCodes: ['8504.40.10.00'],
        retrievalOnly: false,
      }),
    ).toEqual({ isMiss: false, inPool: false });
  });
});
