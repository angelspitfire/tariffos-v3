'use client';

import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import { ChatFilesPanel } from './ChatFilesPanel';
import { SignatureQuickModal } from './SignatureQuickModal';
import { SkuCatalogModal } from './SkuCatalogModal';
import { WorkspaceSettingsModal } from './WorkspaceSettingsModal';

/** Groups workspace modal overlays backed directly by WorkspaceSessionContext. */
export function WorkspaceModalsHost() {
  const s = useWorkspaceSession();

  return (
    <>
      <SkuCatalogModal
        open={s.skuModalOpen}
        precedents={s.skuPrecedents}
        jurisdictionId={s.jurisdiction.id}
        onClose={() => s.setSkuModalOpen(false)}
        onSave={s.onSaveSku}
        onDelete={s.onDeleteSku}
        onApplyToChat={(item) => s.onClassifyPrompt(`Clasificar precedente SKU ${item.sku}: ${item.title}`)}
      />

      <ChatFilesPanel
        open={s.filesPanelOpen}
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

      <WorkspaceSettingsModal
        key={s.settingsModalOpen ? 'settings-open' : 'settings-closed'}
        open={s.settingsModalOpen}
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

      <SignatureQuickModal
        key={s.signaturePendingHsCode ? `signature-${s.signaturePendingHsCode}` : 'signature-closed'}
        open={Boolean(s.signaturePendingHsCode)}
        defaultName={s.profile.fullName}
        defaultLicense={s.profile.brokerLicense}
        onClose={s.onCancelSignature}
        onSaveAndExport={s.onSaveSignatureAndSeal}
      />
    </>
  );
}
