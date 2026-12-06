'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ComposerPrimitive, useAui, useAuiState } from '@assistant-ui/react';
import { X } from 'lucide-react';
import type { SkuPrecedent, UserProfileSettings } from '@tariffos/shared-types';
import type { WorkspaceAttachment } from '@/lib/workspace/types';
import { useComposerDictation } from '@/lib/workspace/use-composer-dictation';
import { ComposerAttachmentStrip } from '../molecules/ComposerAttachmentStrip';
import { ComposerControlsBar } from '../molecules/ComposerControlsBar';
import { ComposerDictationBar } from '../molecules/ComposerDictationBar';
import { ComposerMenus, type ComposerMenuKind } from '../molecules/ComposerMenus';
import { PredictiveSkuList } from '../molecules/PredictiveSkuList';
import { CameraScannerModal } from './CameraScannerModal';

const ATTACHMENT_DEFAULT_PROMPT = 'Analiza el documento adjunto y resume sus características clave.';
const BATCH_ATTACHMENT_DEFAULT_PROMPT = 'Clasifica el documento adjunto.';
const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export interface WorkspaceComposerProps {
  skuPrecedents: readonly SkuPrecedent[];
  pendingAttachments: readonly WorkspaceAttachment[];
  profile: UserProfileSettings;
  onAddFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onUpdateProfile: (patch: Partial<UserProfileSettings>) => void;
  onTriggerUpload: () => void;
  onNotifyWarning?: (message: string) => void;
}

function resolveAttachmentOnlyPrompt(attachments: readonly WorkspaceAttachment[]): string {
  const firstName = attachments[0]?.name?.trim();
  const shouldClassifyBatch = attachments.some(
    (a) => Boolean(a.storageKey || a.scannedPdf || (a.estimatedRows ?? 0) > 25),
  );
  if (shouldClassifyBatch) {
    return firstName ? `Clasifica ${firstName}` : BATCH_ATTACHMENT_DEFAULT_PROMPT;
  }
  return firstName
    ? `Analiza ${firstName} y resume sus características clave.`
    : ATTACHMENT_DEFAULT_PROMPT;
}

export function WorkspaceComposer({
  skuPrecedents, pendingAttachments, profile, onAddFiles, onRemoveAttachment,
  onUpdateProfile, onTriggerUpload, onNotifyWarning,
}: WorkspaceComposerProps) {
  const aui = useAui();
  const skuListboxId = useId();
  const text = useAuiState((s) => s.composer.text);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [composerMenu, setComposerMenu] = useState<ComposerMenuKind>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dismissedForText, setDismissedForText] = useState<string | null>(null);
  const [activeSelection, setActiveSelection] = useState({ query: '', index: -1 });

  const { dictating, speechLang, setSpeechLang, toggleDictation, fallbackWarning, clearFallbackWarning } =
    useComposerDictation({ text, onSetText: (nextText) => aui.composer.setText(nextText), onUnsupportedBrowser: onNotifyWarning });

  const isExtracting = pendingAttachments.some((a) => a.status === 'extracting');
  const sendWithAttachmentsOnly = !text.trim() && pendingAttachments.some((a) => a.status !== 'extracting') && !isExtracting;

  useEffect(() => {
    if (!composerMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setComposerMenu(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setComposerMenu(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.removeEventListener('mousedown', onPointerDown); };
  }, [composerMenu]);

  const suggestions = useMemo(() => {
    if (profile.predictiveSearchEnabled === false || dismissedForText === text) return [];
    const q = text.trim().toLowerCase();
    if (q.length < 2) return [];
    return skuPrecedents
      .filter((item) => item.sku.toLowerCase().includes(q) || item.title.toLowerCase().includes(q) || item.hsCode.includes(q))
      .slice(0, 4);
  }, [dismissedForText, profile.predictiveSearchEnabled, skuPrecedents, text]);

  const activeIndex = activeSelection.query === text && suggestions.length > 0
    ? Math.min(activeSelection.index, suggestions.length - 1) : -1;

  const selectSuggestion = (item: SkuPrecedent) => {
    const formatted = `${item.sku}: ${item.title} (${item.hsCode})`;
    aui.composer.setText(formatted);
    setDismissedForText(formatted);
    setActiveSelection({ query: formatted, index: -1 });
    containerRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  };

  const handleAttachmentOnlySend = () => {
    if (!sendWithAttachmentsOnly) return;
    aui.thread.append({ role: 'user', content: [{ type: 'text', text: resolveAttachmentOnlyPrompt(pendingAttachments) }] });
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const next = activeIndex < 0 ? (delta > 0 ? 0 : suggestions.length - 1) : (activeIndex + delta + suggestions.length) % suggestions.length;
        setActiveSelection({ query: text, index: next });
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setDismissedForText(text);
        setActiveSelection({ query: text, index: -1 });
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        selectSuggestion(suggestions[activeIndex]);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && sendWithAttachmentsOnly) {
      e.preventDefault();
      handleAttachmentOnlySend();
    }
  };

  return (
    <div ref={containerRef} className="@container relative mx-auto w-full max-w-2xl space-y-2">
      <ComposerMenus
        menu={composerMenu} profile={profile} onClose={() => setComposerMenu(null)}
        onTriggerUpload={onTriggerUpload} onUpdateProfile={onUpdateProfile} onOpenCamera={() => setCameraOpen(true)}
      />
      <CameraScannerModal
        open={cameraOpen} onClose={() => setCameraOpen(false)}
        onCaptureFile={(file) => { const dt = new DataTransfer(); dt.items.add(file); onAddFiles(dt.files); }}
      />
      <PredictiveSkuList
        query={text} suggestions={suggestions} activeIndex={activeIndex} listboxId={skuListboxId}
        onSelect={selectSuggestion}
        onDismiss={() => { setDismissedForText(text); setActiveSelection({ query: text, index: -1 }); }}
      />
      {!onNotifyWarning && fallbackWarning ? (
        <div role="status" aria-live="polite" className="flex items-center justify-between gap-2 rounded-field border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <span>{fallbackWarning}</span>
          <button type="button" onClick={clearFallbackWarning} aria-label="Cerrar aviso de dictado" className={`cursor-pointer rounded p-0.5 transition-colors hover:bg-amber-500/15 ${FOCUS_RING}`}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <ComposerPrimitive.Root
        className={`overflow-hidden rounded-[24px] border bg-surface-panel shadow-[var(--shadow-surface-lit)] transition-colors ${
          dictating ? 'border-[var(--color-error)] ring-1 ring-[var(--color-error-border)]' : 'border-border-subtle focus-within:border-accent-brand focus-within:ring-2 focus-within:ring-accent-brand/25'
        }`}
      >
        <ComposerAttachmentStrip attachments={pendingAttachments} onRemove={onRemoveAttachment} />
        <ComposerPrimitive.Input
          rows={2}
          name="workspacePrompt"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-label="Consulta arancelaria o descripción de mercancía"
          aria-controls={suggestions.length > 0 ? skuListboxId : undefined}
          aria-activedescendant={activeIndex >= 0 ? `${skuListboxId}-option-${activeIndex}` : undefined}
          onKeyDown={handleInputKeyDown}
          onPaste={(e) => { if (e.clipboardData?.files?.length) { e.preventDefault(); onAddFiles(e.clipboardData.files); } }}
          placeholder={dictating ? 'Escuchando… dicta la descripción de la mercancía (material, uso, capacidad, marca)…' : 'Pregunta sobre una mercancía, dicta por voz o arrastra Facturas, B/L y Fichas aquí…'}
          className="max-h-40 w-full resize-none bg-transparent px-4 pt-3 pb-1.5 text-sm text-ink-primary placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-brand/30 focus-visible:outline-none"
        />
        {dictating ? <ComposerDictationBar speechLang={speechLang} onChangeSpeechLang={setSpeechLang} /> : null}
        <ComposerControlsBar
          composerMenu={composerMenu}
          profile={profile}
          dictating={dictating}
          isExtracting={isExtracting}
          sendWithAttachmentsOnly={sendWithAttachmentsOnly}
          onToggleMenu={(kind) => setComposerMenu((p) => (p === kind ? null : kind))}
          onToggleDictation={toggleDictation}
          onAttachmentOnlySend={handleAttachmentOnlySend}
        />
      </ComposerPrimitive.Root>
    </div>
  );
}
