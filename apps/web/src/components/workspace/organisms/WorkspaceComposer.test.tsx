import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike,
} from '@assistant-ui/react';
import type { SkuPrecedent, UserProfileSettings } from '@tariffos/shared-types';
import { getJurisdictionById } from '@/lib/workspace/jurisdictions';
import { DEFAULT_USER_PROFILE, type WorkspaceAttachment } from '@/lib/workspace/types';
import { useWorkspaceShortcuts } from '@/lib/workspace/use-workspace-shortcuts';
import { ComposerAttachmentStrip } from '../molecules/ComposerAttachmentStrip';
import { ComposerMenus } from '../molecules/ComposerMenus';
import { SealProposalBar } from '../molecules/SealProposalBar';
import { WorkspaceComposer } from './WorkspaceComposer';
import { WorkspaceHeader48 } from './WorkspaceHeader48';
import { WorkspaceThreadShell } from './WorkspaceThreadShell';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe = vi.fn<() => void>();
      unobserve = vi.fn<() => void>();
      disconnect = vi.fn<() => void>();
    } as unknown as typeof ResizeObserver;
  }
});

interface ThreadSurfaceHarnessProps {
  skuPrecedents?: readonly SkuPrecedent[];
  pendingAttachments?: readonly WorkspaceAttachment[];
  profile?: UserProfileSettings;
  onSendMessage?: (text: string) => Promise<void>;
  onAddFiles?: (files: FileList | readonly File[]) => void;
  onRemoveAttachment?: (id: string) => void;
  onRunSample?: (sample: { description: string }) => void;
  onRunBatchSample?: () => void;
  onUpdateProfile?: (patch: Partial<UserProfileSettings>) => void;
}

function ThreadSurfaceHarness({
  skuPrecedents = [],
  pendingAttachments = [],
  profile = DEFAULT_USER_PROFILE,
  onSendMessage = async () => undefined,
  onAddFiles = vi.fn(),
  onRemoveAttachment = vi.fn(),
  onRunSample = vi.fn(),
  onRunBatchSample = vi.fn(),
  onUpdateProfile = vi.fn(),
}: ThreadSurfaceHarnessProps) {
  const runtime = useExternalStoreRuntime({
    isRunning: false,
    messages: [] as ThreadMessageLike[],
    convertMessage: (m: ThreadMessageLike) => m,
    onNew: async (append: AppendMessage) => {
      const textPart = append.content.find((part) => part.type === 'text');
      const text = textPart && textPart.type === 'text' ? textPart.text.trim() : '';
      if (!text && pendingAttachments.length === 0) return;
      await onSendMessage(text || `Clasificar documentos adjuntos (${pendingAttachments.length})`);
    },
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <WorkspaceThreadShell
        skuPrecedents={skuPrecedents}
        pendingAttachments={pendingAttachments}
        profile={profile}
        onAddFiles={onAddFiles}
        onRemoveAttachment={onRemoveAttachment}
        onRunSample={onRunSample}
        onRunBatchSample={onRunBatchSample}
        onUpdateProfile={onUpdateProfile}
      >
        {null}
      </WorkspaceThreadShell>
    </AssistantRuntimeProvider>
  );
}

describe('WorkspaceThreadShell & WorkspaceComposer tools', () => {
  it('renders mockup-parity welcome cards and quick samples when empty', () => {
    render(<ThreadSurfaceHarness />);

    expect(screen.getByText(/¿Qué mercancía clasificamos hoy\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Clasificar producto/i)).toBeInTheDocument();
    expect(screen.getByText(/Factura, Excel, B\/L o PDF/i)).toBeInTheDocument();
    expect(screen.getByText(/Probar lote manifiesto/i)).toBeInTheDocument();
    expect(screen.getByText(/Ejemplos directos en 1 clic/i)).toBeInTheDocument();
    expect(screen.queryByText(/para enfocar/i)).toBeNull();
  });

  it('opens attach (+) and Herramientas popovers and updates profile settings', async () => {
    const user = userEvent.setup();
    const onUpdateProfile = vi.fn<(patch: Record<string, unknown>) => void>();

    render(<ThreadSurfaceHarness onUpdateProfile={onUpdateProfile} />);

    await user.click(screen.getByRole('button', { name: /Adjuntar archivo o abrir cámara/i }));
    expect(screen.getByText(/Subir factura, Excel, PDF o foto/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Herramientas/i }));
    expect(screen.getByText(/Opciones de análisis en chat/i)).toBeInTheDocument();
    expect(screen.getByRole('menuitemcheckbox', { name: /Búsqueda predictiva/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText(/Profundidad de dictamen/i)).toBeInTheDocument();

    const fobRadio = screen.getByRole('menuitemradio', { name: 'FOB' });
    await user.click(fobRadio);
    expect(onUpdateProfile).toHaveBeenCalledWith({ defaultIncoterm: 'FOB' });
  });

  it('allows selecting País / Arancel inside Herramientas menu', async () => {
    const user = userEvent.setup();
    const onChangeJurisdiction = vi.fn();
    render(
      <ComposerMenus
        menu="tools"
        profile={DEFAULT_USER_PROFILE}
        jurisdictionId="ve-seniat"
        onChangeJurisdiction={onChangeJurisdiction}
        onClose={vi.fn()}
        onTriggerUpload={vi.fn()}
        onUpdateProfile={vi.fn()}
        onOpenCamera={vi.fn()}
      />,
    );

    const countrySelect = screen.getByLabelText('País / Arancel');
    expect(countrySelect).toHaveValue('ve-seniat');
    await user.selectOptions(countrySelect, 'co-dian');
    expect(onChangeJurisdiction).toHaveBeenCalledWith('co-dian');
  });

  it('re-enables predictive SKU suggestions after dismissal when composer text changes and opens camera modal', async () => {
    const user = userEvent.setup();
    render(
      <ThreadSurfaceHarness
        skuPrecedents={[
          {
            id: 'sku-1',
            sku: 'INV-5K',
            normalizedSku: 'INV-5K',
            title: 'Inversor solar híbrido 5 kW',
            description: 'Inversor solar híbrido 5 kW',
            hsCode: '8504.40.90.00',
            jurisdictionId: 've-seniat',
            adValoremPercent: 10,
            vatPercent: 16,
            legalRegime: 'Libre',
            reviewStatus: 'approved',
            usageCount: 1,
            createdAt: '2026-11-26T00:00:00.000Z',
            updatedAt: '2026-11-26T00:00:00.000Z',
          },
        ]}
      />,
    );

    const textarea = screen.getByLabelText(/Consulta arancelaria o descripción de mercancía/i);
    await user.type(textarea, 'INV');
    expect(screen.getByText('INV-5K')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Cerrar sugerencias predictivas/i }));
    expect(screen.queryByText('INV-5K')).not.toBeInTheDocument();

    await user.type(textarea, '-5');
    expect(screen.getByText('INV-5K')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Adjuntar archivo o abrir cámara/i }));
    await user.click(screen.getByRole('menuitem', { name: /Cámara integrada/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows extracting state on pending attachments and allows 1-click send with ready attachments and empty text', async () => {
    const user = userEvent.setup();
    const onSendMessage = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);

    const { rerender } = render(
      <ThreadSurfaceHarness
        pendingAttachments={[
          {
            id: 'att-ext',
            name: 'factura-proforma.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1200,
            status: 'extracting',
          },
        ]}
        onSendMessage={onSendMessage}
      />,
    );

    expect(screen.getByText(/Extrayendo…/i)).toBeInTheDocument();
    const waitBtn = screen.getByRole('button', { name: /Procesando archivo/i });
    expect(waitBtn).toBeDisabled();

    rerender(
      <ThreadSurfaceHarness
        pendingAttachments={[
          {
            id: 'att-ext',
            name: 'factura-proforma.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1200,
            status: 'ready',
            extractedText: 'Compresor BAOSI 75kW',
          },
        ]}
        onSendMessage={onSendMessage}
      />,
    );

    const sendBtn = screen.getByRole('button', { name: /Enviar/i });
    expect(sendBtn).not.toBeDisabled();
    await user.click(sendBtn);
    expect(onSendMessage).toHaveBeenCalledWith(expect.stringMatching(/Clasifica arancelariamente factura-proforma\.pdf/i));
  });

  it('supports ArrowDown/ArrowUp/Enter/Escape keyboard selection in PredictiveSkuList from textarea', async () => {
    const user = userEvent.setup();
    render(
      <ThreadSurfaceHarness
        skuPrecedents={[
          {
            id: 'sku-1',
            sku: 'INV-5K',
            normalizedSku: 'INV-5K',
            title: 'Inversor solar híbrido 5 kW',
            description: 'Inversor solar híbrido 5 kW',
            hsCode: '8504.40.90.00',
            jurisdictionId: 've-seniat',
            adValoremPercent: 10,
            vatPercent: 16,
            legalRegime: 'Libre',
            reviewStatus: 'approved',
            usageCount: 1,
            createdAt: '2026-11-26T00:00:00.000Z',
            updatedAt: '2026-11-26T00:00:00.000Z',
          },
          {
            id: 'sku-2',
            sku: 'INV-10K',
            normalizedSku: 'INV-10K',
            title: 'Inversor solar trifásico 10 kW',
            description: 'Inversor solar trifásico 10 kW',
            hsCode: '8504.40.90.00',
            jurisdictionId: 've-seniat',
            adValoremPercent: 10,
            vatPercent: 16,
            legalRegime: 'Libre',
            reviewStatus: 'approved',
            usageCount: 2,
            createdAt: '2026-11-26T00:00:00.000Z',
            updatedAt: '2026-11-26T00:00:00.000Z',
          },
        ]}
      />,
    );

    const textarea = screen.getByLabelText<HTMLTextAreaElement>(
      /Consulta arancelaria o descripción de mercancía/i,
    );
    await user.type(textarea, 'INV');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);

    await user.keyboard('{ArrowDown}');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowDown}');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowUp}');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(textarea.value).toBe('INV-5K: Inversor solar híbrido 5 kW (8504.40.90.00)');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.clear(textarea);
    await user.type(textarea, 'INV');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('notifies user via onNotifyWarning (or fallback status) when SpeechRecognition is unavailable', async () => {
    const user = userEvent.setup();
    const onNotifyWarning = vi.fn<(msg: string) => void>();

    function ComposerHarness({ warn }: { warn?: (msg: string) => void }) {
      const runtime = useExternalStoreRuntime({
        isRunning: false,
        messages: [] as ThreadMessageLike[],
        convertMessage: (m: ThreadMessageLike) => m,
        onNew: async () => undefined,
      });
      return (
        <AssistantRuntimeProvider runtime={runtime}>
          <WorkspaceComposer
            skuPrecedents={[]}
            pendingAttachments={[]}
            profile={DEFAULT_USER_PROFILE}
            onAddFiles={vi.fn()}
            onRemoveAttachment={vi.fn()}
            onUpdateProfile={vi.fn()}
            onTriggerUpload={vi.fn()}
            onNotifyWarning={warn}
          />
        </AssistantRuntimeProvider>
      );
    }

    const { rerender } = render(<ComposerHarness warn={onNotifyWarning} />);
    await user.click(screen.getByRole('button', { name: /Dictar/i }));
    expect(onNotifyWarning).toHaveBeenCalledWith(expect.stringMatching(/navegador|Chrome|Edge|voz/i));

    rerender(<ComposerHarness />);
    await user.click(screen.getByRole('button', { name: /Dictar/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/navegador|Chrome|Edge|voz/i);
  });

  it('renders OS-aware paste shortcut hint with non-breaking space in empty state and attach menu', async () => {
    const user = userEvent.setup();
    const originalPlatform = navigator.platform;
    Object.defineProperty(navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
    try {
      render(<ThreadSurfaceHarness />);

      const emptyHint = screen.getByText('⌘ V');
      expect(emptyHint.textContent).toBe('⌘\u00A0V');
      await user.click(screen.getByRole('button', { name: /Adjuntar archivo o abrir cámara/i }));
      const allHints = screen.getAllByText('⌘ V');
      expect(allHints).toHaveLength(2);
      expect(allHints[1]?.textContent).toBe('⌘\u00A0V');
    } finally {
      Object.defineProperty(navigator, 'platform', {
        value: originalPlatform,
        configurable: true,
      });
    }
  });

  it('renders extraction warnings on ComposerAttachmentStrip and 1-click JurisdictionPopoverSelector in WorkspaceHeader48', async () => {
    const user = userEvent.setup();
    const onChangeJurisdiction = vi.fn();

    render(
      <>
        <WorkspaceHeader48
          jurisdiction={getJurisdictionById('ve-seniat')}
          isDark={false}
          canvasAvailable
          canvasVisible={false}
          onChangeJurisdiction={onChangeJurisdiction}
          onToggleTheme={vi.fn()}
          onToggleCanvas={vi.fn()}
        />
        <ComposerAttachmentStrip
          attachments={[
            {
              id: 'att-warn',
              name: 'lista.xls',
              mimeType: 'application/vnd.ms-excel',
              sizeBytes: 1024,
              status: 'ready',
              warningMessage: 'Formato .xls antiguo: guárdalo como .xlsx o .csv para extraer las filas.',
            } as WorkspaceAttachment & { warningMessage?: string },
          ]}
          onRemove={vi.fn()}
        />
      </>,
    );

    expect(screen.getByText(/Formato \.xls antiguo/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Jurisdicción aduanera:/i }));
    await user.click(screen.getByRole('option', { name: /Colombia/i }));
    expect(onChangeJurisdiction).toHaveBeenCalledWith('co-dian');
  });

  it('consumes Escape in composer menus and SealProposalBar overflow without closing Canvas', async () => {
    const user = userEvent.setup();
    const onCloseCanvas = vi.fn();

    function HarnessWithCanvasShortcuts() {
      useWorkspaceShortcuts({
        canvasOpen: true,
        hasOpenModal: false,
        onFocusComposer: vi.fn(),
        onNewThread: vi.fn(),
        onCloseCanvas,
      });
      return (
        <div>
          <ThreadSurfaceHarness />
          <SealProposalBar hsCode="8504.40.90.00" canSeal />
        </div>
      );
    }

    render(<HarnessWithCanvasShortcuts />);

    await user.click(screen.getByRole('button', { name: /Herramientas/i }));
    expect(screen.getByText(/Opciones de análisis en chat/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByText(/Opciones de análisis en chat/i)).not.toBeInTheDocument();
    expect(onCloseCanvas).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    expect(screen.getByRole('menuitem', { name: /Guardar SKU/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menuitem', { name: /Guardar SKU/i })).not.toBeInTheDocument();
    expect(onCloseCanvas).not.toHaveBeenCalled();
  });

  it('focuses the active slot textarea rather than an earlier hidden background slot and keeps ARIA IDs unique across instances', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <div className="hidden" data-testid="bg-slot">
          <textarea aria-label="Consulta arancelaria o descripción de mercancía" />
        </div>
        <div data-testid="active-slot">
          <ThreadSurfaceHarness />
        </div>
        <ComposerMenus
          menu="tools"
          profile={DEFAULT_USER_PROFILE}
          jurisdictionId="ve-seniat"
          onChangeJurisdiction={vi.fn()}
          onClose={vi.fn()}
          onTriggerUpload={vi.fn()}
          onUpdateProfile={vi.fn()}
          onOpenCamera={vi.fn()}
        />
        <ComposerMenus
          menu="tools"
          profile={DEFAULT_USER_PROFILE}
          jurisdictionId="co-dian"
          onChangeJurisdiction={vi.fn()}
          onClose={vi.fn()}
          onTriggerUpload={vi.fn()}
          onUpdateProfile={vi.fn()}
          onOpenCamera={vi.fn()}
        />
      </div>,
    );

    await user.click(screen.getByText(/Clasificar producto/i));
    const activeTextarea = screen
      .getByTestId('active-slot')
      .querySelector('textarea[aria-label="Consulta arancelaria o descripción de mercancía"]');
    expect(document.activeElement).toBe(activeTextarea);
    expect(activeTextarea).not.toHaveAttribute('role');
    expect(activeTextarea).toHaveAttribute('aria-autocomplete', 'list');

    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
