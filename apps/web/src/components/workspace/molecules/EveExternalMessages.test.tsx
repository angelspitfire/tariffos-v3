// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { EveExternalMessages } from './EveExternalMessages';

vi.mock('@assistant-ui/react', () => ({
  useAuiState: (selector: (s: { thread: { messages: unknown[]; isLoading: boolean } }) => unknown) =>
    selector({
      thread: {
        messages: [{ id: 'live-1' }],
        isLoading: false,
      },
    }),
}));

const noopActions = {
  onOpenCanvasTab: vi.fn(),
  onExportPdf: vi.fn(),
  onSaveSku: vi.fn(),
  onSubmitSheet: vi.fn(),
  onAcceptTentative: vi.fn(),
  onSubmitQuestionnaire: vi.fn(),
  onSelectDisambiguation: vi.fn(),
};

const MESSAGES: WorkspaceMessage[] = [
  {
    id: 'legacy-1',
    role: 'user',
    text: 'Mensaje previo',
    createdAt: '2026-12-01T10:00:00Z',
    jurisdictionId: 've-seniat',
  },
  {
    id: 'msg-batch-fil-1',
    role: 'assistant',
    text: 'Clasificación completada para factura.xlsx',
    createdAt: '2026-12-01T10:05:00Z',
    jurisdictionId: 've-seniat',
  },
];

describe('EveExternalMessages placement modes', () => {
  it('separates pre_session messages from post_batch messages so batch completion renders below live turns', () => {
    const { rerender } = render(
      <EveExternalMessages
        messages={MESSAGES}
        hasEveSession={true}
        mode="pre_session"
        inlineActions={noopActions}
      />,
    );
    expect(screen.queryByText(/Clasificación completada/i)).not.toBeInTheDocument();

    rerender(
      <EveExternalMessages
        messages={MESSAGES}
        hasEveSession={true}
        mode="post_batch"
        inlineActions={noopActions}
      />,
    );
    expect(screen.getByText(/Clasificación completada para factura\.xlsx/i)).toBeInTheDocument();
  });
});
