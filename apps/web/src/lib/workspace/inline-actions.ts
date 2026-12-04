import type {
  A2UICanvasComponent,
  A2UIDisambiguationOption,
  A2UIMerceologicalSheet,
  CanvasTabType,
} from '@tariffos/shared-types';
import type { InlineCardActions } from '@/components/workspace/organisms/ThreadInlineCards';
import type { WorkspaceMessage } from './types';

interface BuildInlineActionsParams {
  onSelectCanvasMessage: (
    messageId: string,
    tab: CanvasTabType,
    fallbackComponents?: readonly A2UICanvasComponent[],
  ) => void;
  onExportPdf: (message: WorkspaceMessage) => void;
  onSaveSku: (message: WorkspaceMessage) => void;
  onClassify: (prompt: string) => void;
  resolveSealState?: InlineCardActions['resolveSealState'];
  canSeal?: boolean;
  clientRef?: string | null;
  onChangeClientRef?: (nextValue: string | null) => void;
  onSealAndExport?: InlineCardActions['onSealAndExport'];
  onRequestReview?: InlineCardActions['onRequestReview'];
}

function humanizeFieldKey(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

export function buildWorkspaceInlineActions({
  onSelectCanvasMessage,
  onExportPdf,
  onSaveSku,
  onClassify,
  resolveSealState,
  canSeal,
  clientRef,
  onChangeClientRef,
  onSealAndExport,
  onRequestReview,
}: BuildInlineActionsParams): InlineCardActions {
  return {
    onOpenCanvasTab: (msg, tab) =>
      onSelectCanvasMessage(msg.id, tab, msg.envelope?.canvasComponents),
    onExportPdf: (msg) => onExportPdf(msg),
    onSaveSku,
    resolveSealState,
    canSeal,
    clientRef,
    onChangeClientRef,
    onSealAndExport,
    onRequestReview,
    onSubmitSheet: (sheet: A2UIMerceologicalSheet) => {
      const lines = sheet.attributes
        .filter((a) => a.value.trim())
        .map((a) => `• ${a.label}: ${a.value.trim()}`);
      onClassify(`Ficha confirmada (${sheet.productName}):\n${lines.join('\n')}`);
    },
    onAcceptTentative: (hsCode) =>
      onClassify(`Confirmo adoptar la hipótesis preliminar ${hsCode} y emitir dictamen completo.`),
    onSubmitQuestionnaire: (answers) => {
      const entries = Object.entries(answers)
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v.length > 0);
      if (entries.length === 0) return;
      if (entries.length === 1 && entries[0]) {
        onClassify(entries[0][1]);
        return;
      }
      const text = entries.map(([k, v]) => `${humanizeFieldKey(k)}: ${v}`).join(' · ');
      onClassify(text);
    },
    onSelectDisambiguation: (opt: A2UIDisambiguationOption) =>
      onClassify(
        `Opción seleccionada: ${opt.label}${opt.suggestedHsHint ? ` (${opt.suggestedHsHint})` : ''}`
      ),
    onSendFollowUp: (prompt: string) => onClassify(prompt),
  };
}
