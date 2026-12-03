import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  msgFindMany: vi.fn(),
  msgDeleteMany: vi.fn(),
  msgCreateMany: vi.fn(),
  msgUpdate: vi.fn(),
}));

vi.mock('@tariffos/database', () => ({
  db: {
    forTenant: () => ({
      $tenantTransaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          classificationSession: { upsert: mocks.upsert },
          chatMessage: {
            findMany: mocks.msgFindMany,
            deleteMany: mocks.msgDeleteMany,
            createMany: mocks.msgCreateMany,
            update: mocks.msgUpdate,
          },
        }),
    }),
  },
}));

vi.mock('@tariffos/agent', () => ({
  classifyThreadIntent: vi.fn(),
  defaultProvider: vi.fn(),
}));

import { upsertWorkspaceThread } from '../thread-api-upsert';

describe('upsertWorkspaceThread incremental message diff', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('skips deleting/recreating unchanged messages and only inserts new ones', async () => {
    const m1 = { id: 'm1', role: 'user', text: 'Motor eléctrico 5HP' };
    const m2 = { id: 'm2', role: 'assistant', text: 'Partida 8501.52.10.00' };
    mocks.msgFindMany.mockResolvedValue([
      { id: 'thr-1_msg_m1', content: JSON.stringify(m1) },
    ]);

    await upsertWorkspaceThread({
      tenantId: 't-1',
      userId: 'u-1',
      existing: { tenantId: 't-1', processKind: 'single_ruling', clientRef: null, description: null },
      thread: {
        id: 'thr-1',
        title: 'Motor',
        jurisdictionId: 've-seniat',
        status: 'regular',
        processKind: 'single_ruling',
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
        messages: [m1, m2],
      },
    });

    expect(mocks.msgDeleteMany).not.toHaveBeenCalled();
    expect(mocks.msgUpdate).not.toHaveBeenCalled();
    expect(mocks.msgCreateMany).toHaveBeenCalledTimes(1);
    expect(mocks.msgCreateMany).toHaveBeenCalledWith({
      data: [
        {
          id: 'thr-1_msg_m2',
          sessionId: 'thr-1',
          tenantId: 't-1',
          role: 'assistant',
          content: JSON.stringify(m2),
          createdAt: expect.any(Date),
        },
      ],
    });
  });

  it('replaces messages with monotonic createdAt when a new message precedes an existing one', async () => {
    const m0 = { id: 'm0', role: 'user', text: 'Mensaje previo' };
    const m1 = { id: 'm1', role: 'assistant', text: 'Respuesta existente' };
    mocks.msgFindMany.mockResolvedValue([
      { id: 'thr-1_msg_m1', content: JSON.stringify(m1) },
    ]);

    await upsertWorkspaceThread({
      tenantId: 't-1',
      userId: 'u-1',
      existing: { tenantId: 't-1', processKind: 'single_ruling', clientRef: null, description: null },
      thread: {
        id: 'thr-1',
        title: 'Orden',
        jurisdictionId: 've-seniat',
        status: 'regular',
        processKind: 'single_ruling',
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
        messages: [m0, m1],
      },
    });

    expect(mocks.msgDeleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'thr-1', tenantId: 't-1' },
    });
    expect(mocks.msgCreateMany).toHaveBeenCalledTimes(1);
    const created = mocks.msgCreateMany.mock.calls[0]?.[0]?.data as Array<{ id: string; createdAt: Date }>;
    expect(created.map((r) => r.id)).toEqual(['thr-1_msg_m0', 'thr-1_msg_m1']);
    expect(created[0]!.createdAt.getTime()).toBeLessThan(created[1]!.createdAt.getTime());
  });
});
