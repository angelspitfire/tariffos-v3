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

const classTokens = (el: HTMLElement): string[] => el.className.split(/\s+/).filter(Boolean);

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
    expect(classTokens(decimalInput)).toContain('text-base');
    expect(classTokens(decimalInput)).toContain('sm:text-sm');

    for (const labelRe of [/Correo/i, /Jurisdicción/i, /Detalle/i]) {
      const control = screen.getByLabelText(labelRe);
      expect(classTokens(control)).toContain('text-base');
      expect(classTokens(control)).toContain('sm:text-sm');
      expect(classTokens(control)).toContain('focus-visible:outline-none');
      expect(classTokens(control)).not.toContain('focus:outline-none');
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
    expect(classTokens(hsInput)).toContain('text-base');
    expect(classTokens(hsInput)).toContain('sm:text-xs');

    for (const labelRe of [
      /Nombre completo/i,
      /Correo operativo/i,
      /Rol aduanero/i,
      /Agencia \/ Empresa/i,
      /Registro SENIAT/i,
    ]) {
      const control = screen.getByLabelText(labelRe);
      expect(classTokens(control)).toContain('text-base');
      expect(classTokens(control)).toContain('sm:text-xs');
    }

    for (const labelRe of [
      /Legislación aduanera predeterminada/i,
      /Incoterm base de valoración/i,
      /Moneda de referencia/i,
    ]) {
      const select = screen.getByLabelText(labelRe);
      expect(classTokens(select)).toContain('text-base');
      expect(classTokens(select)).toContain('sm:text-xs');
      expect(classTokens(select)).toContain('focus-visible:ring-2');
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
    expect(classTokens(searchInput)).toContain('text-base');
    expect(classTokens(searchInput)).toContain('sm:text-[11px]');
  });
});
