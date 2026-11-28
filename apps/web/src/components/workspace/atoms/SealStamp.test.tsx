import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SealStamp } from './SealStamp';

describe('SealStamp', () => {
  it('renders full stamp with SENIAT jurisdiction, HS code, agent name, license, and formatted UTC date', () => {
    render(
      <SealStamp
        hsCode="8504.40.90.00"
        approvedAt="2026-03-05T12:00:00.000Z"
        approvedBy="María Pérez"
        brokerLicense="1234"
      />,
    );

    const stamp = screen.getByRole('img', { name: 'Dictamen sellado por María Pérez el 05/03/2026' });
    expect(stamp).toBeInTheDocument();
    expect(stamp).toHaveTextContent('SELLADO · SENIAT');
    expect(stamp).toHaveTextContent('8504.40.90.00');
    expect(stamp).toHaveTextContent('05/03/2026 · María Pérez · Lic. 1234');
  });

  it('renders compact mini stamp variant with accessible label', () => {
    render(<SealStamp variant="mini" hsCode="8504.40.90.00" />);

    const mini = screen.getByLabelText('Sellado');
    expect(mini).toHaveTextContent('SELLADO');
    expect(mini).toHaveAttribute('title', 'Sellado');
  });

  it('adds tos-stamp animation class only when animate is true', () => {
    const { rerender } = render(<SealStamp hsCode="8504.40.90.00" approvedAt="2026-03-05T12:00:00.000Z" />);
    expect(screen.getByRole('img').className).not.toContain('tos-stamp');

    rerender(<SealStamp hsCode="8504.40.90.00" approvedAt="2026-03-05T12:00:00.000Z" animate />);
    expect(screen.getByRole('img').className).toContain('tos-stamp');
  });
});
