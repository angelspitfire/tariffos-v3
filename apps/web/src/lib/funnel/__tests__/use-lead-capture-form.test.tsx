// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SELECT_LEAD_INTENT_EVENT,
  useLeadCaptureForm,
} from '../use-lead-capture-form';

describe('useLeadCaptureForm demo notes preservation', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('preserves prefilled demo prompt notes when intent is demo and submits them to /api/leads', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useLeadCaptureForm('VE', '/ve'));

    act(() => {
      window.dispatchEvent(
        new CustomEvent(SELECT_LEAD_INTENT_EVENT, {
          detail: {
            intent: 'demo',
            notes: 'Mercancía de prueba: Bomba centrífuga acero 10 HP',
          },
        }),
      );
      result.current.updateField('name', 'Carlos');
      result.current.updateField('company', 'Aduanas VE');
      result.current.updateField('email', 'carlos@aduanas.ve');
      result.current.updateField('phone', '+58 412 5550101');
    });

    await act(async () => {
      await result.current.handleSubmit({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as { body: string }).body) as { notes?: string };
    expect(body.notes).toContain('Mercancía de prueba: Bomba centrífuga acero 10 HP');
  });

  it('merges prefilled demo notes without overwriting existing notes in the form', () => {
    const { result } = renderHook(() => useLeadCaptureForm('VE', '/ve'));

    act(() => {
      result.current.updateField('notes', 'Tenemos 400 líneas semanales en La Guaira');
    });

    act(() => {
      window.dispatchEvent(
        new CustomEvent(SELECT_LEAD_INTENT_EVENT, {
          detail: {
            intent: 'demo',
            notes: 'Mercancía de prueba: Laptop Dell',
          },
        }),
      );
    });

    expect(result.current.values.notes).toContain('Tenemos 400 líneas semanales en La Guaira');
    expect(result.current.values.notes).toContain('Mercancía de prueba: Laptop Dell');
  });

  it('pre-selects enterprise intent when ?intent=enterprise is present in the URL', () => {
    window.history.replaceState({}, '', '/?intent=enterprise#contacto');
    const { result } = renderHook(() => useLeadCaptureForm('VE', '/ve'));

    expect(result.current.values.intents).toEqual(['enterprise']);
    expect(result.current.showEnterpriseFields).toBe(true);
  });
});
