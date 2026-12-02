'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminLlmProvider, AdminLlmSettingsPayload } from '@tariffos/shared-types';
import { adminFetchJson } from '@/lib/admin/admin-fetch';

export interface LlmProbeState {
  ok: boolean;
  latencyMs: number;
  message: string;
}

/** Manages loading, probing, saving, and resetting platform LLM settings. */
export function useLlmSettings() {
  const [data, setData] = useState<AdminLlmSettingsPayload | null>(null);
  const [provider, setProvider] = useState<AdminLlmProvider>('nvidia');
  const [model, setModel] = useState('');
  const [deepModel, setDeepModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [maxRpm, setMaxRpm] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'test' | 'save' | 'reset' | null>(null);
  const [probe, setProbe] = useState<LlmProbeState | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const hydrate = (payload: AdminLlmSettingsPayload) => {
    setData(payload);
    setProvider(payload.active.provider);
    setModel(payload.active.model);
    setDeepModel(payload.active.deepModel ?? '');
    setBaseUrl(payload.active.baseUrl ?? '');
    setMaxRpm(payload.active.maxRpm ? String(payload.active.maxRpm) : '');
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      hydrate(await adminFetchJson<AdminLlmSettingsPayload>('/api/admin/settings/llm'));
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Solo super_admin puede gestionar el modelo LLM.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleProviderChange = (next: AdminLlmProvider) => {
    setProvider(next);
    setProbe(null);
    const presets = data?.presets[next] ?? [];
    const std = presets.find((p) => p.tier === 'standard') ?? presets[0];
    const deep = presets.find((p) => p.tier === 'deep');
    if (std) setModel(std.id);
    if (deep) setDeepModel(deep.id);
  };

  const handleTest = async () => {
    setBusy('test');
    setProbe(null);
    try {
      const json = await adminFetchJson<{ ok?: boolean; latencyMs?: number; error?: string }>(
        '/api/admin/settings/llm/test',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider, model: model.trim(), baseUrl: baseUrl.trim() || undefined }),
        },
      );
      setProbe({
        ok: Boolean(json.ok),
        latencyMs: json.latencyMs ?? 0,
        message: json.ok
          ? `Conexión y salida JSON verificadas en ${json.latencyMs ?? 0} ms.`
          : json.error ?? 'El modelo no respondió con JSON válido.',
      });
    } catch (err) {
      setProbe({ ok: false, latencyMs: 0, message: err instanceof Error ? err.message : 'No se pudo probar el modelo.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    setBusy('save');
    setFeedback(null);
    try {
      const parsedRpm = maxRpm.trim() ? Number.parseInt(maxRpm.trim(), 10) : undefined;
      const json = await adminFetchJson<AdminLlmSettingsPayload>('/api/admin/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model: model.trim(),
          deepModel: deepModel.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
          maxRpm: Number.isFinite(parsedRpm) ? parsedRpm : undefined,
          reason: reason.trim() || undefined,
        }),
      });
      hydrate(json);
      setReason('');
      setFeedback({ tone: 'ok', text: `Modelo activo actualizado a ${json.active.provider}/${json.active.model}.` });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Error al guardar configuración.' });
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async () => {
    setBusy('reset');
    setFeedback(null);
    try {
      hydrate(
        await adminFetchJson<AdminLlmSettingsPayload>('/api/admin/settings/llm', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reset: true, reason: reason.trim() || undefined }),
        }),
      );
      setFeedback({ tone: 'ok', text: 'Configuración restablecida a variables de entorno.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'No se pudo restablecer configuración.' });
    } finally {
      setBusy(null);
    }
  };

  return {
    data, provider, model, deepModel, baseUrl, maxRpm, reason, loading, busy, probe, feedback,
    setModel, setDeepModel, setBaseUrl, setMaxRpm, setReason, handleProviderChange,
    handleTest, handleSave, handleReset,
  };
}
