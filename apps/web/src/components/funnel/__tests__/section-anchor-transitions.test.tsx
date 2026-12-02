import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SectionReveal } from '../atoms/SectionReveal';
import { LandingSectionNav } from '../molecules/LandingSectionNav';

describe('Section and anchor navigation transitions', () => {
  it('renders all landing section links and activates the clicked anchor with smooth scroll', () => {
    const target = document.createElement('section');
    target.id = 'planes';
    const scrollIntoViewMock = vi.fn();
    target.scrollIntoView = scrollIntoViewMock;
    document.body.appendChild(target);

    try {
      render(<LandingSectionNav />);
      const planesLink = screen.getByRole('link', { name: 'Planes' });
      fireEvent.click(planesLink);

      expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
      expect(planesLink).toHaveAttribute('aria-current', 'location');
    } finally {
      target.remove();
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
});
