// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIBatchManifestComponent } from '@tariffos/shared-types';
import { buildDefaultMerceologicalSheet } from '@/lib/workspace/merceological-helpers';
import { BatchItemInspector } from '../organisms/BatchItemInspector';
import { BatchManifestTriageView } from '../organisms/BatchManifestTriageView';

const BATCH_MANIFEST: A2UIBatchManifestComponent = {
  type: 'batch_manifest',
  id: 'batch-friction-1',
  title: 'Factura COM-2026-09',
  currencyCode: 'USD',
  items: [
    {
      lineNumber: 1,
      skuOrRef: 'SKU-1',
      description: 'Válvula solenoide de bronce 1/2 pulgada',
      sourceDoc: 'factura.xlsx',
      quantityText: '10 u',
      fobValue: 450,
      currencyCode: 'USD',
      hsCode: '8481.80.99.00',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'needs_review',
    },
    {
      lineNumber: 2,
      skuOrRef: 'SKU-2',
      description: 'Motor eléctrico trifásico 5 HP',
      sourceDoc: 'factura.xlsx',
      quantityText: '2 u',
      fobValue: 1800,
      currencyCode: 'USD',
      hsCode: '8501.52.10.00',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'needs_review',
    },
  ],
};

describe('Batch triage friction & keyboard shortcuts', () => {
  it('allows skipping to next pending item and exiting triage mode without confirming', async () => {
    const user = userEvent.setup();
    render(<BatchManifestTriageView manifest={BATCH_MANIFEST} />);

    await user.click(screen.getByRole('button', { name: /Iniciar Triage rápido/i }));
    expect(screen.getByText(/Modo Triage activo/i)).toBeTruthy();
    expect(screen.getByTestId('batch-inspector-header')).toHaveTextContent('Línea #1');

    await user.click(screen.getByRole('button', { name: /Saltar al siguiente/i }));
    expect(screen.getByTestId('batch-inspector-header')).toHaveTextContent('Línea #2');

    await user.click(screen.getByRole('button', { name: /Salir de triage/i }));
    expect(screen.queryByText(/Modo Triage activo/i)).toBeNull();
  });

  it('confirms the inspected item when Ctrl+Enter is pressed in BatchItemInspector', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(<BatchItemInspector item={BATCH_MANIFEST.items[0]!} onConfirm={onConfirm} />);
    const hsInput = screen.getByRole('textbox', { name: /Código HS/i });
    await user.click(hsInput);
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('submits edited merceologicalSheet exactly once on Ctrl+Enter from sheet input and textarea', async () => {
    const user = userEvent.setup();
    const onConfirmInput = vi.fn();

    const { unmount } = render(
      <BatchItemInspector item={BATCH_MANIFEST.items[0]!} onConfirm={onConfirmInput} />,
    );
    const materialInput = screen.getByLabelText(/Naturaleza \/ Materia constitutiva/i);
    await user.clear(materialInput);
    await user.type(materialInput, 'Bronce naval');
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onConfirmInput).toHaveBeenCalledTimes(1);
    const inputPayload = onConfirmInput.mock.calls[0]?.[0];
    expect(inputPayload?.merceologicalSheet?.attributes.find((a: { key: string }) => a.key === 'naturaleza_materia')?.value).toBe('Bronce naval');
    unmount();

    const onConfirmTextarea = vi.fn();
    render(
      <BatchItemInspector
        item={{
          ...BATCH_MANIFEST.items[0]!,
          merceologicalSheet: (() => {
            const base = buildDefaultMerceologicalSheet(BATCH_MANIFEST.items[0]!.description);
            return {
              ...base,
              attributes: base.attributes.map((a) =>
                a.key === 'especificaciones_tecnicas' ? { ...a, value: ''.padEnd(65, 'x') } : a,
              ),
            };
          })(),
        }}
        onConfirm={onConfirmTextarea}
      />,
    );

    const specsTextarea = screen.getByLabelText(/Especificaciones técnicas/i);
    await user.click(specsTextarea);
    await user.type(specsTextarea, ' 24VDC');
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onConfirmTextarea).toHaveBeenCalledTimes(1);
    const textareaPayload = onConfirmTextarea.mock.calls[0]?.[0];
    expect(textareaPayload?.merceologicalSheet?.attributes.find((a: { key: string }) => a.key === 'especificaciones_tecnicas')?.value).toContain('24VDC');
  });

  it('submits without merceologicalSheet on Ctrl+Enter when sheet is collapsed', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <BatchItemInspector
        item={{ ...BATCH_MANIFEST.items[0]!, status: 'classified' }}
        onConfirm={onConfirm}
      />,
    );
    const hsInput = screen.getByRole('textbox', { name: /Código HS/i });
    await user.click(hsInput);
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0]?.[0]?.merceologicalSheet).toBeUndefined();
  });

  it("exports live classified items to CSV and PDF from BatchManifestTriageView", async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:haforis/ui-export";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<BatchManifestTriageView manifest={BATCH_MANIFEST} />);

    await user.click(screen.getByRole("button", { name: /Iniciar Triage rápido/i }));
    const hsInput = screen.getByRole("textbox", { name: /Código HS/i });
    await user.clear(hsInput);
    await user.type(hsInput, "8481.80.10.00");
    await user.click(screen.getByRole("button", { name: /Confirmar ítem/i }));

    expect(screen.queryByRole("button", { name: /Exportar CSV/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Resumen PDF/i })).toBeNull();

    const exportBtn = screen.getByRole("button", { name: /^Exportar$/i });
    await user.click(exportBtn);
    await user.click(screen.getByRole("menuitem", { name: /Exportar CSV/i }));
    await user.click(exportBtn);
    await user.click(screen.getByRole("menuitem", { name: /Resumen PDF/i }));

    expect(blobs).toHaveLength(2);
    expect(blobs[0]?.type).toContain("text/csv");
    expect(blobs[1]?.type).toBe("application/pdf");
    const csvText = await blobs[0]!.text();
    expect(csvText).toContain("8481.80.10.00");
    expect(csvText).toContain("Clasificado");
  });
  it("approves all high-confidence items without clarifying questions in 1 click", async () => {
    const user = userEvent.setup();
    const onConfirmItem = vi.fn();
    const mixedManifest: A2UIBatchManifestComponent = {
      ...BATCH_MANIFEST,
      items: [
        { ...BATCH_MANIFEST.items[0]!, lineNumber: 1, confidencePct: 92, status: "needs_review" },
        { ...BATCH_MANIFEST.items[1]!, lineNumber: 2, confidenceLevel: "Alto", status: "needs_review" },
        {
          ...BATCH_MANIFEST.items[1]!,
          lineNumber: 3,
          skuOrRef: "SKU-3",
          description: "Item ambiguo con pregunta",
          confidencePct: 68,
          status: "needs_review",
          clarifyingQuestions: [{ id: "q1", fieldKey: "voltage", inputType: "text", question: "¿Voltaje nominal?" }],
        },
      ],
    };

    render(<BatchManifestTriageView manifest={mixedManifest} onConfirmItem={onConfirmItem} />);

    const startBtn = screen.getByRole("button", { name: /Iniciar Triage rápido/i });
    const bulkBtn = screen.getByRole("button", { name: /Aprobar alta confianza \(2\)/i });
    expect(startBtn.className).toContain("bg-accent-brand");
    expect(bulkBtn.className).not.toContain("bg-emerald-700");
    await user.click(bulkBtn);

    expect(onConfirmItem).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: /Pendientes \(1\)/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Aprobar alta confianza/i })).toBeNull();
  });

  it("navigates rows with ArrowDown and ArrowUp keys in BatchManifestTable", async () => {
    const user = userEvent.setup();
    render(<BatchManifestTriageView manifest={BATCH_MANIFEST} />);

    const row1 = screen.getByText("SKU-1").closest("tr");
    const row2 = screen.getByText("SKU-2").closest("tr");
    expect(row1).not.toBeNull();
    expect(row2).not.toBeNull();
    row1!.focus();
    await user.keyboard("{ArrowDown}");
    expect(row2).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowUp}");
    expect(row1).toHaveAttribute("aria-selected", "true");
  });

  it("keeps BatchItemInspector out of the default batch manifest view and opens full item dossier on click", async () => {
    const user = userEvent.setup();
    const onOpenItemDossier = vi.fn();
    const manifestNoFob: A2UIBatchManifestComponent = {
      ...BATCH_MANIFEST,
      documentReference: "FACT-2026NVB076",
      consignee: "Casa de Representación 2N, C. A.",
      countryOfOrigin: "China",
      routeOrIncoterm: "CIF Shanghai–La Guaira",
      totalDeclaredValue: "USD 30,020.00",
      items: BATCH_MANIFEST.items.map((item) => ({ ...item, fobValue: 0 })),
    };

    render(
      <BatchManifestTriageView manifest={manifestNoFob} onOpenItemDossier={onOpenItemDossier} />,
    );

    expect(screen.queryByTestId("batch-inspector-header")).toBeNull();
    expect(screen.queryByText(/USD 0/)).toBeNull();
    expect(screen.getByText("FACT-2026NVB076")).toBeInTheDocument();
    expect(screen.getByText("Casa de Representación 2N, C. A.")).toBeInTheDocument();
    expect(screen.getByText("USD 30,020.00")).toBeInTheDocument();
    expect(screen.queryByText("China")).toBeNull();
    expect(screen.queryByText("CIF Shanghai–La Guaira")).toBeNull();

    const metaToggle = screen.getByRole("button", { name: /Datos del documento/i });
    expect(metaToggle).toHaveAttribute("aria-expanded", "false");
    await user.click(metaToggle);
    expect(metaToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("China")).toBeInTheDocument();
    expect(screen.getByText("CIF Shanghai–La Guaira")).toBeInTheDocument();

    await user.click(screen.getByText("SKU-1"));
    expect(onOpenItemDossier).toHaveBeenCalledWith(1);
  });

  it("allows editing any HS code via BatchItemInspector even when batch is 100% classified (pendingCount === 0)", async () => {
    const user = userEvent.setup();
    const onConfirmItem = vi.fn();
    const classifiedManifest: A2UIBatchManifestComponent = {
      ...BATCH_MANIFEST,
      items: BATCH_MANIFEST.items.map((item) => ({ ...item, status: "classified" })),
    };

    render(
      <BatchManifestTriageView
        manifest={classifiedManifest}
        onConfirmItem={onConfirmItem}
      />,
    );

    expect(screen.getByText(/Lote 100% verificado/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Editar partida/i }));
    expect(screen.getByTestId("batch-inspector-header")).toHaveTextContent("Línea #1");

    const hsInput = screen.getByRole("textbox", { name: /Código HS/i });
    await user.clear(hsInput);
    await user.type(hsInput, "8481.80.19.00");
    await user.click(screen.getByRole("button", { name: /Confirmar ítem/i }));

    expect(onConfirmItem).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ hsCode: "8481.80.19.00" }),
    );
    expect(screen.queryByTestId("batch-inspector-header")).toBeNull();
  });
});
