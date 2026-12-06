import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  A2UICanvasComponent,
  A2UIDossierComponent,
} from '@tariffos/shared-types';
import { getJurisdictionById } from '@/lib/workspace/jurisdictions';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { DossierView } from '../organisms/DossierView';
import { WorkspaceCanvasPane } from '../organisms/WorkspaceCanvasPane';

const sampleProfile = {
  ...DEFAULT_USER_PROFILE,
  fullName: 'Ana Aduana',
  email: 'ana@agencia.ve',
  companyName: 'Agencia Aduanal VE',
  brokerLicense: 'SENIAT-1234',
};

const compressorDossier: A2UIDossierComponent = {
  type: 'dossier',
  id: 'dos-rtf-100',
  title: 'Dictamen · Compresor de Aire de Tornillo RTF-100',
  hsCode: '8414.80.12.00',
  officialDescription: 'Los demás — Compresores de aire — De tornillo',
  jurisdictionName: 'Venezuela (SENIAT — Decreto 4.944)',
  confidenceLevel: 'Alto',
  confidencePct: 90,
  confidenceReason: 'Compresor estacionario de tornillo rotativo 75 kW / 8 bar encaja en RGI 1 y RGI 6.',
  rgiSteps: [
    {
      rule: 'RGI 1',
      note: 'Sección XVI, Cap. 84',
      application: 'Partida 84.14 — Compresores de aire',
      conclusion: 'Partida 84.14',
    },
    {
      rule: 'RGI 6',
      note: 'Subpartida nacional 10 dígitos',
      application: '8414.80.1 (Aire) → 8414.80.12.00 (De tornillo)',
      conclusion: '8414.80.12.00',
    },
  ],
  legalNotes: ['Nota 1 Sección XVI', 'Nota 2 Capítulo 84'],
  technicalSpecs: [
    { key: 'Potencia', value: '75 kW (100 HP)' },
    { key: 'Presión', value: '0,8 MPa (8 bar)' },
  ],
  permits: [],
  flags: [
    {
      type: 'warn',
      title: 'Salvaguardias / AD',
      text: 'Verificar medidas antidumping o salvaguardias vigentes para origen extrazona.',
    },
    {
      type: 'info',
      title: 'OGA / Régimen Legal',
      text: 'Decreto 4.944 registra AEC 14BK, Unidad Física u.',
    },
  ],
  rejectedAlternatives: [
    {
      hsCode: '8414.30.99.00',
      reason: 'Compresor de aire de línea industrial, no circuito frigorífico.',
      rule: 'RGI 1 y RGI 6',
    },
  ],
  unresolved: [
    'Confirmar ausencia de chasis remolcable con ruedas en ficha técnica.',
    'Definir despacho separado vs. CAU / Subcapítulo III Cap. 98 para el set completo.',
  ],
  reviewStatus: 'in_review',
  verifiedAgainstOfficial: true,
};

describe('DossierView visual report & Canvas RGI routing', () => {
  it('shows verdict, alerts, and approval before collapsed questions and technical alternatives', async () => {
    const user = userEvent.setup();
    const onOpenRgi = vi.fn();

    const { container } = render(
      <DossierView
        dossier={compressorDossier}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onOpenRgi={onOpenRgi}
      />,
    );

    // Verdict, alerts, approval, and RGI classification diagram are immediately visible
    const approveBtn = screen.getByRole('button', { name: /Aprobar y sellar/i });
    expect(approveBtn).toBeInTheDocument();
    expect(screen.getByText('Salvaguardias / AD')).toBeInTheDocument();
    expect(screen.getByText(/Verificar medidas antidumping/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI/i })).toBeInTheDocument();

    // Questions and secondary technical/alternatives details are collapsed by default
    const techToggle = screen.getByRole('button', { name: /Sustento técnico, alternativas y notas legales/i });
    const questionsToggle = screen.getByRole('button', { name: /Dudas por confirmar \(2\)/i });
    expect(techToggle).toHaveAttribute('aria-expanded', 'false');
    expect(questionsToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Alternativas Rechazadas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Confirmar ausencia de chasis remolcable/i)).not.toBeInTheDocument();

    // Review warning & status appear at the top before RGI diagram & approval bar
    const html = container.innerHTML;
    expect(html.indexOf('Agente Clasificador (RGI)')).toBeLessThan(html.indexOf('Diagrama de decisión RGI'));
    expect(html.indexOf('Diagrama de decisión RGI')).toBeLessThan(html.indexOf('Aprobar y sellar'));
    expect(html.indexOf('Aprobar y sellar')).toBeLessThan(html.indexOf('Sustento técnico, alternativas y notas legales'));
    expect(html.indexOf('Aprobar y sellar')).toBeLessThan(html.indexOf('Dudas por confirmar'));

    await user.click(screen.getByRole('button', { name: /Ver comparador completo/i }));
    expect(onOpenRgi).toHaveBeenCalledTimes(1);

    // Expanding technical details reveals rejected alternatives table
    await user.click(techToggle);
    expect(screen.getByText(/Alternativas Rechazadas/i)).toBeInTheDocument();
    expect(screen.getAllByText('8414.30.99.00').length).toBeGreaterThanOrEqual(1);

    // Expanding questions reveals the pending checklist
    await user.click(questionsToggle);
    expect(screen.getByText(/Confirmar ausencia de chasis remolcable/i)).toBeInTheDocument();
  });

  it('uses an explicit select for sealing policy and shifts primary CTA to Descargar PDF once approved', async () => {
    const user = userEvent.setup();
    const onChangeWorkflowMode = vi.fn();

    const { rerender } = render(
      <DossierView
        dossier={compressorDossier}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onChangeWorkflowMode={onChangeWorkflowMode}
      />,
    );

    const policySelect = screen.getByRole('combobox', { name: /Política de sellado/i });
    expect(policySelect).toHaveValue('agent_decides');
    await user.selectOptions(policySelect, 'always_review');
    expect(onChangeWorkflowMode).toHaveBeenCalledWith('always_review');

    const pdfBtnUnapproved = screen.getByRole('button', { name: /Descargar PDF/i });
    expect(pdfBtnUnapproved.className).not.toContain('bg-accent-brand');

    rerender(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'approved' }}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onChangeWorkflowMode={onChangeWorkflowMode}
      />,
    );

    const pdfBtnApproved = screen.getByRole('button', { name: /Descargar PDF/i });
    expect(pdfBtnApproved.className).toContain('bg-accent-brand');
  });

  it('renders full RGI step conclusions inside role="img" without 20-char mid-word truncation', () => {
    const longConclusion = 'Compresor estacionario de tornillo rotativo 75 kW clasificado por texto de partida';
    const dossierWithLongStep: A2UIDossierComponent = {
      ...compressorDossier,
      rgiSteps: [
        {
          rule: 'RGI 1 — Texto de partida',
          application: longConclusion,
          conclusion: longConclusion,
        },
      ],
    };

    render(
      <DossierView
        dossier={dossierWithLongStep}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
      />,
    );

    const diagram = screen.getByRole('img', { name: /Diagrama de decisión RGI de 8414\.80\.12\.00/i });
    expect(diagram.textContent).toContain('RGI 1 — Texto de partida');
    expect(diagram.textContent).toContain(longConclusion);
  });

  it('activates the rgi_comparator tab in WorkspaceCanvasPane instead of falling back to dossier', async () => {
    const components: A2UICanvasComponent[] = [compressorDossier];

    render(
      <WorkspaceCanvasPane
        components={components}
        activeTab="rgi_comparator"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onSelectTab={vi.fn()}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );

    expect(await screen.findByText(/Recorrido RGI \(1 → 6\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Alternativas Descartadas/i)).toBeInTheDocument();
  });

  it('mounts DutyCalculatorView on demand when activeTab is calculator even if only dossier was emitted, and displays submitted compliance notes', async () => {
    const dossierWithNote: A2UIDossierComponent = {
      ...compressorDossier,
      reviewStatus: 'in_review',
      approvalMeta: {
        status: 'in_review',
        updatedAt: '2026-11-27T12:00:00.000Z',
        complianceNotes: 'Adjuntar factura comercial sellada y catálogo técnico.',
      },
    };

    const { rerender } = render(
      <WorkspaceCanvasPane
        components={[dossierWithNote]}
        activeTab="dossier"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onSelectTab={vi.fn()}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(/Adjuntar factura comercial sellada y catálogo técnico\./i),
    ).toBeInTheDocument();

    rerender(
      <WorkspaceCanvasPane
        components={[dossierWithNote]}
        activeTab="calculator"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onSelectTab={vi.fn()}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );

    expect(screen.getByRole('tab', { name: /Tributos CIF/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByLabelText(/Valor Factura/i)).toBeInTheDocument();
    expect(screen.getByTestId('kpi-cif-value')).toBeInTheDocument();
  });

  it('renders SealStamp with agent identity and date inside DossierApprovalBar when approved', () => {
    const sealedDossier: A2UIDossierComponent = {
      ...compressorDossier,
      reviewStatus: 'approved',
      approvalMeta: {
        status: 'approved',
        updatedAt: '2026-11-28T10:00:00.000Z',
        approvedBy: 'Carlos Méndez',
        brokerLicense: 'SENIAT-420',
      },
    };

    render(
      <WorkspaceCanvasPane
        components={[sealedDossier]}
        activeTab="dossier"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onSelectTab={vi.fn()}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );

    const stamp = screen.getByRole('img', { name: /Dictamen sellado por Carlos Méndez el 28\/11\/2026/i });
    expect(stamp).toBeInTheDocument();
    expect(stamp).toHaveTextContent('Sellado · SENIAT');
    expect(stamp).toHaveTextContent('Lic. SENIAT-420');
  });

  it('shows RGI diagram by default and collapses secondary details while keeping approval calm in clean draft_ai', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'draft_ai', unresolved: [], flags: [{ type: 'info', title: 'Régimen', text: 'Libre' }] }}
        profile={sampleProfile}
        workflowMode="direct_seal"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onOpenRgi={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Aprobar y sellar/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI/i })).toBeInTheDocument();
    expect(screen.queryByText(/Alternativas Rechazadas/i)).not.toBeInTheDocument();
    // OfficialScheduleAuditBar hides redundant jurisdiction badge in embedded verified mode & DossierApprovalBar avoids duplicate StatusPill
    expect(screen.getAllByText('Venezuela (SENIAT — Decreto 4.944)')).toHaveLength(1);
    expect(screen.getAllByText('Borrador IA')).toHaveLength(1);
    expect(container.querySelector('.border-l-amber-500\\/80')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Sustento técnico, alternativas y notas legales/i }));
    expect(screen.getByText(/Alternativas Rechazadas/i)).toBeInTheDocument();
  });

  it('shows a visible pending-questions indicator in the classification header and deduplicates OGA Permit flags', async () => {
    const user = userEvent.setup();
    const dossierWithDuplicatePermitFlag: A2UIDossierComponent = {
      ...compressorDossier,
      permits: [{ code: 'RL-5', name: 'Certificado Sanitario', organism: 'MPPS (Salud)' }],
      flags: [
        { type: 'warn', title: 'OGA Permit: RL-5 (MPPS (Salud)): Certificado Sanitario', text: 'Requisito previo al despacho.' },
        { type: 'warn', title: 'Salvaguardias / AD', text: 'Verificar medidas antidumping.' },
      ],
    };

    render(
      <DossierView
        dossier={dossierWithDuplicatePermitFlag}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
      />,
    );

    // OGA permit appears in Permisos y controles OGA, not duplicated in Flags de medidas y cumplimiento
    expect(screen.getByText(/Permisos y controles OGA \(1\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/OGA Permit: RL-5/i)).not.toBeInTheDocument();
    expect(screen.getByText('Salvaguardias / AD')).toBeInTheDocument();

    // Visible indicator right in the header where the classification is shown
    const headerQuestionsBadge = screen.getByRole('button', { name: /2 dudas por confirmar/i });
    expect(headerQuestionsBadge).toBeInTheDocument();
    expect(screen.queryByText(/Confirmar ausencia de chasis remolcable/i)).not.toBeInTheDocument();

    await user.click(headerQuestionsBadge);
    expect(screen.getByText(/Confirmar ausencia de chasis remolcable/i)).toBeInTheDocument();
  });

  it('filters out internal tariff-schedule verification checks from Dudas por confirmar', () => {
    const dossierWithInternalChecks: A2UIDossierComponent = {
      ...compressorDossier,
      unresolved: [
        'Confirmar vigencia exacta de los 2 dígitos nacionales (.20) y requisitos de Régimen Legal Importación 5,6,12 en el arancel oficial de Venezuela (Decreto 4.944 y reformas activas).',
        'País de origen de la mercancía',
      ],
    };

    render(
      <DossierView
        dossier={dossierWithInternalChecks}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /1 duda por confirmar/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /2 dudas por confirmar/i })).not.toBeInTheDocument();
  });

  it('provides a collapsible 7-attribute merceological sheet in DossierView that re-evaluates on submit', async () => {
    const user = userEvent.setup();
    const onReevaluateSpecs = vi.fn();

    render(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'approved' }}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onReevaluateSpecs={onReevaluateSpecs}
      />,
    );

    const sheetToggle = screen.getByRole('button', { name: /Ficha merceológica y análisis morfológico/i });
    expect(sheetToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Naturaleza \/ Materia constitutiva/i)).not.toBeInTheDocument();

    await user.click(sheetToggle);
    expect(sheetToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Naturaleza \/ Materia constitutiva/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirmar ficha y clasificar/i }));
    expect(onReevaluateSpecs).toHaveBeenCalledTimes(1);
  });

  it('hydrates SignatureQuickModal with updated profile name and license when opened after profile hydration', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'approved' }}
        profile={{ ...DEFAULT_USER_PROFILE, fullName: '', brokerLicense: '' }}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onSaveSignature={vi.fn()}
      />,
    );

    rerender(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'approved' }}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onSaveSignature={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Descargar PDF/i }));
    expect(screen.getByDisplayValue('Ana Aduana')).toBeInTheDocument();
    expect(screen.getByDisplayValue('SENIAT-1234')).toBeInTheDocument();
  });

  it('renders enriched permits and fiscalProposals in DossierView and keys fiscal decisions by dossier.id', async () => {
    const user = userEvent.setup();
    const onDecideFiscalProposal = vi.fn().mockResolvedValue(true);
    const sharedProposal = {
      id: 'agreement-ve-BR-8414801900',
      kind: 'trade_agreement' as const,
      title: 'Convenio preferencial: MERCOSUR / ACE-59 (ALADI)',
      referenceCode: 'MERCOSUR / ACE-59 (ALADI)',
      discountPercent: 100,
      potentialAdValoremPercent: 0,
      requiredDocument: 'Certificado de Origen MERCOSUR / ALADI',
      rationale: 'Preferencia referencial 100% para bienes de capital.',
      status: 'pending_broker_approval' as const,
    };
    const dossierLine1: A2UIDossierComponent = {
      ...compressorDossier,
      id: 'batch-1-line-1',
      permits: [
        {
          code: 'RL-3',
          organism: 'MPPS',
          name: 'Permiso Sanitario',
          mandatory: false,
          applicability: 'conditional_exempt',
          rationale: 'Uso industrial excluido del permiso sanitario humano.',
          preShipmentAction: 'Declarar uso industrial en expediente.',
        },
      ],
      fiscalProposals: [sharedProposal],
    };
    const dossierLine2: A2UIDossierComponent = {
      ...compressorDossier,
      id: 'batch-1-line-2',
      fiscalProposals: [sharedProposal],
    };

    const { rerender } = render(
      <DossierView
        dossier={dossierLine1}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onDecideFiscalProposal={onDecideFiscalProposal}
      />,
    );

    expect(screen.getByText(/Exento por uso/i)).toBeInTheDocument();
    expect(screen.getByText(/Declarar uso industrial en expediente\./i)).toBeInTheDocument();
    expect(screen.getByText(/Convenios y exoneraciones \(1\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Aprobar propuesta/i }));
    expect(onDecideFiscalProposal).toHaveBeenCalledWith('agreement-ve-BR-8414801900', 'approved');
    expect(screen.getByText(/Aprobada por despachante/i)).toBeInTheDocument();

    rerender(
      <DossierView
        dossier={dossierLine2}
        profile={sampleProfile}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onDecideFiscalProposal={onDecideFiscalProposal}
      />,
    );

    expect(screen.queryByText(/Aprobada por despachante/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aprobar propuesta/i })).toBeInTheDocument();
  });

  it('exports unapproved draft PDF immediately without signature modal, requires signature once approved, and shows 1 emitted artifact count', async () => {
    const user = userEvent.setup();
    const onExportPdf = vi.fn();
    const onSaveSignature = vi.fn();
    const profileNoSig = { ...sampleProfile, brokerSignatureDataUrl: undefined };

    const { rerender } = render(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'draft_ai' }}
        profile={profileNoSig}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onSaveSignature={onSaveSignature}
        onExportPdf={onExportPdf}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Descargar PDF/i }));
    expect(onExportPdf).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <DossierView
        dossier={{ ...compressorDossier, reviewStatus: 'approved' }}
        profile={profileNoSig}
        workflowMode="agent_decides"
        onApprove={vi.fn()}
        onRequestReview={vi.fn()}
        onSaveSignature={onSaveSignature}
        onExportPdf={onExportPdf}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Descargar PDF/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const singleDossierComponents: A2UICanvasComponent[] = [compressorDossier];
    render(
      <WorkspaceCanvasPane
        components={singleDossierComponents}
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /Abrir drawer de artefactos/i })).toBeNull();
    expect(screen.getByText('Dictamen')).toBeInTheDocument();

    // If user switches to a derived tab while the emitted dossier is not in openTabs, keep drawer trigger visible
    render(
      <WorkspaceCanvasPane
        components={singleDossierComponents}
        activeTab="calculator"
        openTabs={[
          {
            key: 'canvas-current:calculator',
            messageId: 'canvas-current',
            kind: 'calculator',
            kindLabel: 'Tributos CIF',
            code: compressorDossier.hsCode,
            title: 'Liquidación CIF',
            createdAt: '',
            versionNumber: 1,
            isPrimary: false,
            emittedDirectly: false,
          },
        ]}
        canvasArtifacts={[
          {
            key: 'canvas-current:dossier',
            messageId: 'canvas-current',
            kind: 'dossier',
            kindLabel: 'Dictamen',
            code: compressorDossier.hsCode,
            title: compressorDossier.officialDescription,
            createdAt: '',
            versionNumber: 1,
            isPrimary: true,
            emittedDirectly: true,
          },
          {
            key: 'canvas-current:calculator',
            messageId: 'canvas-current',
            kind: 'calculator',
            kindLabel: 'Tributos CIF',
            code: compressorDossier.hsCode,
            title: 'Liquidación CIF',
            createdAt: '',
            versionNumber: 1,
            isPrimary: false,
            emittedDirectly: false,
          },
        ]}
        activeArtifactKey="canvas-current:calculator"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={sampleProfile}
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Abrir drawer de artefactos/i })).toBeInTheDocument();
  });
});
