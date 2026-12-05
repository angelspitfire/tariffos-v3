import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { A2UIBatchManifestComponent } from '@tariffos/shared-types';
import { A2UIEnvelopeSchema } from '@tariffos/shared-types';
import { resolveInitialDossierReview } from '@tariffos/agent';
import { POST as classifyStreamPost } from '@/app/api/classify-stream/route';
import { POST as batchPost } from '@/app/api/batch/route';
import { POST as batchUploadUrlPost } from '@/app/api/batch/upload-url/route';
import { POST as receiptUploadUrlPost } from '@/app/api/billing/receipts/upload-url/route';
import { POST as postIngestionDoc } from '@/app/api/admin/ingestion/documents/route';
import { GET as getIngestionDiff } from '@/app/api/admin/ingestion/documents/[id]/diff/route';
import { POST as publishIngestionDoc } from '@/app/api/admin/ingestion/documents/[id]/publish/route';
import {
  consumePendingQuery,
  savePendingQuery,
} from '@/lib/funnel/funnel-storage';
import { resetOfflineIngestionState } from '@/lib/admin/ingestion-offline-store';
import { getOfflineAdminState, resetOfflineAdminState } from '@/lib/admin/offline-store';
import { createWorkspacePersistence } from '@/lib/workspace/persistence';
import { LoginCard } from '@/components/funnel/organisms/LoginCard';
import { DossierApprovalBar } from '@/components/workspace/molecules/DossierApprovalBar';
import { BatchManifestTriageView } from '@/components/workspace/organisms/BatchManifestTriageView';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const originalCloudMode = process.env.NEXT_PUBLIC_CLOUD_MODE;

afterEach(() => {
  if (originalCloudMode === undefined) delete process.env.NEXT_PUBLIC_CLOUD_MODE;
  else process.env.NEXT_PUBLIC_CLOUD_MODE = originalCloudMode;
});

function extractResultEnvelope(sseBody: string) {
  const blocks = sseBody.split('\n\n').filter((b) => b.includes('event: result'));
  const dataLine = blocks[0]?.split('\n').find((l) => l.startsWith('data: '));
  return A2UIEnvelopeSchema.parse(JSON.parse(dataLine?.slice(6) ?? '{}'));
}

describe('Phase D.3 End-to-End Smoke Gate', () => {
  it('1) Hero query handoff -> POST /api/classify-stream emits SSE progress and Dictamen A2UIEnvelope', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    savePendingQuery('Inversor solar híbrido 5 kW 48V MPPT');
    const handoff = consumePendingQuery();
    expect(handoff).toBe('Inversor solar híbrido 5 kW 48V MPPT');

    const res = await classifyStreamPost(
      new Request('http://localhost/api/classify-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: handoff, countryCode: 'VE', cifValue: 5000 }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('pre_gate');
    expect(body).toContain('rgi_reasoning');
    expect(body).toContain('verifying_tariff');

    const envelope = extractResultEnvelope(body);
    const verdict = envelope.inlineComponents.find((c) => c.type === 'verdict');
    const dossier = envelope.canvasComponents.find((c) => c.type === 'dossier');
    expect(verdict?.type === 'verdict' && verdict.preferredCanvasTab).toBe('dossier');
    expect(dossier?.type === 'dossier' && dossier.hsCode.length).toBeGreaterThanOrEqual(8);
  });

  it('2) Ambiguous query triggers HITL merceological sheet & AgentReviewTrigger on incomplete dossier', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    const res = await classifyStreamPost(
      new Request('http://localhost/api/classify-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'motor eléctrico', countryCode: 'VE' }),
      }),
    );

    expect(res.status).toBe(200);
    const envelope = extractResultEnvelope(await res.text());
    expect(envelope.workflowState).toBe('needs_input');
    expect(envelope.inlineComponents.some((c) => c.type === 'merceological_sheet')).toBe(true);

    const reviewed = resolveInitialDossierReview(
      {
        type: 'dossier',
        id: 'dos-hitl',
        title: 'Motor eléctrico',
        hsCode: '8501.52.10.00',
        officialDescription: 'Motores de corriente alterna polifásicos',
        jurisdictionName: 'Venezuela (SENIAT)',
        confidencePct: 68,
        rgiSteps: [],
        legalNotes: [],
        technicalSpecs: [],
        permits: [],
        unresolved: ['Potencia nominal (kW)'],
      },
      'agent_decides',
    );
    expect(reviewed.reviewStatus).toBe('in_review');
    expect(reviewed.agentReviewTrigger?.missingFields).toContain('Potencia nominal (kW)');
  });

  it('3) Dossier 1-click approval & Tier 0 SKU precedent dual-write persistence', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn<() => void>();
    const onRequestReview = vi.fn<(note: string) => void>();

    render(
      <DossierApprovalBar
        dossier={{
          type: 'dossier',
          id: 'dos-seal',
          title: 'Inversor solar híbrido 5 kW',
          hsCode: '8504.40.90.00',
          officialDescription: 'Convertidores estáticos',
          jurisdictionName: 'Venezuela (SENIAT)',
          confidencePct: 94,
          rgiSteps: [],
          legalNotes: [],
          technicalSpecs: [],
          permits: [],
          reviewStatus: 'draft_ai',
        }}
        workflowMode="agent_decides"
        onApprove={onApprove}
        onRequestReview={onRequestReview}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Aprobar y sellar/i }));
    expect(onApprove).toHaveBeenCalledTimes(1);

    const persistence = createWorkspacePersistence();
    const now = new Date().toISOString();
    await persistence.saveSkuPrecedent({
      id: 'sku-smoke-1',
      sku: 'SG-INV5K',
      normalizedSku: 'SG-INV5K',
      title: 'Inversor solar híbrido 5 kW',
      description: 'Inversor solar híbrido 5 kW 48V',
      hsCode: '8504.40.90.00',
      jurisdictionId: 've-seniat',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      reviewStatus: 'approved',
      usageCount: 1,
      createdAt: now,
      updatedAt: now,
    });
    const loaded = await persistence.loadSkuPrecedents();
    expect(loaded.some((p) => p.sku === 'SG-INV5K')).toBe(true);
  });

  it('4) Multi-item batch via POST /api/batch and BatchManifestTriageView quick triage auto-advance', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    const batchRes = await batchPost(
      new Request('http://localhost/api/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filingId: 'fil-smoke-1',
          countryCode: 'VE',
          sourceText: 'LINE 1 | Inversor solar 5kW | 5000\nLINE 2 | Panel solar 550W | 9600',
        }),
      }),
    );
    expect(batchRes.status).toBe(200);
    const batchJson = (await batchRes.json()) as { totalItems: number };
    expect(batchJson.totalItems).toBe(2);

    const user = userEvent.setup();
    const manifest: A2UIBatchManifestComponent = {
      type: 'batch_manifest',
      id: 'batch-smoke-1',
      title: 'Lote solar',
      currencyCode: 'USD',
      items: [
        {
          lineNumber: 1,
          skuOrRef: 'SOL-INV-5K',
          description: 'Inversor solar híbrido 5kW',
          sourceDoc: 'lote-solar.xlsx',
          quantityText: '2 u',
          fobValue: 5000,
          currencyCode: 'USD',
          hsCode: '8504.40.90.00',
          adValoremPercent: 10,
          vatPercent: 16,
          legalRegime: 'Libre',
          status: 'needs_review',
          confidenceLevel: 'Medio',
          confidencePct: 74,
          confidenceReason: 'Confirmar voltaje nominal',
        },
        {
          lineNumber: 2,
          skuOrRef: 'SOL-PAN-550',
          description: 'Panel solar monocristalino 550W',
          sourceDoc: 'lote-solar.xlsx',
          quantityText: '16 u',
          fobValue: 9600,
          currencyCode: 'USD',
          hsCode: '8541.43.00.00',
          adValoremPercent: 0,
          vatPercent: 16,
          legalRegime: 'Libre',
          status: 'classified',
          confidenceLevel: 'Alto',
          confidencePct: 96,
        },
      ],
    };

    render(<BatchManifestTriageView manifest={manifest} />);
    const pendingBefore = manifest.items.filter((i) => i.status === 'needs_review').length;
    expect(pendingBefore).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Iniciar Triage rápido/i }));
    expect(screen.getByTestId('batch-inspector-header')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirmar ítem/i }));
    expect(screen.getByText(/Lote 100% verificado/i)).toBeInTheDocument();
    expect(screen.queryByTestId('batch-inspector-header')).not.toBeInTheDocument();
  });

  it('5) LoginCard clear/reset flow + upload-url gates for batch invoices and payment receipts', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    const user = userEvent.setup();
    render(<LoginCard cloudMode={false} />);

    const emailInput = screen.getByLabelText(/Correo electrónico/i);
    await user.type(emailInput, 'error@usuario.ve');
    await user.click(screen.getByRole('button', { name: /Limpiar correo electrónico/i }));
    expect(emailInput).toHaveValue('');

    await user.type(emailInput, 'broker@aduanas.ve');
    await user.click(screen.getByRole('button', { name: /¿Olvidaste tu contraseña\?/i }));
    expect(screen.getByText(/Enviamos instrucciones de recuperación/i)).toBeInTheDocument();

    const batchUrlRes = await batchUploadUrlPost(
      new Request('http://localhost/api/batch/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'factura-pesada.pdf',
          contentType: 'application/pdf',
          sizeBytes: 6_000_000,
        }),
      }),
    );
    expect(batchUrlRes.status).toBe(200);
    expect(await batchUrlRes.json()).toEqual({ mode: 'offline', directInline: true });

    const receiptUrlRes = await receiptUploadUrlPost(
      new Request('http://localhost/api/billing/receipts/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'comprobante-zelle.png',
          contentType: 'image/png',
          sizeBytes: 256_000,
        }),
      }),
    );
    expect(receiptUrlRes.status).toBe(200);
    expect(await receiptUrlRes.json()).toEqual({ mode: 'offline', directInline: true });
  });

  it('6) Admin Ingestion lifecycle: stage VE draft -> preview diff -> publish -> record audit log', async () => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    resetOfflineIngestionState();
    resetOfflineAdminState();

    const stageRes = await postIngestionDoc(
      new Request('http://localhost/api/admin/ingestion/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: 'VE',
          legalType: 'LEGAL_NOTE',
          hierarchyPath: 'seniat-smoke',
          title: 'Providencia Smoke Test SENIAT',
          sourceFormat: 'markdown',
          validFromDate: '2026-11-27',
          content: '# Artículo 1\nRegla para máquinas de la partida 85.17.',
        }),
      }),
    );
    expect(stageRes.status).toBe(201);
    const stagedJson = (await stageRes.json()) as { document: { id: string; status: string } };
    expect(stagedJson.document.status).toBe('DRAFT');

    const diffRes = await getIngestionDiff(
      new Request(`http://localhost/api/admin/ingestion/documents/${stagedJson.document.id}/diff`),
      { params: Promise.resolve({ id: stagedJson.document.id }) },
    );
    expect(diffRes.status).toBe(200);

    const publishRes = await publishIngestionDoc(
      new Request(`http://localhost/api/admin/ingestion/documents/${stagedJson.document.id}/publish`, {
        method: 'POST',
      }),
      { params: Promise.resolve({ id: stagedJson.document.id }) },
    );
    expect(publishRes.status).toBe(200);
    const pubJson = (await publishRes.json()) as { result: { status: string } };
    expect(pubJson.result.status).toBe('PUBLISHED');

    const audits = getOfflineAdminState().auditLogs;
    expect(audits.some((a) => a.action === 'ingestion.draft_published')).toBe(true);
  });
});
