// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { FollowUpChips } from './FollowUpChips';

describe('FollowUpChips deduplication', () => {
  it('omits Unidad Funcional and Clasificar equipo principal chips when the assistant already answered them with an HS code', () => {
    const message: WorkspaceMessage = {
      id: 'm-fu-1',
      role: 'assistant',
      text: 'Su transformador no aplica como Unidad Funcional bajo la Nota 4 de la Sección XVI, y no requiere despacho fraccionado. Es una sola máquina completa que clasifica bajo 8504.22.00.00.',
      createdAt: '2026-12-03T18:31:00.000Z',
      jurisdictionId: 've-seniat',
    };

    render(<FollowUpChips message={message} onSendPrompt={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /Unidad Funcional/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Clasificar equipo principal/i })).toBeNull();
  });
});
