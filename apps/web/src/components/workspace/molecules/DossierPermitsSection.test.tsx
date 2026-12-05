import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DossierPermitsSection } from './DossierPermitsSection';

describe('DossierPermitsSection', () => {
  it('renders applicability badge, pre-shipment action, and rationale when provided', () => {
    render(
      <DossierPermitsSection
        permits={[
          {
            code: 'RL-3',
            name: 'Permiso Sanitario',
            organism: 'MPPS (Salud)',
            mandatory: false,
            applicability: 'conditional_exempt',
            rationale: 'Uso exclusivamente industrial.',
            preShipmentAction: 'Declarar uso industrial en expediente.',
          },
          {
            code: 'RL-5',
            name: 'Certificado Sanitario',
            organism: 'MPPS',
            mandatory: true,
            applicability: 'mandatory',
            preShipmentAction: 'Tramitar Certificado Sanitario previo al embarque.',
          },
        ]}
      />,
    );

    expect(screen.getByText(/Permisos y controles OGA \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Exento por uso/i)).toBeInTheDocument();
    expect(screen.getByText(/Obligatorio/i)).toBeInTheDocument();
    expect(screen.getByText(/Declarar uso industrial en expediente\./i)).toBeInTheDocument();
    expect(screen.getByText(/Uso exclusivamente industrial\./i)).toBeInTheDocument();
  });
});
