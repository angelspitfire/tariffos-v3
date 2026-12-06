// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_BATCH_DOCUMENTS, SAMPLE_MERCHANDISE } from '@/lib/workspace/jurisdictions';
import { WorkspaceEmptyState } from './WorkspaceEmptyState';

describe('WorkspaceEmptyState', () => {
  it('renders 3 workflow entry cards and 3 direct 1-click examples without redundant shortcut footer or extra chips', async () => {
    const user = userEvent.setup();
    const onFocusComposer = vi.fn();
    const onTriggerUpload = vi.fn();
    const onRunSample = vi.fn();
    const onRunBatchSample = vi.fn();

    render(
      <WorkspaceEmptyState
        onFocusComposer={onFocusComposer}
        onTriggerUpload={onTriggerUpload}
        onRunSample={onRunSample}
        onRunBatchSample={onRunBatchSample}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Clasificar producto/i }));
    await user.click(screen.getByRole('button', { name: /Factura, Excel, B\/L o PDF/i }));
    await user.click(screen.getByRole('button', { name: /Probar lote manifiesto/i }));

    expect(onFocusComposer).toHaveBeenCalledTimes(1);
    expect(onTriggerUpload).toHaveBeenCalledTimes(1);
    expect(onRunBatchSample).toHaveBeenCalledWith(SAMPLE_BATCH_DOCUMENTS[0]);

    for (const sample of SAMPLE_MERCHANDISE.slice(0, 3)) {
      await user.click(screen.getByRole('button', { name: new RegExp(sample.label, 'i') }));
    }
    expect(onRunSample).toHaveBeenCalledTimes(3);

    expect(screen.queryByRole('button', { name: /Tasa oficial BCV/i })).toBeNull();
    expect(screen.queryByText(/para enfocar el compositor/i)).toBeNull();
  });
});
