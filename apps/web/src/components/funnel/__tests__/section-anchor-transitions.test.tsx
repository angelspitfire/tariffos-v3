import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SectionReveal } from '../atoms/SectionReveal';
import { LandingSectionNav } from '../molecules/LandingSectionNav';

describe('Section and anchor navigation transitions', () => {
  it('renders all landing section links, activates clicked anchor, moves focus, and skips modified clicks', () => {
    const target = document.createElement('section');
    target.id = 'planes';
    const scrollIntoViewMock = vi.fn();
    target.scrollIntoView = scrollIntoViewMock;
    document.body.appendChild(target);

    try {
      render(<LandingSectionNav />);
      const planesLink = screen.getByRole('link', { name: 'Planes' });

      fireEvent.click(planesLink, { metaKey: true });
      expect(scrollIntoViewMock).not.toHaveBeenCalled();

      fireEvent.click(planesLink);

      expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
      expect(planesLink).toHaveAttribute('aria-current', 'location');
      expect(target).toHaveAttribute('tabindex', '-1');
      expect(document.activeElement).toBe(target);
    } finally {
      target.remove();
    }
  });

  it('tracks intersection ratios across all observed sections rather than only latest entries', () => {
    const planes = document.createElement('section');
    planes.id = 'planes';
    const faq = document.createElement('section');
    faq.id = 'faq';
    document.body.append(planes, faq);

    let observerCallback: IntersectionObserverCallback | null = null;
    const OriginalObserver = globalThis.IntersectionObserver;
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = '';
      thresholds = [];
    }
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    try {
      render(<LandingSectionNav />);
      expect(observerCallback).not.toBeNull();

      act(() => {
        observerCallback?.(
          [{ target: planes, isIntersecting: true, intersectionRatio: 0.4 } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
      expect(screen.getByRole('link', { name: 'Planes' })).toHaveAttribute('aria-current', 'location');

      act(() => {
        observerCallback?.(
          [{ target: faq, isIntersecting: true, intersectionRatio: 0.05 } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
      expect(screen.getByRole('link', { name: 'Planes' })).toHaveAttribute('aria-current', 'location');

      act(() => {
        observerCallback?.(
          [{ target: planes, isIntersecting: false, intersectionRatio: 0 } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
      expect(screen.getByRole('link', { name: 'Preguntas' })).toHaveAttribute('aria-current', 'location');

      act(() => {
        observerCallback?.(
          [{ target: faq, isIntersecting: false, intersectionRatio: 0 } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
      expect(screen.getByRole('link', { name: 'Preguntas' })).not.toHaveAttribute('aria-current', 'location');
    } finally {
      globalThis.IntersectionObserver = OriginalObserver;
      planes.remove();
      faq.remove();
    }
  });

  it('supports rise, scale, and glide variants in SectionReveal', () => {
    const { container } = render(
      <>
        <SectionReveal variant="rise">
          <p>Bloque rise</p>
        </SectionReveal>
        <SectionReveal variant="scale">
          <p>Bloque scale</p>
        </SectionReveal>
        <SectionReveal variant="glide">
          <p>Bloque glide</p>
        </SectionReveal>
      </>,
    );
    expect(container.textContent).toContain('Bloque rise');
    expect(container.textContent).toContain('Bloque scale');
    expect(container.textContent).toContain('Bloque glide');
  });

  it('orders nav items to match DOM section order and prefixes links when basePath is provided', () => {
    const { rerender } = render(<LandingSectionNav />);
    const labels = screen.getAllByRole('link').map((el) => el.textContent);
    expect(labels).toEqual(['Demo en vivo', 'Cómo funciona', 'Capacidades', 'Planes', 'Preguntas']);

    rerender(<LandingSectionNav basePath="/" />);
    expect(screen.getByRole('link', { name: 'Demo en vivo' })).toHaveAttribute('href', '/#demo');
    expect(screen.getByRole('link', { name: 'Planes' })).toHaveAttribute('href', '/#planes');
  });
});
