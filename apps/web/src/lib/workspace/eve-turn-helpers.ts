import type { ToolActivityItem } from '@/components/workspace/molecules/ToolActivityList';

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
