import { describe, expect, it, vi } from 'vitest';
import * as sharedTypes from '@tariffos/shared-types';
import { extractLiveRuntimeReportFromEve } from '../active-task-pool';
import {
  observeEveThreadTick,
  type EveObserverCachedMsg,
} from '../eve-observer-sync';
import { projectEveAssistantTurn } from '../eve-message-mapper';

describe('eve-turn-projection single-pass cache', () => {
  it('parses each Eve tool result at most once across observer, live report, and UI projection', () => {
    const parseSpy = vi.spyOn(sharedTypes, 'parseEveToolResult');
    try {
      const content = [
        { type: 'reasoning', text: 'Evaluando partida RGI 1...' },
        {
          type: 'tool-call',
          toolCallId: 'tc-1',
          toolName: 'classify_item',
          args: { description: 'Router WiFi 6' },
          result: {
            envelope: {
              assistantMessage: 'Clasificado en 8517.62.49.00',
              classificationStatus: 'classified',
              inlineComponents: [],
              canvasComponents: [
                {
                  type: 'dossier',
                  id: 'dossier-1',
                  title: 'Dictamen',
                  hsCode: '8517.62.49.00',
                  officialDescription: 'Aparatos de telecomunicación',
                  jurisdictionName: 'Venezuela (SENIAT)',
                  rgiSteps: [],
                  legalNotes: [],
                  technicalSpecs: [],
                  permits: [],
                  reviewStatus: 'draft_ai',
                },
              ],
            },
          },
        },
        { type: 'text', text: 'Partida recomendada 8517.62.49.00.' },
      ] as const;

      const msgCache = new Map<string, EveObserverCachedMsg>();
      const seenEnvelopes = new Map<string, string>();

      const tick = observeEveThreadTick({
        messages: [{ id: 'msg-1', role: 'assistant', content: [...content] }],
        isRunning: false,
        jurisdictionId: 've-seniat',
        approvalWorkflowMode: 'direct_seal',
        msgCache,
        seenEnvelopes,
      });

      const sharedMessages = [{ id: 'msg-1', role: 'assistant', content }];
      const tickShared = observeEveThreadTick({
        messages: sharedMessages,
        isRunning: false,
        jurisdictionId: 've-seniat',
        approvalWorkflowMode: 'direct_seal',
        msgCache: new Map(),
        seenEnvelopes: new Map(),
      });
      const countAfterObserver = parseSpy.mock.calls.length;

      const standaloneReport = extractLiveRuntimeReportFromEve(sharedMessages, false);
      const uiProjection = projectEveAssistantTurn({
        id: 'msg-1',
        createdAt: new Date('2026-12-03T12:00:00.000Z'),
        content,
        jurisdictionId: 've-seniat',
        approvalWorkflowMode: 'direct_seal',
      });

      expect(parseSpy.mock.calls.length).toBe(countAfterObserver);
      expect(tick.report.hasFinishedCanvas).toBe(true);
      expect(tick.report.latestHsCode).toBe('8517.62.49.00');
      expect(tickShared.batch.latestCanvasMsgId).toBe('msg-1');
      expect(standaloneReport.latestHsCode).toBe('8517.62.49.00');
      expect(uiProjection.mappedMessage.envelope).toBe(tickShared.batch.mappedAll[0]?.envelope);
      expect(uiProjection.reasoningText).toBe('Evaluando partida RGI 1...');
      expect(uiProjection.toolItems).toHaveLength(1);
    } finally {
      parseSpy.mockRestore();
    }
  });
});
