import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  computePinnedJourneyState,
  resolveStepSelectionState,
  usePinnedJourney,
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

  it('scrolls desktop viewport to matching step offset on selectStep so scroll listener does not snap back', () => {
    const scrollToSpy = vi.fn();
    vi.stubGlobal('scrollTo', scrollToSpy);
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((q: string) => ({
      matches: q === '(min-width: 1024px)',
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    const el = document.createElement('section');
    Object.defineProperty(el, 'offsetHeight', { configurable: true, value: 2800 });
    el.getBoundingClientRect = () =>
      ({ top: 100, left: 0, width: 1200, height: 2800, right: 1200, bottom: 2900, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect;

    try {
      const { result } = renderHook(() => usePinnedJourney());
      result.current.containerRef.current = el;

      act(() => {
        result.current.selectStep(2);
      });

      expect(result.current.activeStep).toBe(2);
      expect(scrollToSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          top: expect.any(Number),
          behavior: 'smooth',
        }),
      );
      const scrollArg = scrollToSpy.mock.calls[0]?.[0] as { top: number };
      expect(scrollArg.top).toBeGreaterThan(1000);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
