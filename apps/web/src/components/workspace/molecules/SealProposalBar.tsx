'use client';

import { useEffect, useRef, useState } from 'react';
import { Calculator, FileDown, FileText, MoreHorizontal, Send, ShieldCheck } from 'lucide-react';
import type { DossierSealState } from '@/lib/workspace/seal-state';
import { SealStamp } from '../atoms/SealStamp';
import { StatusPill } from '../atoms/StatusPill';
import { ClientRefInlineChip } from './ClientRefInlineChip';

export interface SealProposalBarProps {
  hsCode: string;
  sealState?: DossierSealState;
  canSeal: boolean;
  canvasOpen?: boolean;
  clientRef?: string | null;
  onChangeClientRef?: (nextValue: string | null) => void;
  onSealAndExport?: () => void;
  onRequestReview?: () => void;
  onOpenCalculator?: () => void;
  onOpenDossier?: () => void;
  onSaveSku?: () => void;
  onOpenRgi?: () => void;
  onExportPdf?: () => void;
}

const FOCUS = 'focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none';
const PRIMARY = `inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-brand-hover active:translate-y-px tos-btn-glow ${FOCUS}`;
const SECONDARY = `inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-hover ${FOCUS}`;
const QUIET = `inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS}`;

export function SealProposalBar({
  hsCode, sealState, canSeal, canvasOpen = false, clientRef, onChangeClientRef, onSealAndExport, onRequestReview,
  onOpenCalculator, onOpenDossier, onSaveSku, onOpenRgi, onExportPdf,
}: SealProposalBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const status = sealState?.status ?? 'draft_ai';
  const prevStatus = useRef(status);
  const justSealed = prevStatus.current !== 'approved' && status === 'approved';

  useEffect(() => {
    prevStatus.current = status;
  }, [status]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const pick = (fn?: () => void) => () => {
    setMenuOpen(false);
    fn?.();
  };

  const overflow = (
    <div ref={menuRef} className="relative">
      <button type="button" aria-label="Más acciones" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((p) => !p)} className={`${QUIET} px-2.5`}>
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {menuOpen ? (
        <div role="menu" className="absolute bottom-full right-0 z-20 mb-1.5 min-w-44 rounded-card border border-border-subtle bg-surface-panel p-1 shadow-elev-2">
          {[
            { label: 'Guardar SKU', fn: onSaveSku },
            { label: 'Camino RGI', fn: onOpenRgi },
          ].map((item) => (
            <button key={item.label} type="button" role="menuitem" onClick={pick(item.fn)} className={`flex w-full cursor-pointer items-center rounded-field px-3 py-2 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS}`}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  if (status === 'approved') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SealStamp hsCode={hsCode} approvedAt={sealState?.approvedAt} approvedBy={sealState?.approvedBy} brokerLicense={sealState?.brokerLicense} animate={justSealed} />
        <div className="flex flex-wrap items-center gap-1.5">
          {!canvasOpen && onChangeClientRef ? (
            <ClientRefInlineChip value={clientRef} onSave={onChangeClientRef} alwaysVisible emptyLabel="¿Para qué cliente?" ariaLabel="Cliente o referencia en la propuesta" />
          ) : null}
          {onOpenDossier ? (
            <button type="button" onClick={onOpenDossier} className={QUIET}>
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Ver Dictamen
            </button>
          ) : null}
          {onExportPdf ? (
            <button type="button" onClick={onExportPdf} className={QUIET}>
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              Descargar PDF
            </button>
          ) : null}
          {overflow}
        </div>
      </div>
    );
  }

  const showPromptRow = !canvasOpen || status === 'in_review' || !canSeal;

  return (
    <div className="space-y-2.5">
      {showPromptRow ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center gap-2">
            {status === 'in_review' ? <StatusPill variant="in_review" /> : null}
            {!canvasOpen || !canSeal ? (
              <span>{canSeal ? '¿Sello este dictamen?' : 'Este dictamen requiere el sello de un Capacitado Aduanero habilitado.'}</span>
            ) : null}
          </div>
          {!canvasOpen && onChangeClientRef ? (
            <ClientRefInlineChip value={clientRef} onSave={onChangeClientRef} alwaysVisible emptyLabel="¿Para qué cliente?" ariaLabel="Cliente o referencia en la propuesta" />
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {canSeal ? (
          <button type="button" onClick={onSealAndExport} className={PRIMARY}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Sellar y exportar
          </button>
        ) : (
          <button type="button" onClick={onRequestReview} className={PRIMARY}>
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Enviar a revisión
          </button>
        )}
        {onOpenDossier ? (
          <button type="button" onClick={onOpenDossier} className={SECONDARY}>
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Ver Dictamen
          </button>
        ) : null}
        <button type="button" onClick={onOpenCalculator} className={SECONDARY}>
          <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          Calcular CIF
        </button>
        {onExportPdf ? (
          <button type="button" onClick={onExportPdf} className={QUIET}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar PDF
          </button>
        ) : null}
        {overflow}
      </div>
    </div>
  );
}
