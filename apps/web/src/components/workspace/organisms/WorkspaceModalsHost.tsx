'use client';

import { memo } from 'react';
import dynamic from 'next/dynamic';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { useWorkspaceOverlay } from '../context/WorkspaceOverlayContext';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';

const ChatFilesPanel = dynamic(
  () => import('./ChatFilesPanel').then((m) => m.ChatFilesPanel),
  { ssr: false },
);
const SignatureQuickModal = dynamic(
  () => import('./SignatureQuickModal').then((m) => m.SignatureQuickModal),
  { ssr: false },
);
const SkuCatalogModal = dynamic(
  () => import('./SkuCatalogModal').then((m) => m.SkuCatalogModal),
  { ssr: false },
);
const WorkspaceSettingsModal = dynamic(
  () => import('./WorkspaceSettingsModal').then((m) => m.WorkspaceSettingsModal),
  { ssr: false },
);

/** Groups workspace modal overlays backed by WorkspaceOverlayContext + WorkspaceSessionContext. */
export const WorkspaceModalsHost = memo(function WorkspaceModalsHost() {
  const s = useWorkspaceSession();
  const overlay = useWorkspaceOverlay();

  return (
    <>
      {overlay.skuModalOpen ? (
        <SkuCatalogModal
          open={overlay.skuModalOpen}
          precedents={s.skuPrecedents}
          jurisdictionId={s.jurisdiction.id}
          onClose={() => s.setSkuModalOpen(false)}
          onSave={s.onSaveSku}
          onDelete={s.onDeleteSku}
          onApplyToChat={(item) => s.onClassifyPrompt(`Clasificar precedente SKU ${item.sku}: ${item.title}`)}
        />
      ) : null}

      {overlay.filesPanelOpen ? (
        <ChatFilesPanel
          open={overlay.filesPanelOpen}
          messages={s.visibleActiveThread?.messages ?? []}
          pendingAttachments={s.pendingAttachments}
          onClose={() => s.setFilesPanelOpen(false)}
          onReclassifyFile={(att) =>
            s.onClassifyPrompt(
              att.extractedText
                ? `Clasificar documento adjunto (${att.name}):\n${att.extractedText}`
                : `Clasificar archivo ${att.name}`,
            )
          }
        />
      ) : null}

      {overlay.settingsModalOpen ? (
        <WorkspaceSettingsModal
          key="settings-open"
          open={overlay.settingsModalOpen}
          profile={s.profile}
          jurisdictions={JURISDICTIONS}
          plan={s.plan}
          threadsCount={s.threads.length}
          skuCount={s.skuPrecedents.length}
          agencyRole={s.agencyRole}
          team={s.team}
          onClose={() => s.setSettingsModalOpen(false)}
          onSave={(patch) => {
            s.onUpdateProfile(patch);
            s.onToast('Configuración guardada.', 'success');
          }}
          onApplyNotice={(summary) =>
            s.onClassifyPrompt(`Evaluar impacto normativo en la clasificación actual: ${summary}`)
          }
          onExportBackup={() => {
            const payload = JSON.stringify({ profile: s.profile, threads: s.threads, skuPrecedents: s.skuPrecedents }, null, 2);
            const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `tariffos-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            s.onToast('Respaldo JSON descargado.', 'success');
          }}
          onClearLocalData={s.onClearLocalData}
        />
      ) : null}

      {overlay.signaturePendingHsCode ? (
        <SignatureQuickModal
          key={`signature-${overlay.signaturePendingHsCode}`}
          open
          defaultName={s.profile.fullName}
          defaultLicense={s.profile.brokerLicense}
          onClose={s.onCancelSignature}
          onSaveAndExport={s.onSaveSignatureAndSeal}
        />
      ) : null}
    </>
  );
});
