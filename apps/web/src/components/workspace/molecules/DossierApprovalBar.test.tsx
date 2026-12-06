import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIDossierComponent, AgencyMemberSummary } from '@tariffos/shared-types';
import { DossierApprovalBar } from './DossierApprovalBar';

const baseDossier: A2UIDossierComponent = {
  type: 'dossier',
  id: 'dos-test',
  title: 'Dictamen Técnico',
  hsCode: '8504.40.90.00',
  officialDescription: 'Los demás convertidores estáticos',
  jurisdictionName: 'Venezuela (SENIAT)',
  confidencePct: 72,
  confidenceLevel: 'Medio',
  rgiSteps: [],
  legalNotes: [],
  technicalSpecs: [],
  permits: [],
  reviewStatus: 'draft_ai',
  agentReviewTrigger: {
    reason: 'Confianza preliminar 72%.',
    missingFields: ['Certificado de conformidad'],
    invokedBySkill: 'Agente Clasificador (RGI)',
  },
};

const sampleMembers: AgencyMemberSummary[] = [
  {
    userId: 'user-2',
    email: 'revisor@agencia.com',
    fullName: 'María Pérez',
    role: 'REVIEWER',
  },
];

describe('DossierApprovalBar', () => {
  it('renders trigger banner in draft_ai and fires approve callbacks', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onChangeStatus = vi.fn();

    render(
      <DossierApprovalBar
        dossier={baseDossier}
        workflowMode="agent_decides"
        agencyRole="OWNER"
        onApprove={onApprove}
        onChangeStatus={onChangeStatus}
      />,
    );

    expect(screen.getByText('Agente Clasificador (RGI)')).toBeInTheDocument();
    expect(screen.getByText('Certificado de conformidad')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Aprobar y sellar/i }));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onChangeStatus).toHaveBeenCalledWith('approved', undefined);
  });

  it('shows compliance note banner in in_review state', () => {
    render(
      <DossierApprovalBar
        dossier={{
          ...baseDossier,
          reviewStatus: 'in_review',
          approvalMeta: {
            status: 'in_review',
            complianceNotes: 'Validar potencia nominal en ficha',
            updatedAt: '2026-12-01T10:00:00Z',
          },
        }}
        workflowMode="agent_decides"
      />,
    );

    expect(screen.getByText(/Nota de revisión:/i)).toBeInTheDocument();
    expect(screen.getByText('Validar potencia nominal en ficha')).toBeInTheDocument();
  });

  it('shows SealStamp banner and hides approve button when approved', () => {
    render(
      <DossierApprovalBar
        dossier={{
          ...baseDossier,
          reviewStatus: 'approved',
          approvalMeta: {
            status: 'approved',
            approvedBy: 'Carlos Ruiz',
            brokerLicense: 'SENIAT-102',
            updatedAt: '2026-12-01T12:00:00Z',
          },
        }}
        workflowMode="direct_seal"
        agencyRole="OWNER"
      />,
    );

    expect(screen.getByText(/Dictamen sellado y listo para declaración aduanera/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aprobar y sellar/i })).not.toBeInTheDocument();
  });

  it('shows policy selector for OWNER and read-only label for OPERATOR, and forwards review assignee', async () => {
    const user = userEvent.setup();
    const onChangeWorkflowMode = vi.fn();
    const onRequestReview = vi.fn();

    const { rerender } = render(
      <DossierApprovalBar
        dossier={baseDossier}
        workflowMode="agent_decides"
        agencyRole="OWNER"
        teamMembers={sampleMembers}
        onChangeWorkflowMode={onChangeWorkflowMode}
        onRequestReview={onRequestReview}
      />,
    );

    const policySelect = screen.getByRole('combobox', { name: 'Política de sellado' });
    await user.selectOptions(policySelect, 'always_review');
    expect(onChangeWorkflowMode).toHaveBeenCalledWith('always_review');

    await user.click(screen.getByRole('button', { name: /Dejar en revisión/i }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Asignar capacitado aduanero' }), 'user-2');
    await user.click(screen.getByRole('button', { name: /Confirmar revisión/i }));
    expect(onRequestReview).toHaveBeenCalledWith('Pendiente de revisión documental.', 'user-2', 'María Pérez');

    rerender(
      <DossierApprovalBar
        dossier={baseDossier}
        workflowMode="always_review"
        agencyRole="ANALYST"
        onChangeWorkflowMode={onChangeWorkflowMode}
      />,
    );

    expect(screen.queryByRole('combobox', { name: 'Política de sellado' })).not.toBeInTheDocument();
    expect(screen.getByText('Política: Revisión obligatoria')).toBeInTheDocument();
  });

  it('hides sealing button when isTrialPlan is true even for OWNER in direct_seal mode', () => {
    render(
      <DossierApprovalBar
        dossier={baseDossier}
        workflowMode="direct_seal"
        agencyRole="OWNER"
        isTrialPlan
      />,
    );

    expect(screen.queryByRole('button', { name: /Aprobar y sellar/i })).not.toBeInTheDocument();
  });

  it('uses a neutral surface in clean draft_ai, amber only for in_review/trigger, and omits StatusPill when embedded', () => {
    const cleanDraft: A2UIDossierComponent = {
      ...baseDossier,
      confidencePct: 95,
      confidenceLevel: 'Alto',
      agentReviewTrigger: undefined,
    };

    const { container, rerender } = render(
      <DossierApprovalBar
        dossier={cleanDraft}
        workflowMode="direct_seal"
        agencyRole="OWNER"
        embedded
      />,
    );

    const section = container.querySelector('section');
    expect(section?.className).not.toContain('amber-500');
    expect(screen.queryByText('Borrador IA')).toBeNull();

    rerender(
      <DossierApprovalBar
        dossier={{
          ...cleanDraft,
          reviewStatus: 'in_review',
          approvalMeta: { status: 'in_review', updatedAt: '2026-12-01T10:00:00Z' },
        }}
        workflowMode="agent_decides"
        agencyRole="OWNER"
        embedded
      />,
    );
    expect(container.querySelector('section')?.className).toContain('amber-500');
    expect(screen.queryByText('En revisión')).toBeNull();

    rerender(
      <DossierApprovalBar
        dossier={baseDossier}
        workflowMode="agent_decides"
        agencyRole="OWNER"
        embedded={false}
      />,
    );
    expect(container.querySelector('section')?.className).toContain('amber-500');
    expect(screen.getByText('En revisión')).toBeInTheDocument();
  });
});
