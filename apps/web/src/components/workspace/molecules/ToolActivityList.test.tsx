// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToolActivityList } from './ToolActivityList';

describe('ToolActivityList multi-step agent visibility (Fase 3)', () => {
  it('keeps single active pill when only 1 running tool is present', () => {
    render(
      <ToolActivityList
        items={[
          {
            toolCallId: 'tc-1',
            toolName: 'classify_item',
            completed: false,
            preliminaryPhase: 'Aplicando RGI 1→6 y notas legales…',
          },
        ]}
      />,
    );

    expect(screen.getByText('Aplicando RGI 1→6 y notas legales…')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pasos del agente')).not.toBeInTheDocument();
  });

  it('renders a live stepper card showing completed steps alongside the running step', () => {
    render(
      <ToolActivityList
        items={[
          { toolCallId: 'tc-1', toolName: 'search_tariff', completed: true, args: { query: 'Inversor 5kW' } },
          {
            toolCallId: 'tc-2',
            toolName: 'classify_item',
            completed: false,
            preliminaryPhase: 'Aplicando RGI 1→6 y notas legales…',
          },
        ]}
      />,
    );

    const stepper = screen.getByLabelText('Pasos del agente');
    expect(stepper).toHaveTextContent('Arancel consultado');
    expect(stepper).toHaveTextContent('Aplicando RGI 1→6 y notas legales…');
    expect(stepper.className).toContain('rounded-full');
  });

  it('expands settled multi-step tools into an ordered list of steps', async () => {
    const user = userEvent.setup();
    render(
      <ToolActivityList
        items={[
          { toolCallId: 'tc-1', toolName: 'search_tariff', completed: true, args: { query: 'Inversor solar' } },
          { toolCallId: 'tc-2', toolName: 'classify_item', completed: true, args: { hsCode: '8504.40.90.00' } },
        ]}
      />,
    );

    const toggle = screen.getByRole('button', { name: /Completado · 2 pasos/i });
    await user.click(toggle);
    const list = screen.getByRole('list', { name: /Historial de pasos del agente/i });
    expect(list).toHaveTextContent('Arancel consultado');
    expect(list).toHaveTextContent('Clasificación completada');
  });

  it('hides recovered intermediate tool errors when a fallback tool succeeds in the same turn and deduplicates repeated errors', () => {
    const { rerender } = render(
      <ToolActivityList
        items={[
          { toolCallId: 'tc-e1', toolName: 'enqueue_invoice_batch', completed: true, isError: true, args: { fileName: 'Cotizacion.pdf' } },
          { toolCallId: 'tc-e2', toolName: 'enqueue_invoice_batch', completed: true, isError: true, args: { fileName: 'Cotizacion.pdf' } },
          { toolCallId: 'tc-ok', toolName: 'analyze_invoice_manifest', completed: true, args: { documentReference: 'Cotizacion.pdf' } },
        ]}
      />,
    );

    expect(screen.queryByText(/Error al encolar factura/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Manifiesto procesado/i)).toBeInTheDocument();

    rerender(
      <ToolActivityList
        items={[
          { toolCallId: 'tc-e1', toolName: 'enqueue_invoice_batch', completed: true, isError: true, args: { fileName: 'Cotizacion.pdf' } },
          { toolCallId: 'tc-e2', toolName: 'enqueue_invoice_batch', completed: true, isError: true, args: { fileName: 'Cotizacion.pdf' } },
        ]}
      />,
    );
    expect(screen.getAllByText(/Error al encolar factura/i)).toHaveLength(1);
  });
});
