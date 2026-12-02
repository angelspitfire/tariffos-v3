import type { A2UIEnvelope } from '@tariffos/shared-types';

const MAX_LISTED_AMBIGUOUS = 3;

/**
 * Formats an actionable, non-redundant closing summary for a completed background batch
 * highlighting only items needing human feedback instead of repeating headers or tables.
 */
export function formatBatchCompletionFeedbackMessage(
  envelope: A2UIEnvelope,
  fileName: string,
): string {
  const manifest = envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
  if (!manifest || manifest.items.length === 0) return envelope.assistantMessage;

  const total = manifest.items.length;
  const reviewItems = manifest.items.filter((i) => i.status === 'needs_review');
  const clearCount = total - reviewItems.length;

  if (reviewItems.length === 0) {
    return `Clasificación completada para ${fileName}: ${total} partidas listas con confianza alta. Puedes revisar el expediente en el panel derecho o indicarme flete y seguro para simular la liquidación CIF.`;
  }

  const examples = reviewItems.slice(0, MAX_LISTED_AMBIGUOUS).map((item) => {
    const prompt = item.clarifyingQuestions?.[0]?.question || item.confidenceReason || 'Confirmar especificación técnica';
    const shortDesc = item.description.length > 42 ? `${item.description.slice(0, 41)}…` : item.description;
    return `- Línea #${item.lineNumber} (${shortDesc}): ${prompt}`;
  });
  const remaining = reviewItems.length - examples.length;
  const tailNote = remaining > 0 ? `\n- y ${remaining} partida(s) más en el panel derecho.` : '';

  return (
    `Clasificación completada para ${fileName}: ${clearCount} de ${total} partidas listas con confianza alta y ` +
    `${reviewItems.length} con dudas puntuales para tu confirmación:\n` +
    `${examples.join('\n')}${tailNote}\n\n` +
    `Abre la pestaña Lote en el panel derecho para confirmar esas partidas o indícame aquí si deseas simular la liquidación CIF.`
  );
}
