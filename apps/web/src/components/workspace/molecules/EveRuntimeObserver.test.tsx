import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { A2UIEnvelope } from '@tariffos/shared-types';
import { EveRuntimeObserver } from './EveRuntimeObserver';

interface MockThreadState {
  messages: readonly {
    id: string;
    role: string;
    createdAt?: Date;
    content: readonly unknown[];
  }[];
  isRunning: boolean;
}

const mockState = vi.hoisted<{ current: MockThreadState }>(() => ({
  current: { messages: [], isRunning: false },
}));

const mockAui = vi.hoisted(() => ({
  subscribe: vi.fn(() => () => undefined),
  thread: {
    getState: vi.fn(() => mockState.current),
    append: vi.fn(),
  },
}));

vi.mock('@assistant-ui/react', () => ({
  useAui: () => mockAui,
  useAuiState: (selector: (s: { thread: MockThreadState }) => unknown) =>
    selector({ thread: mockState.current }),
}));

function buildSampleEnvelope(): A2UIEnvelope {
  return {
    assistantMessage: 'Clasificado en 8504.40.90.00.',
    classificationStatus: 'classified',
    workflowState: 'classified',
    inlineComponents: [],
    canvasComponents: [
      {
        type: 'dossier',
        id: 'dossier-1',
        title: 'Dictamen Técnico',
        hsCode: '8504.40.90.00',
        officialDescription: 'Los demás convertidores estáticos',
        jurisdictionName: 'Venezuela (SENIAT)',
        confidencePct: 95,
        confidenceLevel: 'Alto',
        rgiSteps: [],
        legalNotes: [],
        technicalSpecs: [],
        permits: [],
        reviewStatus: 'draft_ai',
      },
    ],
  };
}

describe('EveRuntimeObserver', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.current = { messages: [], isRunning: false };
  });

  it('syncs streaming Canvas activity and settled A2UI envelopes when thread state updates via useAuiState', () => {
    const onStreamingActivity = vi.fn();
    const onRuntimeStatus = vi.fn();
    const onEnvelopeDiscovered = vi.fn();
    const onSyncMessages = vi.fn();
    const onRegisterSend = vi.fn();

    const { rerender } = render(
      <EveRuntimeObserver
        jurisdictionId="ve-seniat"
        approvalWorkflowMode="agent_decides"
        onStreamingActivity={onStreamingActivity}
        onRuntimeStatus={onRuntimeStatus}
        onEnvelopeDiscovered={onEnvelopeDiscovered}
        onSyncMessages={onSyncMessages}
        onRegisterSend={onRegisterSend}
      />,
    );

    // 1. Streaming classify_item tool call (aui.subscribe does NOT fire for child thread scope)
    mockState.current = {
      isRunning: true,
      messages: [
        { id: 'u-1', role: 'user', content: [{ type: 'text', text: 'Inversor solar 5 kW' }] },
        {
          id: 'a-1',
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: 'call-1',
              toolName: 'classify_item',
              args: { description: 'Inversor solar 5 kW' },
              result: { phase: 'Aplicando RGI 1→6…' },
              isPreliminary: true,
              isError: false,
            },
          ],
        },
      ],
    };

    rerender(
      <EveRuntimeObserver
        jurisdictionId="ve-seniat"
        approvalWorkflowMode="agent_decides"
        onStreamingActivity={onStreamingActivity}
        onRuntimeStatus={onRuntimeStatus}
        onEnvelopeDiscovered={onEnvelopeDiscovered}
        onSyncMessages={onSyncMessages}
        onRegisterSend={onRegisterSend}
      />,
    );

    expect(onRuntimeStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isRunning: true,
        phaseLabel: 'Aplicando RGI 1→6…',
      }),
    );
    expect(onStreamingActivity).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'dossier',
          phaseLabel: 'Aplicando RGI 1→6…',
        }),
      ]),
    );

    // 2. Settled turn with A2UI envelope
    const envelope = buildSampleEnvelope();
    mockState.current = {
      isRunning: false,
      messages: [
        { id: 'u-1', role: 'user', content: [{ type: 'text', text: 'Inversor solar 5 kW' }] },
        {
          id: 'a-1',
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: 'call-1',
              toolName: 'classify_item',
              args: { description: 'Inversor solar 5 kW' },
              result: { envelope },
              isError: false,
            },
            { type: 'text', text: envelope.assistantMessage },
          ],
        },
      ],
    };

    rerender(
      <EveRuntimeObserver
        jurisdictionId="ve-seniat"
        approvalWorkflowMode="agent_decides"
        onStreamingActivity={onStreamingActivity}
        onRuntimeStatus={onRuntimeStatus}
        onEnvelopeDiscovered={onEnvelopeDiscovered}
        onSyncMessages={onSyncMessages}
        onRegisterSend={onRegisterSend}
      />,
    );

    expect(onEnvelopeDiscovered).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'a-1',
        role: 'assistant',
        envelope: expect.objectContaining({
          classificationStatus: 'classified',
        }),
      }),
    );
    expect(onSyncMessages).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'u-1', role: 'user' }),
        expect.objectContaining({ id: 'a-1', role: 'assistant' }),
      ]),
      'a-1',
    );
  });

  it('re-registers the imperative send callback when a mounted slot becomes active again', () => {
    const noopRegister = vi.fn();
    const activeRegister = vi.fn();

    const { rerender } = render(
      <EveRuntimeObserver
        jurisdictionId="ve-seniat"
        approvalWorkflowMode="agent_decides"
        onRegisterSend={noopRegister}
      />,
    );

    expect(noopRegister).toHaveBeenCalledWith(expect.any(Function));
    expect(activeRegister).not.toHaveBeenCalled();

    rerender(
      <EveRuntimeObserver
        jurisdictionId="ve-seniat"
        approvalWorkflowMode="agent_decides"
        onRegisterSend={activeRegister}
      />,
    );

    expect(activeRegister).toHaveBeenCalledWith(expect.any(Function));
  });
});
