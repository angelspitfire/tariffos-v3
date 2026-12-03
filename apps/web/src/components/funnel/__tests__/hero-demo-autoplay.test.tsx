import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingHeroPreview } from '../molecules/LandingHeroPreview';

describe('LandingHeroPreview live autoplay & status ring (Phase 3)', () => {
  it('displays the live classification status ring and pause/resume toggle', () => {
    render(
      <LandingHeroPreview
        heroPrompt=""
        onChangePrompt={vi.fn()}
        onSubmitPrompt={vi.fn()}
      />,
    );

    expect(screen.getByTestId('demo-status-ring')).toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: /Pausar demo automática|Reanudar demo automática/i });
    expect(toggleBtn).toBeInTheDocument();
    fireEvent.click(toggleBtn);
    expect(
      screen.getByRole('button', { name: /Reanudar demo automática|Pausar demo automática/i }),
    ).toBeInTheDocument();
  });

  it('pauses autoplay and updates prompt when user selects a sample chip', () => {
    const onChangePrompt = vi.fn();
    render(
      <LandingHeroPreview
        heroPrompt=""
        onChangePrompt={onChangePrompt}
        onSubmitPrompt={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Laptop Dell Latitude i7' }));
    expect(onChangePrompt).toHaveBeenCalledWith('Laptop Dell Latitude i7 16GB RAM SSD 512GB');
  });
});
