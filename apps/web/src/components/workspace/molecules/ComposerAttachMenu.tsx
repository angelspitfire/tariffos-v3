'use client';

import { m } from 'framer-motion';
import { Camera, FilePlus2 } from 'lucide-react';

const FOCUS_RING =
  'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';

export interface ComposerAttachMenuProps {
  pasteShortcut: string;
  motionProps: {
    initial: boolean | { opacity: number; y: number; scale: number };
    animate: { opacity: number; y: number; scale: number };
    exit: undefined | { opacity: number; y: number; scale: number };
    transition: { duration: number; ease: readonly [number, number, number, number] };
  };
  onClose: () => void;
  onTriggerUpload: () => void;
  onOpenCamera: () => void;
}

export function ComposerAttachMenu({
  pasteShortcut,
  motionProps,
  onClose,
  onTriggerUpload,
  onOpenCamera,
}: ComposerAttachMenuProps) {
  return (
    <m.div
      key="composer-menu-attach"
      role="menu"
      aria-label="Adjuntar o capturar"
      {...motionProps}
      className="origin-bottom-left absolute bottom-full left-0 z-30 mb-2 w-[min(18rem,calc(100%-0.5rem))] rounded-xl border border-border-subtle bg-surface-panel p-1.5 shadow-xl"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onTriggerUpload();
        }}
        className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg p-2.5 text-left transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
      >
        <FilePlus2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink-primary">Subir factura, Excel, PDF o foto</div>
          <div className="text-[11px] text-ink-muted">Fichas, manifiestos y escaneos directo en el hilo</div>
        </div>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenCamera();
        }}
        className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg p-2.5 text-left transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
      >
        <Camera className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink-primary">Cámara integrada</div>
          <div className="text-[11px] text-ink-muted">Capturar etiqueta o factura física</div>
        </div>
      </button>

      <div className="mt-1 border-t border-border-hairline px-2.5 pt-1.5 pb-1 text-[10px] text-ink-subtle">
        También puedes arrastrar archivos o pegar (<span className="font-mono">{pasteShortcut}</span>) directo en la tarea.
      </div>
    </m.div>
  );
}
