// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HeroSpotlightFrame } from '../atoms/HeroSpotlightFrame';
import { LiveBatchDemoCard } from '../molecules/LiveBatchDemoCard';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  cleanup();
});

describe('Micro-demos performance & accessibility (Wave 4)', () => {
  it('pauses LiveBatchDemoCard when offscreen via IntersectionObserver and exposes an accessible pause toggle', () => {
    vi.useFakeTimers();
    let ioCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
    const disconnect = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {
        disconnect();
      }
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const { unmount } = render(<LiveBatchDemoCard />);
    expect(screen.getByText('5 de 6')).toBeInTheDocument();
    expect(screen.getByText('Falta dato')).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: /Pausar demostración de lote/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    expect(toggleBtn.className).toContain('min-h-9');

    // Offscreen: timer must not cycle away from initial 5 de 6
    act(() => {
      ioCallback?.([{ isIntersecting: false }]);
    });
    act(() => {
      vi.advanceTimersByTime(520 * 8);
    });
    expect(screen.getByText('5 de 6')).toBeInTheDocument();

    // Visible: timer advances step through cycle reset (1 de 6)
    act(() => {
      ioCallback?.([{ isIntersecting: true }]);
    });
    act(() => {
      vi.advanceTimersByTime(520 * 7);
    });
    expect(screen.queryByText('5 de 6')).not.toBeInTheDocument();

    // User pauses: state remains frozen across future ticks
    const snapshot = screen.getByText(/\d+ de 6/).textContent;
    fireEvent.click(screen.getByRole('button', { name: /Pausar demostración de lote/i }));
    const resumeBtn = screen.getByRole('button', { name: /Reanudar demostración de lote/i });
    expect(resumeBtn).toHaveAttribute('aria-pressed', 'true');

    act(() => {
      vi.advanceTimersByTime(520 * 4);
    });
    expect(screen.getByText(snapshot!)).toBeInTheDocument();

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('throttles HeroSpotlightFrame mousemove DOM reads to 1 requestAnimationFrame per frame and cancels on mouseleave', () => {
    const queued: Array<FrameRequestCallback> = [];
    let nextId = 1;
    vi.stubGlobal('requestAnimationFrame', vi.fn((cb: FrameRequestCallback) => {
      queued.push(cb);
      return nextId++;
    }));
    const cancelSpy = vi.fn();
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);

    const { container } = render(
      <HeroSpotlightFrame>
        <div>Contenido hero</div>
      </HeroSpotlightFrame>,
    );
    const frame = container.firstElementChild as HTMLElement;
    const rectSpy = vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
      right: 400,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.mouseMove(frame, { clientX: 100, clientY: 50 });
    fireEvent.mouseMove(frame, { clientX: 200, clientY: 100 });
    fireEvent.mouseMove(frame, { clientX: 300, clientY: 150 });

    // Only one frame scheduled and zero synchronous layout reads during mousemove burst
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(rectSpy).not.toHaveBeenCalled();

    act(() => {
      queued.shift()?.(16);
    });
    expect(rectSpy).toHaveBeenCalledTimes(1);
    expect(frame.style.transform).toContain('rotateX(');

    // Schedule another frame then mouseleave before it runs -> cancelled
    fireEvent.mouseMove(frame, { clientX: 250, clientY: 80 });
    expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
    fireEvent.mouseLeave(frame);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });
});
