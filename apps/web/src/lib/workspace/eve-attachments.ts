import type { EveMessageContent } from '@assistant-ui/eve';
import type { WorkspaceAttachment } from './types';

const DATA_URL_RE = /^data:([^;]+);base64,(.+)$/;
const ATTACHMENT_MARKER_RE = /(?:^|\n\n)\[Adjunto:\s*([^\]]+)\](?:\n[\s\S]*?)?(?=\n\n\[Adjunto:|$)/g;

export interface ParsedEveUserDisplay {
  displayText: string;
  attachmentNames: string[];
}

/**
 * Separates user-authored prompt text from appended `[Adjunto: <name>]` payloads
 * so user chat bubbles show compact filename chips instead of raw extracted text.
 */
export function parseEveUserDisplay(rawText: string): ParsedEveUserDisplay {
  const attachmentNames: string[] = [];
  const cleaned = rawText.replace(ATTACHMENT_MARKER_RE, (_match, rawHeader: string) => {
    const cleanName = rawHeader.split('|')[0]?.trim() ?? '';
    if (cleanName) attachmentNames.push(cleanName);
    return '';
  });
  return {
    displayText: cleaned.trim(),
    attachmentNames,
  };
}

function sanitizeDisplayFilename(name: string): string {
  return name.replaceAll('[', '(').replaceAll(']', ')').replaceAll('|', '-').trim();
}

function formatAttachmentHeader(att: WorkspaceAttachment): string {
  const parts = [sanitizeDisplayFilename(att.name)];
  if (att.storageKey) {
    parts.push(`storageKey=${att.storageKey}`);
    if (att.mimeType) parts.push(`mimeType=${att.mimeType}`);
  }
  if (typeof att.estimatedRows === 'number' && att.estimatedRows > 0) {
    parts.push(`estimatedRows=${att.estimatedRows}`);
  }
  if (att.scannedPdf) {
    parts.push('scannedPdf=true');
  }
  return `[Adjunto: ${parts.join(' | ')}]`;
}

/**
 * Builds an Eve outbound message payload merging pending extracted document text,
 * signed Storage metadata (`storageKey`), and base64 image attachments as `file` content parts.
 */
export function buildEvePayloadWithAttachments(
  text: string,
  attachments: readonly WorkspaceAttachment[],
): EveMessageContent {
  const cleanText = text.trim();
  if (attachments.length === 0) return cleanText;

  const textBlocks: string[] = cleanText ? [cleanText] : [];
  const fileParts: Extract<EveMessageContent[number], { type: 'file' }>[] = [];

  for (const att of attachments) {
    const extracted = att.extractedText?.trim();
    const header = formatAttachmentHeader(att);
    const match = att.imageDataUrl ? DATA_URL_RE.exec(att.imageDataUrl) : null;
    if (match?.[1] && match[2]) {
      fileParts.push({
        type: 'file',
        data: match[2],
        mediaType: match[1],
        filename: att.name,
      });
    }
    if (extracted) {
      textBlocks.push(`${header}\n${extracted}`);
    } else if (att.storageKey || !(match?.[1] && match[2])) {
      textBlocks.push(header);
    }
  }

  const combinedText =
    textBlocks.join('\n\n') || `Clasificar documentos adjuntos (${attachments.length})`;

  return [{ type: 'text', text: combinedText }, ...fileParts];
}
