// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SealProposalBar } from './SealProposalBar';

const HS = '8504.40.90.00';

describe('SealProposalBar', () => {
  it('offers one primary "Sellar y exportar" plus "Calcular CIF" when the user can seal', async () => {
    const user = userEvent.setup();
    const onSealAndExport = vi.fn();
    const onOpenCalculator = vi.fn();
    render(<SealProposalBar hsCode={HS} canSeal onSealAndExport={onSealAndExport} onOpenCalculator={onOpenCalculator} />);

    expect(screen.getByText('¿Sello este dictamen?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sellar y exportar/i }));
    await user.click(screen.getByRole('button', { name: /Calcular CIF/i }));
    expect(onSealAndExport).toHaveBeenCalledTimes(1);
    expect(onOpenCalculator).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Sellar y exportar/i }).className).toContain('bg-accent-brand');
  });

  it('shows "Enviar a revisión" instead of sealing when the role cannot seal', async () => {
    const user = userEvent.setup();
    const onRequestReview = vi.fn();
    render(<SealProposalBar hsCode={HS} canSeal={false} onRequestReview={onRequestReview} />);

    expect(screen.queryByRole('button', { name: /Sellar y exportar/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Capacitado Aduanero/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enviar a revisión/i }));
    expect(onRequestReview).toHaveBeenCalledTimes(1);
  });

  it('allows tagging cliente/ref inline directly inside the verdict proposal bar', async () => {
    const user = userEvent.setup();
    const onChangeClientRef = vi.fn();
    const { rerender } = render(
      <SealProposalBar hsCode={HS} canSeal clientRef={null} onChangeClientRef={onChangeClientRef} />,
    );

    await user.click(screen.getByRole('button', { name: 'Cliente o referencia en la propuesta' }));
    const input = screen.getByLabelText(/Cliente o referencia del despacho/i);
    await user.type(input, 'Importadora Andes · BL-901{Enter}');
    expect(onChangeClientRef).toHaveBeenCalledWith('Importadora Andes · BL-901');

    rerender(
      <SealProposalBar hsCode={HS} canSeal clientRef="Importadora Andes · BL-901" onChangeClientRef={onChangeClientRef} />,
    );
    expect(screen.getByRole('button', { name: /Cliente o referencia en la propuesta/i })).toHaveTextContent('Importadora Andes · BL-901');
  });

  it('renders the seal certification and a quiet PDF download once approved', async () => {
    const user = userEvent.setup();
    const onExportPdf = vi.fn();
    render(
      <SealProposalBar
        hsCode={HS}
        canSeal
        sealState={{ status: 'approved', approvedBy: 'Ana', brokerLicense: 'L-9', approvedAt: '2026-11-28T12:00:00.000Z' }}
        onExportPdf={onExportPdf}
      />,
    );

    expect(screen.getByRole('img', { name: /Dictamen sellado por Ana el 28\/11\/2026/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sellar y exportar/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Descargar PDF/i }));
    expect(onExportPdf).toHaveBeenCalledTimes(1);
  });

  it('exposes Ver Dictamen inline when canvas is closed and keeps Exportar PDF inside overflow menu before sealing', async () => {
    const user = userEvent.setup();
    const onSaveSku = vi.fn();
    const onOpenRgi = vi.fn();
    const onOpenDossier = vi.fn();
    const onExportPdf = vi.fn();
    render(
      <SealProposalBar
        hsCode={HS}
        canSeal
        onSaveSku={onSaveSku}
        onOpenRgi={onOpenRgi}
        onOpenDossier={onOpenDossier}
        onExportPdf={onExportPdf}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Ver Dictamen/i }));
    expect(onOpenDossier).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Exportar PDF/i })).toBeNull();

    const trigger = screen.getByRole('button', { name: 'Más acciones' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('menuitem', { name: /Exportar PDF/i }));
    expect(onExportPdf).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole('menuitem', { name: /Guardar SKU/i }));
    expect(onSaveSku).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole('menuitem', { name: /Camino RGI/i }));
    expect(onOpenRgi).toHaveBeenCalledTimes(1);

    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('hides duplicate client ref chip, prompt question, and Ver Dictamen when canvasOpen is true', () => {
    const { rerender } = render(
      <SealProposalBar
        hsCode={HS}
        canSeal
        canvasOpen
        clientRef={null}
        onChangeClientRef={vi.fn()}
        onSealAndExport={vi.fn()}
        onOpenCalculator={vi.fn()}
        onOpenDossier={vi.fn()}
        onExportPdf={vi.fn()}
      />,
    );

    expect(screen.queryByText('¿Sello este dictamen?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cliente o referencia en la propuesta' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ver Dictamen/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Exportar PDF/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Sellar y exportar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Calcular CIF/i })).toBeInTheDocument();

    rerender(
      <SealProposalBar
        hsCode={HS}
        canSeal={false}
        canvasOpen
        clientRef={null}
        onChangeClientRef={vi.fn()}
        onRequestReview={vi.fn()}
        onOpenDossier={vi.fn()}
      />,
    );
    expect(screen.getByText(/Capacitado Aduanero/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cliente o referencia en la propuesta' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ver Dictamen/i })).toBeNull();

    rerender(
      <SealProposalBar
        hsCode={HS}
        canSeal
        canvasOpen
        clientRef="Cliente X"
        onChangeClientRef={vi.fn()}
        sealState={{ status: 'approved', approvedBy: 'Ana', approvedAt: '2026-11-28T12:00:00.000Z' }}
        onOpenDossier={vi.fn()}
        onExportPdf={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Cliente o referencia en la propuesta' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ver Dictamen/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Descargar PDF/i })).toBeInTheDocument();
  });
});
