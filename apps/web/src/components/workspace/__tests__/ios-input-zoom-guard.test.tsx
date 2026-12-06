// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import { FunnelInput, FunnelSelect, FunnelTextarea } from '@/components/funnel/atoms/FunnelField';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { DEFAULT_USER_PROFILE, type WorkspaceThread } from '@/lib/workspace/types';
import { DecimalField } from '../atoms/DecimalField';
import { SettingsPreferencesTab } from '../molecules/SettingsPreferencesTab';
import { SettingsProfileTab } from '../molecules/SettingsProfileTab';
import { ThreadHistoryList } from '../molecules/ThreadHistoryList';
import { BatchItemInspector } from '../organisms/BatchItemInspector';

afterEach(cleanup);

const SAMPLE_BATCH_ITEM: A2UIBatchItem = {
  lineNumber: 1,
  skuOrRef: 'SKU-1',
  description: 'Compresor de aire industrial 7.5 HP',
  sourceDoc: 'factura.xlsx',
  quantityText: '1 u',
  fobValue: 2200,
  currencyCode: 'USD',
  hsCode: '8414.80.19.00',
  adValoremPercent: 14,
  vatPercent: 16,
  legalRegime: 'Libre',
  status: 'needs_review',
  confidenceLevel: 'Medio',
  confidencePct: 72,
  confidenceReason: 'Validar ficha técnica',
};

const SAMPLE_THREAD: WorkspaceThread = {
  id: 'thr-1',
  title: 'Bomba sumergible 2 HP',
  jurisdictionId: 've-seniat',
  status: 'regular',
  createdAt: '2026-12-03T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
  messages: [],
};

describe('iOS Safari input auto-zoom prevention (Wave 4)', () => {
  it('uses text-base on mobile paired with sm:text-sm on DecimalField and FunnelField controls', () => {
    render(
      <div>
        <DecimalField label="Valor FOB" name="fob" value={100} onChange={vi.fn()} />
        <FunnelInput label="Correo" name="email" />
        <FunnelSelect label="Jurisdicción" name="jur">
          <option value="ve">Venezuela</option>
        </FunnelSelect>
        <FunnelTextarea label="Detalle" name="notes" />
      </div>,
    );

    const decimalInput = screen.getByLabelText(/Valor FOB/i);
    expect(decimalInput.className).toContain('text-base');
    expect(decimalInput.className).toContain('sm:text-sm');

    for (const labelRe of [/Correo/i, /Jurisdicción/i, /Detalle/i]) {
      const control = screen.getByLabelText(labelRe);
      expect(control.className).toContain('text-base');
      expect(control.className).toContain('sm:text-sm');
      expect(control.className).toContain('focus-visible:outline-none');
      expect(control.className).not.toMatch(/(?:^|\s)focus:outline-none(?:\s|$)/);
    }
  });

  it('uses text-base sm:text-xs on BatchItemInspector, SettingsProfileTab, and SettingsPreferencesTab controls', () => {
    render(
      <div>
        <BatchItemInspector item={SAMPLE_BATCH_ITEM} onConfirm={vi.fn()} />
        <SettingsProfileTab draft={DEFAULT_USER_PROFILE} onChange={vi.fn()} />
        <SettingsPreferencesTab draft={DEFAULT_USER_PROFILE} jurisdictions={JURISDICTIONS} onChange={vi.fn()} />
      </div>,
    );

    const hsInput = screen.getByLabelText(/Código HS/i);
    expect(hsInput.className).toContain('text-base');
    expect(hsInput.className).toContain('sm:text-xs');

    for (const labelRe of [
      /Nombre completo/i,
      /Correo operativo/i,
      /Rol aduanero/i,
      /Agencia \/ Empresa/i,
      /Registro SENIAT/i,
    ]) {
      const control = screen.getByLabelText(labelRe);
      expect(control.className).toContain('text-base');
      expect(control.className).toContain('sm:text-xs');
    }

    for (const labelRe of [
      /Legislación aduanera predeterminada/i,
      /Incoterm base de valoración/i,
      /Moneda de referencia/i,
    ]) {
      const select = screen.getByLabelText(labelRe);
      expect(select.className).toContain('text-base');
      expect(select.className).toContain('sm:text-xs');
      expect(select.className).toContain('focus-visible:ring-2');
    }
  });

  it('uses text-base sm:text-[11px] on ThreadHistoryList search input', () => {
    render(
      <ThreadHistoryList
        threads={[SAMPLE_THREAD]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    const searchInput = screen.getByRole('textbox', { name: /Buscar en historial/i });
    expect(searchInput.className).toContain('text-base');
    expect(searchInput.className).toContain('sm:text-[11px]');
  });
});
