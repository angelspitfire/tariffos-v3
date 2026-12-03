import { describe, expect, it } from 'vitest';
import {
  computePinnedJourneyState,
  resolveStepSelectionState,
} from '../hooks/use-pinned-journey';

describe('pinned journey pure scroll math', () => {
  it('maps clamped scroll progress [0..1] to activeStep, spineProgress, and digitProgress', () => {
    expect(computePinnedJourneyState(-0.2)).toEqual({
      activeStep: 0,
      spineProgress: 0,
      digitProgress: 0,
    });
    expect(computePinnedJourneyState(0.3)).toEqual({
      activeStep: 1,
      spineProgress: 0.3 * 1.08,
      digitProgress: 0,
    });
    expect(computePinnedJourneyState(0.625)).toEqual({
      activeStep: 2,
      spineProgress: 0.625 * 1.08,
      digitProgress: 0.5,
    });
    expect(computePinnedJourneyState(1.2)).toEqual({
      activeStep: 3,
      spineProgress: 1,
      digitProgress: 1,
    });
  });

  it('computes explicit step selection offsets accurately', () => {
    expect(resolveStepSelectionState(0)).toEqual({ activeStep: 0, spineProgress: 0.25, digitProgress: 0 });
    expect(resolveStepSelectionState(2)).toEqual({ activeStep: 2, spineProgress: 0.75, digitProgress: 1 });
    expect(resolveStepSelectionState(3)).toEqual({ activeStep: 3, spineProgress: 1, digitProgress: 1 });
  });
});
