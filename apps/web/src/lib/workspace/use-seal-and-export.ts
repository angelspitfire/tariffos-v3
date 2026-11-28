'use client';

import { useCallback, useState } from 'react';
import type { A2UICanvasComponent, AgencyRole, UserProfileSettings } from '@tariffos/shared-types';
import { exportWorkspaceDossierPdf } from './dossier-pdf';
import type { WorkspaceToast } from './types';

export interface SignaturePayload {
  fullName: string;
  brokerLicense: string;
  signatureDataUrl: string;
}

interface UseSealAndExportParams {
  profile: UserProfileSettings;
  role: AgencyRole;
  approveDossier: (role?: AgencyRole, target?: { hsCode?: string }) => A2UICanvasComponent[] | null;
  updateProfile: (patch: Partial<UserProfileSettings>) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
  exportPdf?: typeof exportWorkspaceDossierPdf;
}

/**
 * One-step "Sellar y exportar": seals the dossier and downloads the PDF using
 * the saved broker signature. Asks for the signature only the first time.
 */
export function useSealAndExport({
  profile,
  role,
  approveDossier,
  updateProfile,
  pushToast,
  exportPdf = exportWorkspaceDossierPdf,
}: UseSealAndExportParams) {
  const [pendingSignatureHsCode, setPendingSignatureHsCode] = useState<string | null>(null);

  const run = useCallback(
    (hsCode: string, effectiveProfile: UserProfileSettings) => {
      const components = approveDossier(role, { hsCode });
      if (!components) return;
      exportPdf(components, effectiveProfile, pushToast);
    },
    [approveDossier, exportPdf, pushToast, role],
  );

  const sealAndExport = useCallback(
    (hsCode: string) => {
      if (!profile.brokerSignatureDataUrl) {
        setPendingSignatureHsCode(hsCode);
        return;
      }
      run(hsCode, profile);
    },
    [profile, run],
  );

  const saveSignatureAndSeal = useCallback(
    (payload: SignaturePayload) => {
      const patch = {
        fullName: payload.fullName,
        brokerLicense: payload.brokerLicense,
        brokerSignatureDataUrl: payload.signatureDataUrl,
      };
      updateProfile(patch);
      if (pendingSignatureHsCode) run(pendingSignatureHsCode, { ...profile, ...patch });
      setPendingSignatureHsCode(null);
    },
    [pendingSignatureHsCode, profile, run, updateProfile],
  );

  const cancelSignature = useCallback(() => setPendingSignatureHsCode(null), []);

  return { sealAndExport, pendingSignatureHsCode, saveSignatureAndSeal, cancelSignature };
}
