import type { A2UIEnvelope } from '@tariffos/shared-types';
import type { ToolActivityItem } from '@/components/workspace/molecules/ToolActivityList';

export type ContextSourceKind =
  | 'tariff'
  | 'legal'
  | 'permit'
  | 'bcv'
  | 'web'
  | 'calculator'
  | 'attachment'
  | 'rgi';

export interface ContextSourcePill {
  id: string;
  kind: ContextSourceKind;
  label: string;
}

const MAX_CONTEXT_PILLS = 5;

function pushUnique(list: ContextSourcePill[], pill: ContextSourcePill): void {
  if (list.length >= MAX_CONTEXT_PILLS) return;
  if (!list.some((item) => item.id === pill.id)) list.push(pill);
}

/** Extracts compact, human-readable context sources actually used in an assistant turn. */
export function extractContextSources(params: {
  toolItems?: readonly ToolActivityItem[];
  envelope?: A2UIEnvelope | null;
  attachmentNames?: readonly string[];
  jurisdictionId?: string;
}): ContextSourcePill[] {
  const { toolItems = [], envelope = null, attachmentNames = [], jurisdictionId = 've-seniat' } = params;
  const out: ContextSourcePill[] = [];
  const tariffLabel = jurisdictionId.startsWith('ve') ? 'Arancel VE 2026' : 'Arancel oficial';

  for (const item of toolItems) {
    if (!item.completed || item.isError) continue;
    if (item.toolName === 'classify_item' || item.toolName === 'search_tariff' || item.toolName === 'verify_hs_code') {
      pushUnique(out, { id: 'tariff', kind: 'tariff', label: tariffLabel });
    } else if (item.toolName === 'web_search') {
      pushUnique(out, { id: 'web', kind: 'web', label: 'Ficha web' });
    } else if (item.toolName === 'get_bcv_rate') {
      pushUnique(out, { id: 'bcv', kind: 'bcv', label: 'Tasa BCV' });
    } else if (item.toolName === 'calculate_duties') {
      pushUnique(out, { id: 'calculator', kind: 'calculator', label: 'Motor CIF' });
    } else if (item.toolName === 'analyze_invoice_manifest') {
      pushUnique(out, { id: 'manifest', kind: 'attachment', label: 'Manifiesto' });
    }
  }

  if (envelope) {
    const dossier = envelope.canvasComponents.find((c) => c.type === 'dossier');
    const calculator = envelope.canvasComponents.find((c) => c.type === 'calculator');
    const verdict = envelope.inlineComponents.find((c) => c.type === 'verdict');

    if (dossier) {
      pushUnique(out, { id: 'tariff', kind: 'tariff', label: tariffLabel });
      if (dossier.legalNotes.length > 0) {
        pushUnique(out, { id: 'legal', kind: 'legal', label: `Notas legales (${dossier.legalNotes.length})` });
      }
      if (dossier.permits.length > 0) {
        pushUnique(out, { id: 'permit', kind: 'permit', label: `Permisos OGA (${dossier.permits.length})` });
      }
    }
    if (calculator?.suggestedExchangeRate) {
      pushUnique(out, { id: 'bcv', kind: 'bcv', label: 'Tasa BCV' });
    }
    if (!out.some((p) => p.id === 'legal') && verdict && verdict.rgiApplied.length > 0) {
      pushUnique(out, { id: 'rgi', kind: 'rgi', label: verdict.rgiApplied.slice(0, 2).join(' · ') });
    }
  }

  const cleanAttachments = attachmentNames.map((n) => n.trim()).filter(Boolean);
  if (cleanAttachments.length > 0) {
    pushUnique(out, {
      id: 'attachment',
      kind: 'attachment',
      label: cleanAttachments.length === 1 ? cleanAttachments[0]! : `${cleanAttachments.length} adjuntos`,
    });
  }

  return out;
}
