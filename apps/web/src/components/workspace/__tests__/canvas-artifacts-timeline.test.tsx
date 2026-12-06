import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { A2UIDossierComponent } from '@tariffos/shared-types';
import { computeDossierDiff, type ThreadArtifactSummary } from '@/lib/workspace/artifact-versions';
import { getJurisdictionById } from '@/lib/workspace/jurisdictions';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { OpenArtifactTabsStrip } from '../molecules/OpenArtifactTabsStrip';
import { ChangeTimelineModal } from '../organisms/ChangeTimelineModal';
import { WorkspaceCanvasPane } from '../organisms/WorkspaceCanvasPane';

function makeDossier(hsCode: string, regime: string): A2UIDossierComponent {
  return {
    type: 'dossier',
    id: `dos-${hsCode}`,
    title: 'Inversor solar',
    hsCode,
    officialDescription: 'Convertidores estáticos',
    jurisdictionName: 'Venezuela (SENIAT)',
    confidencePct: 94,
    confidenceLevel: 'Alta',
    reviewStatus: 'draft_ai',
    legalNotes: [regime],
    technicalSpecs: [{ key: 'Potencia', value: '5 kW' }],
    rgiSteps: [{ rule: 'RGI 1', application: 'Nota 85' }],
    permits: [],
    flags: [],
  };
}

describe('Canvas multi-artifact tabs and ChangeTimelineModal', () => {
  it('switches between multiple artifacts in OpenArtifactTabsStrip', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn<(id: string) => void>();
    const artifacts: ThreadArtifactSummary[] = [
      { id: 'm1', versionNumber: 1, code: '8504.40.90.00', title: 'Inversor 5kW', createdAt: '2026-01-01' },
      { id: 'm2', versionNumber: 2, code: '9018.12.10.00', title: 'Ecógrafo', createdAt: '2026-01-02' },
    ];

    render(
      <OpenArtifactTabsStrip
        artifacts={artifacts}
        activeArtifactId="m2"
        directoryOpen={false}
        onSelectArtifact={onSelect}
        onToggleDirectory={vi.fn()}
      />,
    );

    const tablist = screen.getByRole('tablist', { name: 'Artefactos de la conversación' });
    expect(Array.from(tablist.children).every((el) => el.getAttribute('role') === 'tab')).toBe(true);
    expect(tablist.querySelectorAll('button:not([role="tab"])')).toHaveLength(0);

    await user.click(screen.getByRole('tab', { name: /8504\.40\.90\.00/i }));
    expect(onSelect).toHaveBeenCalledWith('m1');
  });

  it('computes dossier diff and renders ChangeTimelineModal comparison', () => {
    const left = makeDossier('8504.40.10.00', 'Libre');
    const right = makeDossier('8504.40.90.00', 'Licencia');
    const diff = computeDossierDiff(left, right);
    expect(diff.find((r) => r.label === 'Código SA / NCM')?.status).toBe('changed');

    const artifacts: ThreadArtifactSummary[] = [
      { id: 'm1', versionNumber: 1, code: left.hsCode, title: 'Inversor v1', createdAt: '2026-01-01', dossier: left },
      { id: 'm2', versionNumber: 2, code: right.hsCode, title: 'Inversor v2', createdAt: '2026-01-02', dossier: right },
    ];

    render(
      <ChangeTimelineModal
        open
        artifacts={artifacts}
        onClose={vi.fn<() => void>()}
        onSelectArtifact={vi.fn<(id: string) => void>()}
      />,
    );

    expect(screen.getByText(/Línea de tiempo y comparador de versiones/i)).toBeInTheDocument();
    expect(screen.getAllByText('8504.40.10.00').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('8504.40.90.00').length).toBeGreaterThanOrEqual(1);
  });

  it('initializes ChangeTimelineModal selectors to v1 vs v2 when a second version arrives after mount', async () => {
    const user = userEvent.setup();
    const v1 = makeDossier('8504.40.10.00', 'Libre');
    const v2 = makeDossier('8504.40.90.00', 'Licencia');
    const art1: ThreadArtifactSummary = {
      id: 'm1',
      versionNumber: 1,
      code: v1.hsCode,
      title: 'Inversor v1',
      createdAt: '2026-01-01',
      dossier: v1,
    };
    const art2: ThreadArtifactSummary = {
      id: 'm2',
      versionNumber: 2,
      code: v2.hsCode,
      title: 'Inversor v2',
      createdAt: '2026-01-02',
      dossier: v2,
    };
    const sharedProps = {
      jurisdiction: getJurisdictionById('ve-seniat'),
      profile: DEFAULT_USER_PROFILE,
      onSelectArtifact: vi.fn<(id: string) => void>(),
      onApproveDossier: vi.fn(),
      onRequestDossierReview: vi.fn(),
      onSaveSku: vi.fn(),
      onSaveSignature: vi.fn(),
      onExportPdf: vi.fn(),
      onConfirmBatchItem: vi.fn(),
    };

    const { rerender } = render(
      <WorkspaceCanvasPane {...sharedProps} components={[v1]} artifacts={[art1]} activeArtifactId="m1" />,
    );

    rerender(
      <WorkspaceCanvasPane
        {...sharedProps}
        components={[v2]}
        artifacts={[art1, art2]}
        activeArtifactId="m2"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Historial y comparador de versiones' }));

    expect(screen.getByLabelText<HTMLSelectElement>('Versión base').value).toBe('m1');
    expect(screen.getByLabelText<HTMLSelectElement>('Versión comparada').value).toBe('m2');
  });
});
