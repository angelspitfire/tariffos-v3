'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { AdminAiQualityArtifactDetail } from '@tariffos/shared-types';
import { X } from 'lucide-react';
import { withStableKeys } from '@/lib/react-keys';
import { useFetchResource } from '@/lib/use-fetch-resource';

interface RgiStepLike {
  rule?: string;
  note?: string;
  conclusion?: string;
  items?: string[];
}

interface FlagLike {
  type?: string;
  title?: string;
  text?: string;
}

async function parseArtifactDetail(res: Response): Promise<AdminAiQualityArtifactDetail | null> {
  const json = (await res.json()) as { artifact?: AdminAiQualityArtifactDetail } | null;
  return json?.artifact ?? null;
}

function ArtifactDetailBody({
  detail,
  showRaw,
  onToggleRaw,
}: {
  detail: AdminAiQualityArtifactDetail;
  showRaw: boolean;
  onToggleRaw: () => void;
}) {
  const rgiSteps = Array.isArray(detail.sustento?.rgiSteps) ? (detail.sustento.rgiSteps as RgiStepLike[]) : [];
  const flags = Array.isArray(detail.sustento?.flags) ? (detail.sustento.flags as FlagLike[]) : [];

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-lg border border-border-hairline bg-surface-subtle p-3 space-y-1">
        <div className="font-semibold text-ink-primary">{detail.query}</div>
        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-ink-muted">
          <span>HS: <strong className="text-accent-ink">{detail.hsCode}</strong></span>
          <span>Confianza: <strong>{detail.confidencePct}% ({detail.confidenceLevel})</strong></span>
          <span>Modelo: <strong>{detail.provider}/{detail.modelUsed}</strong></span>
          <span>Tokens: <strong>{(detail.inputTokens ?? 0).toLocaleString('en-US')} in / {(detail.outputTokens ?? 0).toLocaleString('en-US')} out</strong></span>
          <span>Costo IA: <strong className="text-accent-ink">${(detail.estimatedCostUsd ?? 0).toFixed(5)}</strong></span>
          {detail.decisionProvider && (
            <span>
              Jev: <strong>{detail.decisionProvider}</strong> ({detail.rgiComplexityRoute ?? 'n/a'} · {detail.decisionLatencyMs ?? 0}ms · {detail.groundingDecision ?? 'n/a'})
            </span>
          )}
          <span>Tenant: <strong>{detail.tenantName}</strong></span>
        </div>
        {detail.officialDescription && (
          <p className="text-[11px] text-ink-secondary pt-1">{detail.officialDescription}</p>
        )}
      </div>

      {flags.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-semibold text-ink-secondary">Alertas y Flags ({flags.length})</div>
          {withStableKeys(flags, (flag) => `${flag.type ?? ''}:${flag.title ?? ''}:${flag.text ?? ''}`).map(({ item: flag, key }) => (
            <div key={key} className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]">
              <div className="font-semibold text-amber-300">{flag.title ?? flag.type ?? 'Aviso'}</div>
              {flag.text && <div className="text-ink-secondary">{flag.text}</div>}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        <div className="font-semibold text-ink-secondary">Recorrido RGI ({rgiSteps.length})</div>
        {rgiSteps.length === 0 ? (
          <p className="text-[11px] text-ink-muted">Sin pasos RGI registrados en sustento.</p>
        ) : (
          withStableKeys(rgiSteps, (step) => `${step.rule ?? 'paso'}:${step.note ?? ''}`).map(({ item: step, key }, stepIdx) => (
            <div key={key} className="rounded-lg border border-border-hairline p-2.5 space-y-1">
              <div className="font-mono font-bold text-accent-ink">
                {step.rule ?? `Paso ${stepIdx + 1}`} {step.note ? `· ${step.note}` : ''}
              </div>
              {step.conclusion && <div className="text-ink-primary">{step.conclusion}</div>}
            </div>
          ))
        )}
      </div>

      <div className="pt-2 border-t border-border-hairline space-y-2">
        <button type="button" onClick={onToggleRaw} className="text-[11px] font-semibold text-accent-ink hover:underline">
          {showRaw ? 'Ocultar JSON técnico' : 'Ver JSON técnico completo'}
        </button>
        {showRaw && (
          <pre className="rounded-lg bg-surface-subtle p-3 text-[10px] font-mono overflow-x-auto text-ink-secondary">
            {JSON.stringify(
              {
                modelMetadata: detail.modelMetadata,
                retrievalTrace: detail.retrievalTrace,
                rerankingScores: detail.rerankingScores,
                finalDecision: detail.finalDecision,
              },
              null,
              2,
            )}
          </pre>
        )}
      </div>
    </div>
  );
}

export function DecisionArtifactDrawer({
  artifactId,
  onClose,
}: {
  artifactId: string | null;
  onClose: () => void;
}) {
  const [rawArtifactId, setRawArtifactId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const handleClose = useEffectEvent(onClose);
  const { data: detail, loading } = useFetchResource(
    artifactId ? `/api/admin/ai-quality/${artifactId}` : null,
    parseArtifactDetail,
  );

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (artifactId && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!artifactId && el.open && typeof el.close === 'function') {
      el.close();
    }
    const handleBackdropClick = (e: MouseEvent) => {
      if (e.target === el) handleClose();
    };
    el.addEventListener('click', handleBackdropClick);
    return () => {
      el.removeEventListener('click', handleBackdropClick);
      if (el.open && typeof el.close === 'function') el.close();
    };
  }, [artifactId]);

  if (!artifactId) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Detalle de DecisionArtifact"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl bg-surface-card border-l border-border-strong p-0 text-inherit backdrop:bg-black/50"
    >
      <div className="h-full overflow-y-auto p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-border-hairline pb-3">
          <div>
            <h2 className="text-sm font-bold text-ink-primary">Inspector de DecisionArtifact</h2>
            <p className="text-[11px] font-mono text-ink-muted">{artifactId}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar inspector"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-ink-muted">Cargando detalle del artefacto...</p>
        ) : !detail ? (
          <p className="text-xs text-rose-400">No se encontró el artefacto solicitado.</p>
        ) : (
          <ArtifactDetailBody
            detail={detail}
            showRaw={rawArtifactId === artifactId}
            onToggleRaw={() => setRawArtifactId((prev) => (prev === artifactId ? null : artifactId))}
          />
        )}
      </div>
    </dialog>
  );
}
