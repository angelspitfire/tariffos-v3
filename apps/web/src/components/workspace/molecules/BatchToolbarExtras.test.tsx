// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BatchExportMenu } from './BatchToolbarExtras';

describe('BatchExportMenu', () => {
  it('closes menu when disabled becomes true and stays closed when re-enabled', async () => {
    const user = userEvent.setup();
    const onExportCsv = vi.fn();
    const onExportPdf = vi.fn();

    const { rerender } = render(
      <BatchExportMenu disabled={false} onExportCsv={onExportCsv} onExportPdf={onExportPdf} />,
    );

    const trigger = screen.getByRole('button', { name: /^Exportar$/i });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: /Exportar CSV/i })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: /Resumen PDF/i })).toBeEnabled();

    rerender(<BatchExportMenu disabled onExportCsv={onExportCsv} onExportPdf={onExportPdf} />);
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Exportar CSV/i })).toBeNull();

    rerender(<BatchExportMenu disabled={false} onExportCsv={onExportCsv} onExportPdf={onExportPdf} />);
    expect(trigger).toBeEnabled();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens with Enter, focuses first item, navigates with arrow keys, and restores focus on Escape', async () => {
    const user = userEvent.setup();
    const onExportCsv = vi.fn();
    const onExportPdf = vi.fn();

    render(<BatchExportMenu disabled={false} onExportCsv={onExportCsv} onExportPdf={onExportPdf} />);

    const trigger = screen.getByRole('button', { name: /^Exportar$/i });
    trigger.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('menu')).toBeInTheDocument();
    const csvItem = screen.getByRole('menuitem', { name: /Exportar CSV/i });
    const pdfItem = screen.getByRole('menuitem', { name: /Resumen PDF/i });
    expect(csvItem).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(pdfItem).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(csvItem).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(pdfItem).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
