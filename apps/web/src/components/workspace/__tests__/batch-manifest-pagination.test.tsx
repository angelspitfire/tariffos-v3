import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import { BatchManifestTable } from '../molecules/BatchManifestTable';

function makeItems(count: number): A2UIBatchItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    lineNumber: idx + 1,
    description: `Producto ${idx + 1}`,
    sourceDoc: 'FACTURA.pdf',
    quantityText: '10 UN',
    hsCode: '2106.90.30.32',
    adValoremPercent: 10,
    vatPercent: 16,
    legalRegime: 'General',
    fobValue: 100 + idx,
    currencyCode: 'USD',
    status: 'needs_review',
  }));
}

function getSummary(text: string) {
  return screen.getByText(
    (_, node) => node?.tagName === 'SPAN' && (node.textContent ?? '').includes(text),
  );
}

describe('BatchManifestTable pagination', () => {
  it('paginates 15 items with default page size 10 and navigates between pages', () => {
    const items = makeItems(15);
    render(<BatchManifestTable items={items} selectedLine={null} onSelectLine={vi.fn()} />);

    expect(screen.getByText('Producto 1')).toBeInTheDocument();
    expect(screen.getByText('Producto 10')).toBeInTheDocument();
    expect(screen.queryByText('Producto 11')).not.toBeInTheDocument();
    expect(getSummary('Mostrando 1–10 de 15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    expect(screen.queryByText('Producto 1')).not.toBeInTheDocument();
    expect(screen.getByText('Producto 11')).toBeInTheDocument();
    expect(screen.getByText('Producto 15')).toBeInTheDocument();
    expect(getSummary('Mostrando 11–15 de 15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Página anterior' }));
    expect(screen.getByText('Producto 1')).toBeInTheDocument();
  });

  it('allows changing page size to show more items per page', () => {
    const items = makeItems(15);
    render(<BatchManifestTable items={items} selectedLine={null} onSelectLine={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Ítems por página'), { target: { value: '25' } });

    expect(screen.getByText('Producto 1')).toBeInTheDocument();
    expect(screen.getByText('Producto 15')).toBeInTheDocument();
    expect(getSummary('Mostrando 1–15 de 15')).toBeInTheDocument();
  });

  it('clamps to valid page when filtered items shrink below current page', () => {
    const { rerender } = render(
      <BatchManifestTable items={makeItems(15)} selectedLine={null} onSelectLine={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(screen.getByText('Producto 11')).toBeInTheDocument();

    rerender(<BatchManifestTable items={makeItems(3)} selectedLine={null} onSelectLine={vi.fn()} />);
    expect(screen.getByText('Producto 1')).toBeInTheDocument();
    expect(screen.getByText('Producto 3')).toBeInTheDocument();
    expect(getSummary('Mostrando 1–3 de 3')).toBeInTheDocument();
  });

  it('auto-syncs current page when selectedLine jumps beyond current page and ignores Enter on child buttons', () => {
    const items = makeItems(15);
    const onSelectLine = vi.fn();
    const { rerender } = render(
      <BatchManifestTable items={items} selectedLine={1} onSelectLine={onSelectLine} />,
    );

    expect(getSummary('Mostrando 1–10 de 15')).toBeInTheDocument();

    const copyButtons = screen.getAllByRole('button', { name: /Copiar código/i });
    fireEvent.keyDown(copyButtons[0]!, { key: 'Enter' });
    expect(onSelectLine).not.toHaveBeenCalled();

    rerender(<BatchManifestTable items={items} selectedLine={12} onSelectLine={onSelectLine} />);
    expect(screen.getByText('Producto 12')).toBeInTheDocument();
    expect(getSummary('Mostrando 11–15 de 15')).toBeInTheDocument();
  });
});
