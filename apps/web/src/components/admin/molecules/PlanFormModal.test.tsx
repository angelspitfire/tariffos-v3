import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlanFormModal } from './PlanFormModal';

function ModalHarness({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir modal
      </button>
      {open ? (
        <PlanFormModal onClose={() => setOpen(false)} onSaved={onSaved} />
      ) : null}
    </div>
  );
}

describe('PlanFormModal accessibility focus management', () => {
  it('moves focus inside dialog on open, traps Tab/Shift+Tab, and restores focus to trigger on dismiss', async () => {
    const user = userEvent.setup();
    render(<ModalHarness onSaved={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: 'Abrir modal' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Shift+Tab from first focusable element wraps to last focusable element inside dialog
    const closeBtn = screen.getByRole('button', { name: 'Cerrar' });
    closeBtn.focus();
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Crear plan' }));

    // Tab from last focusable element wraps back to first focusable element inside dialog
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    // Escape dismisses dialog and restores focus to trigger
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });
});
