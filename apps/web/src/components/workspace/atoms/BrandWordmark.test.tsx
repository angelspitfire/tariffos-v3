import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BrandWordmark } from './BrandWordmark';

describe('BrandWordmark', () => {
  it('renders a button with default Haforis accessible label and visible wordmark', () => {
    render(<BrandWordmark />);

    const button = screen.getByRole('button', {
      name: 'Haforis, volver al espacio de trabajo',
    });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveTextContent('aforis');
  });

  it('supports a custom ariaLabel and fires onClick when clicked', () => {
    const onClick = vi.fn();
    render(<BrandWordmark onClick={onClick} ariaLabel="Ir al inicio de Haforis" />);

    const button = screen.getByRole('button', { name: 'Ir al inicio de Haforis' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders a link with optional badgeText when href is provided', () => {
    render(<BrandWordmark href="/" badgeText="RGI 1–6 · VE" ariaLabel="Haforis, ir al inicio" />);

    const link = screen.getByRole('link', { name: 'Haforis, ir al inicio' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveTextContent('aforis');
    expect(link).toHaveTextContent('RGI 1–6 · VE');
  });

  it('supports size="lg" for larger marketing headers while keeping md as default', () => {
    const { rerender } = render(<BrandWordmark />);
    expect(screen.getByText('aforis')).toHaveClass('text-[16px]');

    rerender(<BrandWordmark size="lg" />);
    expect(screen.getByText('aforis')).toHaveClass('text-[20px]');
  });
});
