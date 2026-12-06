'use client';

import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { BrandWordmark } from '../atoms/BrandWordmark';

export interface SettingsHeaderBarProps {
  isDark: boolean;
  isDirty: boolean;
  saving?: boolean;
  showSaveButton?: boolean;
  returnHref?: string;
  confirmDiscard: boolean;
  onBack: () => void;
  onQuickToggleTheme: () => void;
  onDiscard: () => void;
  onCancelDiscard: () => void;
  onConfirmDiscardAndLeave: () => void;
}

export function SettingsHeaderBar({
  isDark,
  isDirty,
  saving = false,
  showSaveButton = true,
  returnHref = '/app',
  confirmDiscard,
  onBack,
  onQuickToggleTheme,
  onDiscard,
  onCancelDiscard,
  onConfirmDiscardAndLeave,
}: SettingsHeaderBarProps) {
  return (
    <>
      <header className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface-panel px-4">
        <div className="flex min-w-0 items-center gap-3">
          <BrandWordmark href={returnHref} size="sm" />
          <span className="hidden h-4 w-px bg-border-subtle sm:block" aria-hidden="true" />
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Volver al workspace</span>
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-ink-primary">Configuración</h1>
            {isDirty ? (
              <span className="hidden rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 sm:inline-block dark:text-amber-300">
                Sin guardar
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onQuickToggleTheme}
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          {isDirty ? (
            <button
              type="button"
              onClick={onDiscard}
              className="inline-flex h-8 cursor-pointer items-center rounded-full border border-border-subtle bg-surface-panel px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover"
            >
              Descartar
            </button>
          ) : null}
          {showSaveButton ? (
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex h-8 cursor-pointer items-center rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                isDirty
                  ? 'bg-accent-brand text-white hover:bg-accent-brand-hover'
                  : 'bg-surface-inverted text-ink-on-inverted hover:bg-surface-inverted-hover'
              }`}
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          ) : null}
        </div>
      </header>

      {confirmDiscard ? (
        <div role="alert" className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-amber-900 dark:text-amber-200">Hay cambios sin guardar.</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onCancelDiscard} className="cursor-pointer rounded-full border border-border-subtle bg-surface-panel px-3 py-1 text-xs font-medium text-ink-secondary">
                Seguir editando
              </button>
              <button type="button" onClick={onConfirmDiscardAndLeave} className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700">
                Descartar y volver
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
