import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('renders the Haforis check-seal logo with lowercase haforis. wordmark and badge', () => {
    const { container } = render(<BrandMark />);

    const link = screen.getByRole('link', { name: 'Haforis, ir al inicio' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveTextContent('haforis.');
    expect(link).toHaveTextContent('RGI 1–6');
    expect(container.querySelector('svg[data-brand-seal="true"]')).toBeInTheDocument();
  });

  it('supports custom badgeText and hiding the badge', () => {
    const { rerender } = render(<BrandMark badgeText="RGI 1–6 · VE" />);
    expect(screen.getByRole('link')).toHaveTextContent('RGI 1–6 · VE');

    rerender(<BrandMark showBadge={false} />);
    expect(screen.getByRole('link')).not.toHaveTextContent('RGI 1–6');
  });
});
