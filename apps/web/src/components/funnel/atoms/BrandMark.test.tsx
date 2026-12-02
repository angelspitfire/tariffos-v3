import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('renders the Haforis pill logo with default home link and badge', () => {
    render(<BrandMark />);

    const link = screen.getByRole('link', { name: 'Haforis, ir al inicio' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveTextContent('Haforis');
    expect(link).toHaveTextContent('RGI 1–6');
  });

  it('supports custom badgeText and hiding the badge', () => {
    const { rerender } = render(<BrandMark badgeText="RGI 1–6 · VE" />);
    expect(screen.getByRole('link')).toHaveTextContent('RGI 1–6 · VE');

    rerender(<BrandMark showBadge={false} />);
    expect(screen.getByRole('link')).not.toHaveTextContent('RGI 1–6');
  });
});
