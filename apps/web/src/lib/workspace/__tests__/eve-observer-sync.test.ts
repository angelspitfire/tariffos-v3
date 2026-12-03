import { describe, expect, it, vi } from 'vitest';
import {
  collectEveObserverSyncBatch,
  type EveObserverCachedMsg,
} from '../eve-observer-sync';

describe('collectEveObserverSyncBatch streaming fast-path', () => {
  it('skips re-serializing envelopes on text-only streaming chunks and refreshes when settled', () => {
    const msgCache = new Map<string, EveObserverCachedMsg>();
    const seenEnvelopes = new Map<string, string>();
    const toolPart = {
      type: 'tool-call',
      toolCallId: 'tc-1',
      toolName: 'classify_item',
      result: {
        envelope: {
          assistantMessage: 'Motor eléctrico clasificado',
          classificationStatus: 'classified',
          inlineComponents: [],
          canvasComponents: [],
        },
      },
    };

    const first = collectEveObserverSyncBatch({
      messages: [
        {
          id: 'msg-1',
          role: 'assistant',
          content: [toolPart, { type: 'text', text: 'Clasificando' }],
        },
      ],
      isRunning: true,
      jurisdictionId: 've-seniat',
      approvalWorkflowMode: 'direct_seal',
      msgCache,
      seenEnvelopes,
    });
    expect(first.newEnvelopes).toHaveLength(1);

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    try {
      const second = collectEveObserverSyncBatch({
        messages: [
          {
            id: 'msg-1',
            role: 'assistant',
            content: [toolPart, { type: 'text', text: 'Clasificando motor trifásico 5HP...' }],
          },
        ],
        isRunning: true,
        jurisdictionId: 've-seniat',
        approvalWorkflowMode: 'direct_seal',
        msgCache,
        seenEnvelopes,
      });

      expect(second.newEnvelopes).toHaveLength(0);
      expect(second.mappedAll[0]?.envelope).toBe(first.mappedAll[0]?.envelope);
      expect(second.mappedAll[0]?.text).toBe('Clasificando motor trifásico 5HP...');
      expect(stringifySpy).not.toHaveBeenCalled();
    } finally {
      stringifySpy.mockRestore();
    }

    const settled = collectEveObserverSyncBatch({
      messages: [
        {
          id: 'msg-1',
          role: 'assistant',
          content: [toolPart, { type: 'text', text: 'Clasificando motor trifásico 5HP completo.' }],
        },
      ],
      isRunning: false,
      jurisdictionId: 've-seniat',
      approvalWorkflowMode: 'direct_seal',
      msgCache,
      seenEnvelopes,
    });

    expect(settled.mappedAll[0]?.text).toContain('completo.');
  });

  it('preserves needs_input assistantMessage fallback across streaming ticks without text parts', () => {
    const msgCache = new Map<string, EveObserverCachedMsg>();
    const seenEnvelopes = new Map<string, string>();
    const hitlToolPart = {
      type: 'tool-call',
      toolCallId: 'tc-hitl',
      toolName: 'classify_item',
      result: {
        envelope: {
          classificationStatus: 'needs_details',
          workflowState: 'needs_input',
          assistantMessage: 'Necesito confirmar potencia y voltaje del motor.',
          inlineComponents: [],
          canvasComponents: [],
        },
      },
    };

    const first = collectEveObserverSyncBatch({
      messages: [{ id: 'msg-hitl', role: 'assistant', content: [hitlToolPart] }],
      isRunning: true,
      jurisdictionId: 've-seniat',
      approvalWorkflowMode: 'direct_seal',
      msgCache,
      seenEnvelopes,
    });
    expect(first.mappedAll[0]?.text).toBe('Necesito confirmar potencia y voltaje del motor.');

    const second = collectEveObserverSyncBatch({
      messages: [{ id: 'msg-hitl', role: 'assistant', content: [hitlToolPart, { type: 'text', text: '' }] }],
      isRunning: true,
      jurisdictionId: 've-seniat',
      approvalWorkflowMode: 'direct_seal',
      msgCache,
      seenEnvelopes,
    });
    expect(second.mappedAll[0]?.text).toBe('Necesito confirmar potencia y voltaje del motor.');
  });
});
