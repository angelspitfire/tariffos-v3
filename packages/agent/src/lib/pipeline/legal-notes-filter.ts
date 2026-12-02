import { digits } from '../util/code.js';
import type { LegalNoteRecord } from './types.js';

function extractNoteChapter(note: LegalNoteRecord): string | null {
  if (note.chapter) {
    const cleaned = digits(note.chapter).slice(0, 2);
    return cleaned.length === 2 ? cleaned : null;
  }
  const chapterMatch = note.ref.match(/(?:cap(?:[ií]tulo|\.)?|ch(?:apter|\.)?)\s*0?(\d{1,2})\b/i);
  if (chapterMatch?.[1]) {
    return chapterMatch[1].padStart(2, '0');
  }
  const hsMatch = note.ref.match(/\b(\d{2})\d{2}\.\d{2}\b/);
  if (hsMatch?.[1]) {
    return hsMatch[1];
  }
  return null;
}

/**
 * Hard chapter filter on 2-digit HS chapter prefix.
 * Preserves section/general notes (no explicit chapter) and notes matching any
 * candidate's 2-digit chapter, excluding notes bound to unrelated chapters.
 */
export function filterLegalNotesByChapter(
  notes: LegalNoteRecord[],
  hsCodes: string[],
): LegalNoteRecord[] {
  const allowedChapters = new Set(
    hsCodes
      .map((code) => digits(code).slice(0, 2))
      .filter((ch) => ch.length === 2),
  );
  if (allowedChapters.size === 0) return notes;

  return notes.filter((note) => {
    const noteChapter = extractNoteChapter(note);
    if (!noteChapter) return true;
    return allowedChapters.has(noteChapter);
  });
}
