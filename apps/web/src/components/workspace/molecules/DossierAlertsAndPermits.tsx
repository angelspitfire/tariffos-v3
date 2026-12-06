'use client';

import type { A2UIDossierComponent } from '@tariffos/shared-types';
import { DossierComplianceSection } from './DossierComplianceSection';
import { DossierPermitsSection } from './DossierPermitsSection';

export function DossierAlertsAndPermits({ dossier }: { dossier: A2UIDossierComponent }) {
  const hasPermits = dossier.permits.length > 0;
  const warnFlags = (dossier.flags ?? []).filter(
    (f) => f.type === 'warn' && (!hasPermits || !/^OGA Permit:/i.test(f.title)),
  );
  if (!hasPermits && warnFlags.length === 0) return null;

  return (
    <>
      <DossierPermitsSection permits={dossier.permits} />
      {warnFlags.length > 0 ? (
        <div className="px-5 py-3.5">
          <DossierComplianceSection
            flags={warnFlags}
            rejectedAlternatives={[]}
            unresolved={[]}
            verifiedAgainstOfficial={dossier.verifiedAgainstOfficial}
            jurisdictionName={dossier.jurisdictionName}
            embedded
          />
        </div>
      ) : null}
    </>
  );
}
