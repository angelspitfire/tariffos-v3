// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AssistantRuntimeProvider, ThreadPrimitive, useExternalStoreRuntime } from '@assistant-ui/react';
import type { ThreadMessageLike } from '@assistant-ui/react';
import { buildWorkspaceInlineActions } from '@/lib/workspace/inline-actions';
import { EveMessageItem } from './EveMessageItem';
import { WorkspaceMessageBubble } from './WorkspaceMessageBubble';

function RenderSingleMessage({
  message,
  onClassify = vi.fn(),
}: {
  message: ThreadMessageLike;
  onClassify?: (prompt: string) => void;
}) {
  const inlineActions = buildWorkspaceInlineActions({
    onSelectCanvasMessage: vi.fn(),
    onExportPdf: vi.fn(),
    onSaveSku: vi.fn(),
    onClassify,
  });
  const runtime = useExternalStoreRuntime({
    isRunning: false,
    messages: [message],
    convertMessage: (m: ThreadMessageLike) => m,
    onNew: async () => undefined,
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Root>
        <ThreadPrimitive.Messages>
          {({ message: item }) => (
            <EveMessageItem
              message={item}
              jurisdictionId="ve-seniat"
              approvalWorkflowMode="agent_decides"
              inlineActions={inlineActions}
            />
          )}
        </ThreadPrimitive.Messages>
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  );
}

describe('EveMessageItem status handling', () => {
  it('shows analyzing loader only while assistant message is actively running', () => {
    render(
      <RenderSingleMessage
        message={{
          id: 'm-run',
          role: 'assistant',
          createdAt: new Date('2026-11-26T12:00:00.000Z'),
          content: [],
          status: { type: 'running' },
        }}
      />,
    );

    expect(screen.getByText('Analizando consulta…')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders an inline error alert instead of spinning when turn settles with incomplete error', () => {
    render(
      <RenderSingleMessage
        message={{
          id: 'm-err',
          role: 'assistant',
          createdAt: new Date('2026-11-26T12:00:00.000Z'),
          content: [],
          status: { type: 'incomplete', reason: 'error', error: 'Insufficient credits' },
        }}
      />,
    );

    expect(screen.queryByText('Analizando consulta…')).toBeNull();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/Créditos insuficientes/i);
    expect(alert.className).toContain('rounded-field');
    expect(alert.className).not.toContain('rounded-surface-sm');
  });

  it('maintains consistent hook order when switching between user and assistant roles and renders semantic <time>', () => {
    const createdAt = new Date('2026-11-26T12:00:00.000Z');
    const { rerender, container } = render(
      <RenderSingleMessage
        message={{
          id: 'm-switch',
          role: 'user',
          createdAt,
          content: [{ type: 'text', text: 'Consulta inicial' }],
        }}
      />,
    );

    const userTime = container.querySelector('time');
    expect(userTime).not.toBeNull();
    expect(userTime?.getAttribute('datetime')).toBe(createdAt.toISOString());
    expect(userTime?.className).toContain('text-ink-on-inverted/85');

    rerender(
      <RenderSingleMessage
        message={{
          id: 'm-switch',
          role: 'assistant',
          createdAt,
          content: [{ type: 'text', text: 'Respuesta técnica' }],
          status: { type: 'complete', reason: 'stop' },
        }}
      />,
    );

    expect(screen.getByText('Respuesta técnica')).toBeTruthy();
    const assistantTime = container.querySelector('time');
    expect(assistantTime).not.toBeNull();
    expect(assistantTime?.getAttribute('datetime')).toBe(createdAt.toISOString());
  });

  it('hides raw extracted [Adjunto: ...] body text in user bubbles and shows clean filename chips', () => {
    render(
      <RenderSingleMessage
        message={{
          id: 'u-att-1',
          role: 'user',
          createdAt: new Date('2026-11-26T12:00:00.000Z'),
          content: [
            {
              type: 'text',
              text: 'DAME LAS CARACTERISTICAS\n\n[Adjunto: PI_RTF100.pdf]\nLINEA SECRETA DEL PDF QUE NO DEBE VERSE EN EL CHAT',
            },
            {
              type: 'file',
              data: 'AQID',
              mimeType: 'image/png',
              filename: 'placa.png',
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('DAME LAS CARACTERISTICAS')).toBeTruthy();
    expect(screen.getByText('PI_RTF100.pdf')).toBeTruthy();
    expect(screen.getByText('placa.png')).toBeTruthy();
    expect(screen.queryByText(/LINEA SECRETA DEL PDF/i)).toBeNull();
  });

  it('renders 1-click contextual follow-up chips on settled assistant document summaries and dispatches prompt on click', () => {
    const onClassify = vi.fn();
    render(
      <RenderSingleMessage
        onClassify={onClassify}
        message={{
          id: 'a-doc-1',
          role: 'assistant',
          createdAt: new Date('2026-11-26T12:00:00.000Z'),
          content: [
            {
              type: 'text',
              text: 'Compresor de aire de tornillo RTF-100, motor 75 kW, presión 8 bar, acompañado por secador refrigerativo y tanque de 2.000 L según factura proforma.',
            },
          ],
          status: { type: 'complete', reason: 'stop' },
        }}
      />,
    );

    const chip = screen.getByRole('button', { name: /Clasificar equipo principal/i });
    fireEvent.click(chip);
    expect(onClassify).toHaveBeenCalledWith(expect.stringMatching(/Clasifica el equipo principal/i));
  });

  it('renders ContextSourcePills on settled classification turn showing tariff and legal notes', () => {
    render(
      <RenderSingleMessage
        message={{
          id: 'a-src-1',
          role: 'assistant',
          createdAt: new Date('2026-11-28T12:00:00.000Z'),
          status: { type: 'complete', reason: 'stop' },
          content: [
            {
              type: 'tool-call',
              toolCallId: 'tc-1',
              toolName: 'classify_item',
              args: { description: 'Inversor solar 5 kW' },
              result: {
                envelope: {
                  assistantMessage: 'Clasificado en 8504.40.90.00.',
                  classificationStatus: 'classified',
                  inlineComponents: [],
                  canvasComponents: [
                    {
                      type: 'dossier',
                      id: 'd-1',
                      title: 'Dictamen',
                      hsCode: '8504.40.90.00',
                      officialDescription: 'Convertidores estáticos',
                      jurisdictionName: 'Venezuela',
                      rgiSteps: [],
                      legalNotes: ['Nota 2 Sección XVI'],
                      technicalSpecs: [],
                      permits: [],
                    },
                  ],
                },
              },
            },
            { type: 'text', text: 'Clasificado en 8504.40.90.00.' },
          ],
        }}
      />,
    );

    const pills = screen.getByLabelText('Contexto y fuentes consultadas');
    expect(pills).toHaveTextContent('Arancel VE 2026');
    expect(pills).toHaveTextContent('Notas legales (1)');
  });

  it('renders Haforis brand header and non-redundant dossier follow-up chip when verdict card is present', () => {
    render(
      <RenderSingleMessage
        message={{
          id: 'a-haforis-1',
          role: 'assistant',
          createdAt: new Date('2026-12-01T15:30:00.000Z'),
          status: { type: 'complete', reason: 'stop' },
          content: [
            {
              type: 'tool-call',
              toolCallId: 'tc-v',
              toolName: 'classify_item',
              args: { description: 'Café tostado' },
              result: {
                envelope: {
                  assistantMessage: 'Sugiero 0901.21.00.20.',
                  classificationStatus: 'classified',
                  inlineComponents: [
                    {
                      type: 'verdict',
                      id: 'v-1',
                      hsCode: '0901.21.00.20',
                      description: 'Molido',
                      adValoremPercent: 40,
                      vatPercent: 16,
                      customsFeePercent: 1,
                      legalRegimeCode: 'RL-5',
                      legalRegimeSummary: 'RL-5 (MPPS): Certificado',
                      confidenceLabel: 'Alto (95%)',
                      rgiApplied: ['RGI 1', 'RGI 6'],
                    },
                  ],
                  canvasComponents: [
                    {
                      type: 'dossier',
                      id: 'd-v1',
                      title: 'Dictamen',
                      hsCode: '0901.21.00.20',
                      officialDescription: 'Molido',
                      jurisdictionName: 'Venezuela',
                      rgiSteps: [],
                      legalNotes: [],
                      technicalSpecs: [],
                      permits: [],
                    },
                  ],
                },
              },
            },
            { type: 'text', text: 'Para este café tostado y molido aplica 0901.21.00.20.' },
          ],
        }}
      />,
    );

    expect(screen.getByText(/haforis/i)).toBeInTheDocument();
    expect(screen.queryByText('TariffOS')).toBeNull();
    expect(screen.getByRole('button', { name: /Copiar respuesta/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verificar permisos y recaudos previos/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Calcular liquidación CIF/i })).toBeNull();
    expect(document.querySelector('.tos-rise')).toBeNull();
  });

  it('defers ThreadInlineCards and FollowUpChips while streaming is running and reveals them once settled', () => {
    const toolContent = [
      {
        type: 'text',
        text: 'Voy a contrastar este café contra el arancel vigente.',
      },
      {
        type: 'tool-call',
        toolCallId: 'tc-stream-v',
        toolName: 'classify_item',
        args: { description: 'Café tostado' },
        result: {
          envelope: {
            assistantMessage: 'Sugiero 0901.21.00.20.',
            classificationStatus: 'classified',
            inlineComponents: [
              {
                type: 'verdict',
                id: 'v-stream-1',
                hsCode: '0901.21.00.20',
                description: 'Molido',
                adValoremPercent: 40,
                vatPercent: 16,
                customsFeePercent: 1,
                legalRegimeCode: 'RL-5',
                legalRegimeSummary: 'RL-5 (MPPS): Certificado',
                confidenceLabel: 'Alto (95%)',
                rgiApplied: ['RGI 1', 'RGI 6'],
              },
            ],
            canvasComponents: [
              {
                type: 'dossier',
                id: 'd-stream-1',
                title: 'Dictamen',
                hsCode: '0901.21.00.20',
                officialDescription: 'Molido',
                jurisdictionName: 'Venezuela',
                rgiSteps: [],
                legalNotes: [],
                technicalSpecs: [],
                permits: [],
              },
            ],
          },
        },
      },
    ];

    const { rerender } = render(
      <RenderSingleMessage
        message={{
          id: 'm-stream-order',
          role: 'assistant',
          createdAt: new Date('2026-12-01T12:00:00.000Z'),
          status: { type: 'running' },
          content: toolContent as ThreadMessageLike['content'],
        }}
      />,
    );

    expect(screen.getByText('Voy a contrastar este café contra el arancel vigente.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sellar y exportar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Verificar permisos y recaudos previos/i })).toBeNull();

    rerender(
      <RenderSingleMessage
        message={{
          id: 'm-stream-order',
          role: 'assistant',
          createdAt: new Date('2026-12-01T12:00:00.000Z'),
          status: { type: 'complete', reason: 'stop' },
          content: toolContent as ThreadMessageLike['content'],
        }}
      />,
    );

    expect(screen.getByText('0901.21.00.20')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sellar y exportar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verificar permisos y recaudos previos/i })).toBeInTheDocument();
  });

  it('omits the Retry action while the thread is running even when a previous user prompt exists', () => {
    const messages: ThreadMessageLike[] = [
      {
        id: 'u-1',
        role: 'user',
        createdAt: new Date('2026-12-03T18:00:00.000Z'),
        content: [{ type: 'text', text: 'Clasifica este motor' }],
      },
      {
        id: 'a-1',
        role: 'assistant',
        createdAt: new Date('2026-12-03T18:00:05.000Z'),
        status: { type: 'complete', reason: 'stop' },
        content: [{ type: 'text', text: 'Respuesta previa completa.' }],
      },
    ];

    function RenderThreadRunning() {
      const inlineActions = buildWorkspaceInlineActions({
        onSelectCanvasMessage: vi.fn(),
        onExportPdf: vi.fn(),
        onSaveSku: vi.fn(),
        onClassify: vi.fn(),
      });
      const runtime = useExternalStoreRuntime({
        isRunning: true,
        messages,
        convertMessage: (m: ThreadMessageLike) => m,
        onNew: async () => undefined,
      });

      return (
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadPrimitive.Root>
            <ThreadPrimitive.Messages>
              {({ message: item }) => (
                <EveMessageItem
                  message={item}
                  jurisdictionId="ve-seniat"
                  approvalWorkflowMode="agent_decides"
                  inlineActions={inlineActions}
                />
              )}
            </ThreadPrimitive.Messages>
          </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
      );
    }

    render(<RenderThreadRunning />);
    expect(screen.getByText('Respuesta previa completa.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reintentar respuesta/i })).toBeNull();
  });

  it('aligns WorkspaceMessageBubble assistant header with HaforisSealAvatar and haforis. brand label', () => {
    const inlineActions = buildWorkspaceInlineActions({
      onSelectCanvasMessage: vi.fn(),
      onExportPdf: vi.fn(),
      onSaveSku: vi.fn(),
      onClassify: vi.fn(),
    });
    render(
      <WorkspaceMessageBubble
        message={{
          id: 'wb-1',
          role: 'assistant',
          text: 'Clasificación hidratada.',
          createdAt: '2026-12-03T18:00:00.000Z',
          jurisdictionId: 've-seniat',
        }}
        inlineActions={inlineActions}
      />,
    );

    expect(screen.getByText(/haforis/i)).toBeInTheDocument();
    expect(screen.queryByText('H')).toBeNull();
  });
});
