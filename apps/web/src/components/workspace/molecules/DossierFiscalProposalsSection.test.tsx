import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DossierFiscalProposalsSection } from './DossierFiscalProposalsSection';

describe('DossierFiscalProposalsSection', () => {
  it('renders post-classification fiscal proposals and supports 1-click broker HITL approval or rejection', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();

    render(
      <DossierFiscalProposalsSection
        proposals={[
          {
            id: 'agreement-ve-BR-8421210000',
            kind: 'trade_agreement',
            title: 'Convenio preferencial: MERCOSUR / ACE-59 (ALADI)',
            referenceCode: 'MERCOSUR / ACE-59 (ALADI)',
            discountPercent: 100,
            potentialAdValoremPercent: 0,
            requiredDocument: 'Certificado de Origen MERCOSUR / ALADI',
            rationale: 'Preferencia referencial 100% para bienes de capital.',
            status: 'pending_broker_approval',
          },
        ]}
        onDecide={onDecide}
      />,
    );

    expect(screen.getByText(/Convenios y exoneraciones \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Ad Valorem potencial: 0%/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Aprobar propuesta/i }));
    expect(onDecide).toHaveBeenCalledWith('agreement-ve-BR-8421210000', 'approved');
    expect(screen.getByText(/Aprobada por despachante/i)).toBeInTheDocument();
  });

  it('keeps proposal pending if onDecide returns false or rejects', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(false);

    render(
      <DossierFiscalProposalsSection
        proposals={[
          {
            id: 'agreement-ve-BR-8421210000',
            kind: 'trade_agreement',
            title: 'Convenio preferencial: MERCOSUR',
            referenceCode: 'ACE-59',
            requiredDocument: 'Certificado de Origen',
            rationale: 'Preferencia 100%.',
            status: 'pending_broker_approval',
          },
        ]}
        onDecide={onDecide}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Aprobar propuesta/i }));
    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Aprobada por despachante/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aprobar propuesta/i })).toBeInTheDocument();
  });
});
