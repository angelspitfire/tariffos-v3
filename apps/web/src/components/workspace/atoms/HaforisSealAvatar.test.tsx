// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HaforisSealAvatar } from './HaforisSealAvatar';

describe('HaforisSealAvatar', () => {
  it('renders the Haforis open customs seal in idle state without thinking ring', () => {
    const { container } = render(<HaforisSealAvatar state="idle" size="sm" />);

    const img = screen.getByRole('img', { name: /haforis/i });
    expect(img).toHaveAttribute('data-haforis-seal-state', 'idle');
    expect(container.querySelector('[data-haforis-thinking-ring]')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('renders an animated thinking ring when state is thinking', () => {
    const { container } = render(
      <HaforisSealAvatar state="thinking" size="xs" label="haforis. analizando" />,
    );

    const img = screen.getByRole('img', { name: 'haforis. analizando' });
    expect(img).toHaveAttribute('data-haforis-seal-state', 'thinking');
    expect(container.querySelector('[data-haforis-thinking-ring]')).not.toBeNull();
  });
});
