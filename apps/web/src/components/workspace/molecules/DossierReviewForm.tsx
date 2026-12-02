'use client';

import type { AgencyMemberSummary } from '@tariffos/shared-types';

export function DossierReviewForm({
  noteInputId,
  note,
  reviewerId,
  assignedToUserId,
  teamMembers,
  onChangeNote,
  onChangeReviewer,
  onSubmit,
}: {
  noteInputId: string;
  note: string;
  reviewerId: string;
  assignedToUserId: string | null;
  teamMembers: readonly AgencyMemberSummary[];
  onChangeNote: (val: string) => void;
  onChangeReviewer: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border-hairline pt-2.5">
      {teamMembers.length > 0 ? (
        <select
          aria-label="Asignar capacitado aduanero"
          value={reviewerId}
          onChange={(e) => onChangeReviewer(e.target.value)}
          className="rounded-lg border border-border-subtle bg-surface-panel px-2.5 py-1.5 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <option value="">Cola de capacitados aduaneros</option>
          {teamMembers
            .filter((m) => m.role !== 'ANALYST' || m.userId === assignedToUserId)
            .map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
        </select>
      ) : null}
      <label htmlFor={noteInputId} className="sr-only">Nota de cumplimiento</label>
      <input
        id={noteInputId}
        name="complianceNote"
        type="text"
        value={note}
        onChange={(e) => onChangeNote(e.target.value)}
        placeholder="Nota de cumplimiento o requisito faltante…"
        className="min-w-48 flex-1 rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      />
      <button type="submit" className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-700 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
        Confirmar revisión
      </button>
    </form>
  );
}
