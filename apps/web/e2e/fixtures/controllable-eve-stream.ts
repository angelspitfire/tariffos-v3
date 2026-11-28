import type { Page } from '@playwright/test';

export interface ControlledStreamHandle {
  isOpen: (sessionId: string) => boolean;
  push: (sessionId: string, payload: unknown) => void;
  end: (sessionId: string) => void;
}

declare global {
  interface Window {
    __eveCtrl?: ControlledStreamHandle;
  }
}

export async function installControllableEveStream(page: Page): Promise<void> {
  let sessionSeq = 0;
  await page.addInitScript(() => {
    const encoder = new TextEncoder();
    const originalFetch = window.fetch.bind(window);
    const controllers = new Map<string, Set<ReadableStreamDefaultController<Uint8Array>>>();
    const history = new Map<string, string[]>();
    const ended = new Set<string>();

    const enqueueSafe = (c: ReadableStreamDefaultController<Uint8Array>, line: string) => {
      try { c.enqueue(encoder.encode(line)); } catch { /* stream closed */ }
    };

    window.__eveCtrl = {
      isOpen: (sessionId: string) => (controllers.get(sessionId)?.size ?? 0) > 0 || (history.get(sessionId)?.length ?? 0) > 0,
      push: (sessionId: string, payload: unknown) => {
        const line = `${JSON.stringify(payload)}\n`;
        const list = history.get(sessionId) ?? [];
        list.push(line);
        history.set(sessionId, list);
        for (const c of controllers.get(sessionId) ?? []) enqueueSafe(c, line);
      },
      end: (sessionId: string) => {
        ended.add(sessionId);
        for (const c of controllers.get(sessionId) ?? []) {
          enqueueSafe(c, '{"$eve":"stream.ended"}\n');
          try { c.close(); } catch { /* already closed */ }
        }
        controllers.delete(sessionId);
      },
    };

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const match = /\/eve\/v1\/session\/([^/?]+)\/stream/.exec(url);
      if (match) {
        const sessionId = decodeURIComponent(match[1]!);
        const parsed = new URL(url, window.location.origin);
        const startIndex = Number(parsed.searchParams.get('startIndex') ?? '0');
        const headers = {
          'content-type': 'application/x-ndjson; charset=utf-8',
          'x-eve-stream-version': '27',
          'x-eve-stream-format': 'ndjson',
          'x-eve-stream-tail-index': '0',
        };
        if (startIndex >= 1 || ended.has(sessionId)) {
          return new Response('{"$eve":"stream.ended"}\n', { status: 200, headers });
        }
        let ctrlRef: ReadableStreamDefaultController<Uint8Array> | null = null;
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            ctrlRef = c;
            const set = controllers.get(sessionId) ?? new Set();
            set.add(c);
            controllers.set(sessionId, set);
            for (const line of history.get(sessionId) ?? []) enqueueSafe(c, line);
          },
          cancel() {
            if (ctrlRef) controllers.get(sessionId)?.delete(ctrlRef);
          },
        });
        return new Response(stream, { status: 200, headers });
      }
      return originalFetch(input, init);
    };
  });

  await page.route('**/eve/v1/session', async (route) => {
    sessionSeq += 1;
    const sessionId = `eve-c2-${sessionSeq}`;
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      headers: { 'x-eve-session-id': sessionId },
      body: JSON.stringify({ sessionId, deliveryId: `del-${sessionSeq}` }),
    });
  });
}

export function buildStartCommit(
  prompt: string,
  toolName: string,
  callId: string,
  args: Record<string, unknown>,
  deliveryId = 'del-1',
) {
  return {
    at: '2026-11-28T15:10:00.000Z',
    facts: [
      { type: 'session.started', data: {} },
      { type: 'delivery.admitted', data: { deliveryId } },
      { type: 'turn.started', data: { turnId: 'turn-1', cause: { deliveryId }, follows: null } },
      { type: 'delivery.consumed', scope: { turnId: 'turn-1' }, data: { deliveryId, turnId: 'turn-1', parts: [{ kind: 'text', text: prompt }] } },
      { type: 'model.requested', scope: { turnId: 'turn-1' }, data: { runId: 'run-1', owner: { turnId: 'turn-1' } } },
      { type: 'model.started', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { runId: 'run-1', modelId: 'mock-e2e', attempt: 0 } },
      { type: 'call.requested', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId, owner: { runId: 'run-1' }, capability: { kind: 'tool', name: toolName }, input: args } },
      { type: 'call.started', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId } },
    ],
  };
}

export function buildEndCommit(
  callId: string,
  output: Record<string, unknown>,
  replyText: string,
  deliveryId = 'del-1',
) {
  return {
    at: '2026-11-28T15:10:02.000Z',
    facts: [
      { type: 'call.settled', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { callId, outcome: 'completed', output } },
      { type: 'content.completed', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { partId: 'part-1', runId: 'run-1', kind: 'text', phase: 'reply', value: replyText } },
      { type: 'model.settled', scope: { turnId: 'turn-1', runId: 'run-1' }, data: { runId: 'run-1', outcome: 'completed', finishReason: 'stop' } },
      { type: 'turn.settled', scope: { turnId: 'turn-1' }, data: { turnId: 'turn-1', outcome: 'completed', reply: ['part-1'] } },
      { type: 'delivery.settled', scope: { turnId: 'turn-1' }, data: { deliveryId, outcome: 'handled', turnId: 'turn-1' } },
    ],
  };
}
