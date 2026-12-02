// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import { BatchItemAlternativesPanel } from './BatchItemAlternativesPanel';

const SAMPLE_ITEM: A2UIBatchItem = {
  lineNumber: 1,
  description: 'Transformador monofásico 25 kVA',
  sourceDoc: 'Cotizacion Yawei R3.pdf',
  quantityText: '6 u',
  fobValue: 4638.93,
  currencyCode: 'USD',
  hsCode: '8504.33.00.00',
  adValoremPercent: 14,
  vatPercent: 16,
  legalRegime: 'RL-20',
  status: 'needs_review',
  confidenceLevel: 'Medio',
  confidencePct: 74,
  rgiPath: [
    { rule: 'RGI 1', application: 'Partida 85.04 transformadores eléctricos', conclusion: 'Partida 85.04' },
    { rule: 'RGI 6', application: 'Subpartida 8504.33 potencia > 16 kVA y <= 500 kVA', conclusion: '8504.33.00.00' },
  ],
  candidates: [
    {
      hsCode: '8504.21.00.00',
      title: 'Transformadores de dieléctrico líquido <= 650 kVA',
      adValoremPercent: 14,
      legalRegime: 'RL-20',
      confidenceLevel: 'Medio',
      confidencePct: 20,
      whyApply: 'Si es de aceite',
      whyNot: 'Falta confirmar aceite',
      recommended: false,
    },
  ],
  rejectedAlternatives: [
    { hsCode: '8504.90.30.00', rule: 'RGI 1', reason: 'Partes de transformadores' },
    { hsCode: '8504.34.00.00', rule: 'RGI 6', reason: 'Potencia > 500 kVA' },
    { hsCode: '8504.50.00.00', rule: 'RGI 1', reason: 'Bobinas de reactancia' },
    { hsCode: '8504.10.00.00', rule: 'RGI 1', reason: 'Balastos para lámparas' },
  ],
};

describe('BatchItemAlternativesPanel', () => {
  it('renders illuminated RGI decision diagram and collapses excess rejected alternatives behind a toggle', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <BatchItemAlternativesPanel
        item={SAMPLE_ITEM}
        currentHsCode="8504.33.00.00"
        onApplyHsCode={vi.fn()}
      />,
    );

    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI de 8504\.33\.00\.00/i })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-winning-path="true"]').length).toBeGreaterThanOrEqual(3);

    expect(screen.queryByText('8504.10.00.00')).not.toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: /Ver 2 descartados más/i });
    await user.click(toggleBtn);
    expect(screen.getByText('8504.10.00.00')).toBeInTheDocument();
  });
});
