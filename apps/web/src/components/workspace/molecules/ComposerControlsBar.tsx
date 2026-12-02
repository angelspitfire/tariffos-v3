'use client';

import { ChevronDown, Plus, SlidersHorizontal } from 'lucide-react';
import type { UserProfileSettings } from '@tariffos/shared-types';
import type { ComposerMenuKind } from './ComposerMenus';
import { ComposerSendActions } from './ComposerSendActions';

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export function ComposerControlsBar({
  composerMenu,
  profile,
  dictating,
  isExtracting,
  sendWithAttachmentsOnly,
  onToggleMenu,
  onToggleDictation,
  onAttachmentOnlySend,
}: {
  composerMenu: ComposerMenuKind;
  profile: UserProfileSettings;
  dictating: boolean;
  isExtracting: boolean;
  sendWithAttachmentsOnly: boolean;
  onToggleMenu: (kind: Exclude<ComposerMenuKind, null>) => void;
  onToggleDictation: () => void;
  onAttachmentOnlySend: () => void;
}) {
  const showCustomDefaults = profile.defaultIncoterm !== 'CIF' || profile.detailLevel !== 'standard';
  return (
    <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onToggleMenu('attach')}
          aria-expanded={composerMenu === 'attach'}
          aria-label="Adjuntar archivo o abrir cámara"
          title="Adjuntar archivo o cámara"
          className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${FOCUS_RING} ${
            composerMenu === 'attach' ? 'bg-accent-soft text-accent-ink' : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
          }`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onToggleMenu('tools')}
          aria-expanded={composerMenu === 'tools'}
          aria-label="Herramientas"
          title="Herramientas del chat"
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${FOCUS_RING} ${
            composerMenu === 'tools' ? 'bg-accent-soft text-accent-ink' : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden @[440px]:inline">Herramientas</span>
          {showCustomDefaults ? (
            <span className="hidden rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-accent-ink @[440px]:inline">
              {profile.defaultIncoterm}
            </span>
          ) : null}
          <ChevronDown className="h-3 w-3 opacity-60" aria-hidden="true" />
        </button>
      </div>
      <ComposerSendActions
        dictating={dictating}
        isExtracting={isExtracting}
        sendWithAttachmentsOnly={sendWithAttachmentsOnly}
        onToggleDictation={onToggleDictation}
        onAttachmentOnlySend={onAttachmentOnlySend}
      />
    </div>
  );
}
