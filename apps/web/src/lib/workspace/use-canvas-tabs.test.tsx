// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasArtifactItem } from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';
import { useCanvasTabs } from './use-canvas-tabs';

function art(messageId: string, kind: CanvasArtifactItem['kind'], versionNumber: number, emittedDirectly = true): CanvasArtifactItem {
  const labels: Record<CanvasArtifactItem['kind'], string> = {
    dossier: 'Dictamen', calculator: 'Tributos CIF', rgi_comparator: 'RGI y Comparador',
    batch_manifest: 'Lote', hierarchy: 'Árbol SA', regulatory_diff: 'Normativa',
  };
  return {
    key: `${messageId}:${kind}`, messageId, kind, kindLabel: labels[kind],
    code: '8504.40.90.00', title: `Item ${messageId}`, createdAt: '2026-11-28T10:00:00Z',
    versionNumber, isPrimary: kind === 'dossier', emittedDirectly,
  };
}

function pendingArt(key = 'pending:call-1', phaseLabel = 'Clasificando…'): PendingCanvasArtifact {
  return { key, kind: 'dossier', kindLabel: 'Dictamen', phaseLabel, subject: 'Inversor solar' };
}

describe('useCanvasTabs', () => {
  it('hydrates default open tabs without ready alert, supports close & neighbor fallback, and calls onAllTabsClosed', () => {
    const onOpenCanvas = vi.fn();
    const onAllTabsClosed = vi.fn();
    const onAlert = vi.fn();
    const artifacts = [art('m1', 'dossier', 1), art('m1', 'calculator', 1), art('m1', 'rgi_comparator', 1, false)];

    const { result } = renderHook(() =>
      useCanvasTabs({ threadId: 't1', artifacts, canvasVisible: true, autoOpenCanvas: true, onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert: onAlert }),
    );

    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m1:dossier', 'm1:calculator']);
    expect(result.current.activeArtifact?.key).toBe('m1:dossier');
    expect(onAlert).not.toHaveBeenCalled();

    act(() => result.current.openArtifact('m1', 'rgi_comparator'));
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m1:dossier', 'm1:calculator', 'm1:rgi_comparator']);
    expect(result.current.activeArtifact?.key).toBe('m1:rgi_comparator');

    act(() => result.current.closeTab('m1:rgi_comparator'));
    expect(result.current.activeArtifact?.key).toBe('m1:calculator');

    act(() => result.current.closeTab('m1:calculator'));
    act(() => result.current.closeTab('m1:dossier'));
    expect(onAllTabsClosed).toHaveBeenCalledTimes(1);
    expect(result.current.openTabs).toHaveLength(0);

    act(() => result.current.reopenFromHeader());
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m1:dossier', 'm1:calculator']);
    expect(onOpenCanvas).toHaveBeenCalled();
  });

  it('alerts when a new artifact arrives while autoOpenCanvas is disabled and opens automatically when enabled', () => {
    const onOpenCanvas = vi.fn();
    const onAlert = vi.fn();
    const initial = [art('m1', 'dossier', 1)];
    const { result, rerender } = renderHook(
      ({ artifacts, autoOpenCanvas, canvasVisible }) =>
        useCanvasTabs({ threadId: 't1', artifacts, canvasVisible, autoOpenCanvas, onOpenCanvas, onAllTabsClosed: vi.fn(), onArtifactReadyAlert: onAlert }),
      { initialProps: { artifacts: initial, autoOpenCanvas: false, canvasVisible: false } },
    );

    const next = [...initial, art('m2', 'dossier', 2), art('m2', 'calculator', 2)];
    rerender({ artifacts: next, autoOpenCanvas: false, canvasVisible: false });
    expect(onOpenCanvas).not.toHaveBeenCalled();
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ key: 'm2:dossier' }));
    expect(result.current.readyAlertCount).toBe(1);

    rerender({ artifacts: [...next, art('m3', 'dossier', 3)], autoOpenCanvas: true, canvasVisible: true });
    expect(onOpenCanvas).toHaveBeenCalledTimes(1);
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ key: 'm3:dossier' }));
  });

  it('opens a live pending tab when streaming begins (autoOpenCanvas=true), updates phase without re-opening, and replaces cleanly on finish', () => {
    const onOpenCanvas = vi.fn();
    const onAlert = vi.fn();
    const onAllTabsClosed = vi.fn();

    const { result, rerender } = renderHook(
      ({ artifacts, pendingArtifacts }) =>
        useCanvasTabs({
          threadId: 't1', artifacts, pendingArtifacts,
          canvasVisible: false, autoOpenCanvas: true,
          onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert: onAlert,
        }),
      { initialProps: { artifacts: [] as CanvasArtifactItem[], pendingArtifacts: [] as PendingCanvasArtifact[] } },
    );

    rerender({ artifacts: [], pendingArtifacts: [pendingArt('pending:c1', 'Consultando Arancel…')] });
    expect(onOpenCanvas).toHaveBeenCalledTimes(1);
    expect(result.current.activeArtifact).toMatchObject({ key: 'pending:c1', pending: true, phaseLabel: 'Consultando Arancel…' });

    rerender({ artifacts: [], pendingArtifacts: [pendingArt('pending:c1', 'Aplicando RGI 1→6…')] });
    expect(onOpenCanvas).toHaveBeenCalledTimes(1);
    expect(result.current.activeArtifact?.phaseLabel).toBe('Aplicando RGI 1→6…');

    rerender({ artifacts: [art('m1', 'dossier', 1), art('m1', 'calculator', 1)], pendingArtifacts: [] });
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m1:dossier', 'm1:calculator']);
    expect(result.current.activeArtifact?.key).toBe('m1:dossier');
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ key: 'm1:dossier' }));
  });

  it('keeps Canvas closed for pending artifacts when autoOpenCanvas=false, alerts on finish, and collapses cleanly if cancelled without artifact', () => {
    const onOpenCanvas = vi.fn();
    const onAlert = vi.fn();
    const onAllTabsClosed = vi.fn();

    const { result, rerender } = renderHook(
      ({ artifacts, pendingArtifacts, autoOpenCanvas }) =>
        useCanvasTabs({
          threadId: 't1', artifacts, pendingArtifacts,
          canvasVisible: false, autoOpenCanvas,
          onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert: onAlert,
        }),
      {
        initialProps: {
          artifacts: [] as CanvasArtifactItem[],
          pendingArtifacts: [] as PendingCanvasArtifact[],
          autoOpenCanvas: false,
        },
      },
    );

    rerender({ artifacts: [], pendingArtifacts: [pendingArt('pending:c1')], autoOpenCanvas: false });
    expect(onOpenCanvas).not.toHaveBeenCalled();
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['pending:c1']);

    // Cancelled / ended without producing a real artifact -> collapses cleanly
    rerender({ artifacts: [], pendingArtifacts: [], autoOpenCanvas: false });
    expect(result.current.openTabs).toHaveLength(0);
    expect(onAllTabsClosed).toHaveBeenCalledTimes(1);

    // Next run completes -> alerts user
    rerender({ artifacts: [art('m2', 'dossier', 1)], pendingArtifacts: [], autoOpenCanvas: false });
    expect(onOpenCanvas).not.toHaveBeenCalled();
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ key: 'm2:dossier' }));
  });

  it('preserves pending streaming Canvas tab when switching away to another thread and returning while still streaming', () => {
    const onOpenCanvas = vi.fn();
    const onAllTabsClosed = vi.fn();
    const onAlert = vi.fn();

    const { result, rerender } = renderHook(
      ({ threadId, artifacts, pendingArtifacts }) =>
        useCanvasTabs({
          threadId,
          artifacts,
          pendingArtifacts,
          canvasVisible: true,
          autoOpenCanvas: true,
          onOpenCanvas,
          onAllTabsClosed,
          onArtifactReadyAlert: onAlert,
        }),
      {
        initialProps: {
          threadId: 't1',
          artifacts: [] as CanvasArtifactItem[],
          pendingArtifacts: [pendingArt('pending:c1', 'Clasificando…')],
        },
      },
    );

    expect(result.current.openTabs.map((t) => t.key)).toEqual(['pending:c1']);
    expect(result.current.activeArtifact).toMatchObject({ key: 'pending:c1', pending: true });

    // Switch to another thread
    rerender({ threadId: 't2', artifacts: [art('m2', 'dossier', 1)], pendingArtifacts: [] });
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m2:dossier']);

    // Switch back to t1 while still streaming
    rerender({
      threadId: 't1',
      artifacts: [],
      pendingArtifacts: [pendingArt('pending:c1', 'Aplicando RGI 1→6…')],
    });
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['pending:c1']);
    expect(result.current.activeArtifact).toMatchObject({
      key: 'pending:c1',
      pending: true,
      phaseLabel: 'Aplicando RGI 1→6…',
    });

    // Also when t1 already had a settled artifact + an active pending stream
    rerender({ threadId: 't2', artifacts: [art('m2', 'dossier', 1)], pendingArtifacts: [] });
    rerender({
      threadId: 't1',
      artifacts: [art('m0', 'dossier', 1)],
      pendingArtifacts: [pendingArt('pending:c2', 'Calculando CIF…')],
    });
    expect(result.current.openTabs.map((t) => t.key)).toEqual(['m0:dossier', 'pending:c2']);
    expect(result.current.activeArtifact).toMatchObject({
      key: 'pending:c2',
      pending: true,
      phaseLabel: 'Calculando CIF…',
    });
  });
});
