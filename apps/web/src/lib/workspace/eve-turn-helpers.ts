import type { ToolActivityItem } from '@/components/workspace/molecules/ToolActivityList';
import { getEveToolActivity } from './eve-tool-labels';

const INTERNAL_SKILL_TOOLS = new Set([
  'eve__skill',
  've-rgi-classification',
  'cif-duty-liquidation',
  'chat-manifest-analysis',
  'oga-compliance-review',
]);

function readPreliminaryPhase(result: unknown): string | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const phase = (result as { phase?: unknown }).phase;
  return typeof phase === 'string' && phase.trim() ? phase.trim() : undefined;
}

/** Extracts ordered tool call activity items from an assistant-ui/Eve message content array. */
export function extractToolActivityItems(content: readonly unknown[]): ToolActivityItem[] {
  const items: ToolActivityItem[] = [];
  for (let idx = 0; idx < content.length; idx += 1) {
    const raw = content[idx];
    if (!raw || typeof raw !== 'object') continue;
    const part = raw as {
      type?: unknown;
      toolCallId?: string;
      toolName?: string;
      args?: unknown;
      result?: unknown;
      isError?: boolean;
      isPreliminary?: boolean;
    };
    if (part.type !== 'tool-call' || typeof part.toolName !== 'string') continue;
    const isPreliminary = Boolean(part.isPreliminary);
    const hasResult = part.result !== undefined;
    items.push({
      toolCallId: part.toolCallId ?? `tc-${idx}`,
      toolName: part.toolName,
      args: part.args,
      completed: hasResult && !isPreliminary,
      isError: Boolean(part.isError),
      preliminaryPhase: isPreliminary ? readPreliminaryPhase(part.result) : undefined,
    });
  }
  return items;
}

/** Extracts and joins non-empty `reasoning` parts from an assistant-ui/Eve message content array. */
export function extractReasoningText(content: readonly unknown[]): string {
  const chunks: string[] = [];
  for (const raw of content) {
    if (!raw || typeof raw !== 'object') continue;
    const part = raw as { type?: unknown; text?: unknown };
    if (part.type !== 'reasoning' || typeof part.text !== 'string') continue;
    const trimmed = part.text.trim();
    if (trimmed) chunks.push(trimmed);
  }
  return chunks.join('\n\n');
}

/** Maps runtime/provider turn errors to a localized Spanish operator explanation. */
export function formatTurnError(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : '';
  if (/insufficient credits/i.test(raw)) {
    return 'Créditos insuficientes en el proveedor LLM configurado. Cambia el proveedor o recarga créditos.';
  }
  return raw.trim() || 'El agente no pudo completar la respuesta.';
}

export interface AgentThinkingSummary {
  stepItems: ToolActivityItem[];
  errorItems: ToolActivityItem[];
  hasReasoning: boolean;
  canExpand: boolean;
  statusLabel: string;
  singleCompletedDetail?: string;
}

/** Summarizes live thinking status, visible agent steps, and unrecovered tool errors for the chat indicator. */
export function buildAgentThinkingSummary(params: {
  isRunning: boolean;
  reasoningText: string;
  toolItems: readonly ToolActivityItem[];
  hasVisibleText: boolean;
}): AgentThinkingSummary {
  const { isRunning, reasoningText, toolItems, hasVisibleText } = params;
  const hasDomainTools = toolItems.some((item) => !INTERNAL_SKILL_TOOLS.has(item.toolName));
  const visible = toolItems.filter((item) => {
    if (item.isError) return true;
    if (!INTERNAL_SKILL_TOOLS.has(item.toolName)) return true;
    return !item.completed && !hasDomainTools;
  });

  const runningItems = visible.filter((item) => !item.completed && !item.isError);
  const completedItems = visible.filter((item) => item.completed && !item.isError);
  const seenErr = new Set<string>();
  const errorItems =
    completedItems.length > 0
      ? []
      : visible
          .filter((item) => item.isError)
          .filter((item) => {
            const { label, detail } = getEveToolActivity(item.toolName, true, item.args, item.preliminaryPhase, true);
            const key = `${label}::${detail ?? ''}`;
            if (seenErr.has(key)) return false;
            seenErr.add(key);
            return true;
          });

  const activeItem = runningItems[runningItems.length - 1];
  const stepItems = [...completedItems, ...runningItems];
  const hasReasoning = reasoningText.trim().length > 0;
  const canExpand = hasReasoning || stepItems.length > 1 || (isRunning && stepItems.length > 0);

  let statusLabel = 'Cadena de pensamiento';
  if (isRunning) {
    if (activeItem) {
      statusLabel = getEveToolActivity(activeItem.toolName, false, activeItem.args, activeItem.preliminaryPhase).label;
    } else if (hasReasoning) {
      statusLabel = 'Razonando…';
    } else if (hasVisibleText) {
      statusLabel = 'Redactando respuesta…';
    } else {
      statusLabel = 'Analizando consulta…';
    }
  } else if (completedItems.length > 1) {
    statusLabel = `Completado · ${completedItems.length} pasos`;
  } else if (completedItems.length === 1 && !hasReasoning) {
    const single = completedItems[0]!;
    statusLabel = getEveToolActivity(single.toolName, true, single.args, single.preliminaryPhase).label;
  } else if (completedItems.length === 1 && hasReasoning) {
    statusLabel = 'Cadena de pensamiento · 1 paso';
  }

  const singleCompletedDetail =
    !isRunning && !hasReasoning && completedItems.length === 1
      ? getEveToolActivity(
          completedItems[0]!.toolName,
          true,
          completedItems[0]!.args,
          completedItems[0]!.preliminaryPhase,
        ).detail
      : undefined;

  return { stepItems, errorItems, hasReasoning, canExpand, statusLabel, singleCompletedDetail };
}
