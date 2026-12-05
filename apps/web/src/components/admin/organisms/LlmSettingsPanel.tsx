'use client';

import { LlmProviderFields } from '@/components/admin/molecules/LlmProviderFields';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';
import { useLlmSettings, type LlmProbeState } from '@/lib/admin/use-llm-settings';

function LlmSettingsActions({
  reason,
  model,
  busy,
  canSave,
  canReset,
  onReasonChange,
  onTest,
  onSave,
  onReset,
}: {
  reason: string;
  model: string;
  busy: 'test' | 'save' | 'reset' | null;
  canSave: boolean;
  canReset: boolean;
  onReasonChange: (value: string) => void;
  onTest: () => void;
  onSave: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input
        aria-label="Motivo del cambio"
        value={reason}
        onChange={(e) => onReasonChange(e.target.value)}
        placeholder="Motivo auditable (opcional)"
        className="flex-1 min-w-[200px] rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary"
      />
      <button
        type="button"
        onClick={onTest}
        disabled={busy !== null || !model.trim()}
        className="px-3 py-2 rounded-lg border border-border-strong bg-surface-subtle hover:bg-surface-hover font-semibold text-ink-primary disabled:opacity-50"
      >
        {busy === 'test' ? 'Probando...' : 'Probar modelo'}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={busy !== null || !model.trim() || !canSave}
        className="px-3.5 py-2 rounded-lg bg-accent-solid text-white font-semibold disabled:opacity-50"
      >
        {busy === 'save' ? 'Guardando...' : 'Guardar cambios'}
      </button>
      {canReset ? (
        <button
          type="button"
          onClick={onReset}
          disabled={busy !== null}
          className="px-3 py-2 rounded-lg border border-border-subtle text-ink-muted hover:text-ink-primary disabled:opacity-50"
        >
          Restablecer a env
        </button>
      ) : null}
    </div>
  );
}

function LlmSettingsBanners({
  probe,
  feedback,
}: {
  probe: LlmProbeState | null;
  feedback: { tone: 'ok' | 'error'; text: string } | null;
}) {
  return (
    <>
      {probe ? (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            probe.ok
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
          }`}
        >
          {probe.message}
        </div>
      ) : null}
      {feedback ? (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            feedback.tone === 'ok' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}
    </>
  );
}

export function LlmSettingsPanel() {
  const s = useLlmSettings();

  if (s.loading) {
    return (
      <FunnelCard padding="p-5">
        <p className="text-xs text-ink-muted">Cargando configuración de modelos...</p>
      </FunnelCard>
    );
  }
  if (!s.data) {
    return (
      <FunnelCard padding="p-5">
        <p className="text-xs text-rose-500">{s.feedback?.text ?? 'No disponible.'}</p>
      </FunnelCard>
    );
  }

  const selectedProviderMeta = s.data.providers.find((p) => p.provider === s.provider);

  return (
    <FunnelCard padding="p-5" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink-primary">Modelo de Trabajo (Razonamiento RGI)</h2>
          <p className="text-xs text-ink-muted">
            Origen:{' '}
            <strong className="text-ink-primary">
              {s.data.source === 'database' ? 'Override Admin (DB)' : 'Variables de entorno'}
            </strong>
            {' · '}Embeddings bloqueados en{' '}
            <code className="font-mono">{s.data.embeddingLock.model}</code> ({s.data.embeddingLock.dims}d).
            {s.data.decisionProvider ? (
              <>
                {' · '}Decision Model (System One):{' '}
                <code className="font-mono">
                  {s.data.decisionProvider.activeName ?? 'no configurado'}
                </code>{' '}
                ({s.data.decisionProvider.mode})
              </>
            ) : null}
          </p>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
            s.data.active.canRunLive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          {s.data.active.canRunLive ? 'Live listo' : 'Sin credencial activa'}
        </span>
      </div>

      <LlmProviderFields
        provider={s.provider}
        providers={s.data.providers}
        presets={s.data.presets[s.provider] ?? []}
        model={s.model}
        deepModel={s.deepModel}
        baseUrl={s.baseUrl}
        maxRpm={s.maxRpm}
        onProviderChange={s.handleProviderChange}
        onModelChange={s.setModel}
        onDeepModelChange={s.setDeepModel}
        onBaseUrlChange={s.setBaseUrl}
        onMaxRpmChange={s.setMaxRpm}
      />

      <LlmSettingsActions
        reason={s.reason}
        model={s.model}
        busy={s.busy}
        canSave={Boolean(selectedProviderMeta?.configured)}
        canReset={s.data.source === 'database'}
        onReasonChange={s.setReason}
        onTest={() => void s.handleTest()}
        onSave={() => void s.handleSave()}
        onReset={() => void s.handleReset()}
      />

      <LlmSettingsBanners probe={s.probe} feedback={s.feedback} />
    </FunnelCard>
  );
}
