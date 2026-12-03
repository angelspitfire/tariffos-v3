'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createExtractingPlaceholders,
  extractWorkspaceAttachments,
  mergeExtractedAttachmentPlaceholders,
} from './attachment-upload';
import type { WorkspaceAttachment } from './types';

/** Manages pending chat file/camera attachments before sending to Eve. */
export function useWorkspaceAttachments() {
  const [pendingAttachments, setPendingAttachments] = useState<WorkspaceAttachment[]>([]);
  const pendingRef = useRef<WorkspaceAttachment[]>([]);
  useEffect(() => {
    pendingRef.current = pendingAttachments;
  }, [pendingAttachments]);

  const addFiles = useCallback(async (files: FileList | readonly File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    const placeholders = createExtractingPlaceholders(fileList);
    setPendingAttachments((prev) => [...prev, ...placeholders]);

    let extracted: WorkspaceAttachment[] = [];
    try {
      extracted = await extractWorkspaceAttachments(fileList);
    } finally {
      setPendingAttachments((prev) =>
        mergeExtractedAttachmentPlaceholders(prev, placeholders, extracted),
      );
    }
  }, []);

  const consumePendingAttachments = useCallback(() => {
    const current = pendingRef.current;
    if (current.length > 0) setPendingAttachments([]);
    return current;
  }, []);

  const removeAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  return {
    pendingAttachments,
    addFiles,
    consumePendingAttachments,
    removeAttachment,
  };
}
