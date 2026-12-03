import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingHeroPreview } from '../molecules/LandingHeroPreview';

function ControlledHeroPreview() {
  const [prompt, setPrompt] = useState('');
  return (
    <LandingHeroPreview
      heroPrompt={prompt}
      onChangePrompt={setPrompt}
      onSubmitPrompt={vi.fn()}
    />
  );
}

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
    const pauseBtn = screen.getByRole('button', { name: 'Pausar demo automática' });
    expect(pauseBtn).toBeInTheDocument();

    fireEvent.click(pauseBtn);
    const resumeBtn = screen.getByRole('button', { name: 'Reanudar demo automática' });
    expect(resumeBtn).toBeInTheDocument();

    fireEvent.click(resumeBtn);
    expect(screen.getByRole('button', { name: 'Pausar demo automática' })).toBeInTheDocument();
  });

  it('pauses autoplay on sample selection and exits manual mode when resumed', () => {
    render(<ControlledHeroPreview />);

    fireEvent.click(screen.getByRole('button', { name: 'Laptop Dell Latitude i7' }));
    const input = screen.getByRole('textbox', { name: /Describe una mercancía/i });
    expect(input).toHaveValue('Laptop Dell Latitude i7 16GB RAM SSD 512GB');

    const resumeBtn = screen.getByRole('button', { name: 'Reanudar demo automática' });
    fireEvent.click(resumeBtn);

    expect(input).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Pausar demo automática' })).toBeInTheDocument();
  });
});
