// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIBatchManifestComponent } from '@tariffos/shared-types';
import { BatchItemInspector } from '../organisms/BatchItemInspector';
import { BatchManifestTriageView } from '../organisms/BatchManifestTriageView';

const BATCH_MANIFEST: A2UIBatchManifestComponent = {
  type: 'batch_manifest',
  id: 'batch-friction-1',
  title: 'Factura COM-2026-09',
  currencyCode: 'USD',
  items: [
    {
      lineNumber: 1,
      skuOrRef: 'SKU-1',
      description: 'Válvula solenoide de bronce 1/2 pulgada',
      sourceDoc: 'factura.xlsx',
      quantityText: '10 u',
      fobValue: 450,
      currencyCode: 'USD',
      hsCode: '8481.80.99.00',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'needs_review',
    },
    {
      lineNumber: 2,
      skuOrRef: 'SKU-2',
      description: 'Motor eléctrico trifásico 5 HP',
      sourceDoc: 'factura.xlsx',
      quantityText: '2 u',
      fobValue: 1800,
      currencyCode: 'USD',
      hsCode: '8501.52.10.00',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'needs_review',
    },
  ],
};

describe('Batch triage friction & keyboard shortcuts', () => {
  it('allows skipping to next pending item and exiting triage mode without confirming', async () => {
    const user = userEvent.setup();
    render(<BatchManifestTriageView manifest={BATCH_MANIFEST} />);

    await user.click(screen.getByRole('button', { name: /Iniciar Triage rápido/i }));
    expect(screen.getByText(/Modo Triage activo/i)).toBeTruthy();
    expect(screen.getByTestId('batch-inspector-header')).toHaveTextContent('Línea #1');

    await user.click(screen.getByRole('button', { name: /Saltar al siguiente/i }));
    expect(screen.getByTestId('batch-inspector-header')).toHaveTextContent('Línea #2');

    await user.click(screen.getByRole('button', { name: /Salir de triage/i }));
    expect(screen.queryByText(/Modo Triage activo/i)).toBeNull();
  });

  it('confirms the inspected item when Ctrl+Enter is pressed in BatchItemInspector', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(<BatchItemInspector item={BATCH_MANIFEST.items[0]!} onConfirm={onConfirm} />);
    const hsInput = screen.getByRole('textbox', { name: /Código HS/i });
    await user.click(hsInput);
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
