// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ContextSourcePill } from '@/lib/workspace/context-sources';
import { ContextSourcePills } from './ContextSourcePills';

const SOURCES: ContextSourcePill[] = [
  { id: 's1', kind: 'tariff', label: 'Arancel VE 2026' },
  { id: 's2', kind: 'legal', label: 'Notas legales (2)' },
  { id: 's3', kind: 'bcv', label: 'Tasa BCV vigente' },
];

describe('ContextSourcePills', () => {
  it('renders nothing when sources list is empty', () => {
    const { container } = render(<ContextSourcePills sources={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders up to 2 sources inline without a collapse toggle', () => {
    render(<ContextSourcePills sources={SOURCES.slice(0, 2)} />);
    expect(screen.getByText('Arancel VE 2026')).toBeInTheDocument();
    expect(screen.getByText('Notas legales (2)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fuentes verificadas/i })).toBeNull();
  });

  it('collapses 3+ sources behind an expandable pill and toggles them on click', async () => {
    const user = userEvent.setup();
    render(<ContextSourcePills sources={SOURCES} />);

    const toggle = screen.getByRole('button', { name: /3 fuentes verificadas/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Arancel VE 2026')).toBeNull();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Arancel VE 2026')).toBeInTheDocument();
    expect(screen.getByText('Notas legales (2)')).toBeInTheDocument();
    expect(screen.getByText('Tasa BCV vigente')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Arancel VE 2026')).toBeNull();
  });
});
