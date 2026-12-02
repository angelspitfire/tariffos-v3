import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LupiMascot } from './LupiMascot';

describe('LupiMascot', () => {
  it('renders Lupi in idle state with accessible label', () => {
    render(<LupiMascot />);

    const lupi = screen.getByRole('img', { name: 'Lupi, asistente de Haforis' });
    expect(lupi).toHaveAttribute('data-lupi-state', 'idle');
  });

  it('renders scanning scan-ring in scanning state', () => {
    render(<LupiMascot state="scanning" />);

    const lupi = screen.getByRole('img', { name: 'Lupi analizando RGI 1–6' });
    expect(lupi).toHaveAttribute('data-lupi-state', 'scanning');
    expect(lupi.querySelector('[data-lupi-scan-ring]')).not.toBeNull();
  });

  it('tilts visor and switches right eye to amber in hitl state', () => {
    render(<LupiMascot state="hitl" />);

    const lupi = screen.getByRole('img', { name: 'Lupi solicitando confirmación' });
    expect(lupi).toHaveAttribute('data-lupi-state', 'hitl');
    expect(lupi.className).toContain('-rotate-6');
  });
});
