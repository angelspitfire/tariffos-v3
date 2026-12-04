// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { useWorkspaceShortcuts } from '../use-workspace-shortcuts';

function ShortcutHarness(props: {
  canvasOpen: boolean;
  hasOpenModal: boolean;
  onFocusComposer: () => void;
  onNewThread: () => void;
  onCloseCanvas: () => void;
  onToggleSidebar?: () => void;
  onToggleMobileDrawer?: () => void;
}) {
  useWorkspaceShortcuts(props);
  return <textarea aria-label="Consulta arancelaria o descripción de mercancía" />;
}

describe('useWorkspaceShortcuts', () => {
  it('handles Ctrl+K to focus composer, Alt+N for new thread, and Escape to close Canvas when no modal is open', () => {
    const onFocusComposer = vi.fn();
    const onNewThread = vi.fn();
    const onCloseCanvas = vi.fn();

    const { rerender } = render(
      <ShortcutHarness
        canvasOpen={true}
        hasOpenModal={false}
        onFocusComposer={onFocusComposer}
        onNewThread={onNewThread}
        onCloseCanvas={onCloseCanvas}
      />,
    );

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(onFocusComposer).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'n', altKey: true });
    expect(onNewThread).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseCanvas).toHaveBeenCalledTimes(1);

    rerender(
      <ShortcutHarness
        canvasOpen={true}
        hasOpenModal={true}
        onFocusComposer={onFocusComposer}
        onNewThread={onNewThread}
        onCloseCanvas={onCloseCanvas}
      />,
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseCanvas).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape during IME composition without closing Canvas or preventing default', () => {
    const onCloseCanvas = vi.fn();
    render(
      <ShortcutHarness
        canvasOpen={true}
        hasOpenModal={false}
        onFocusComposer={vi.fn()}
        onNewThread={vi.fn()}
        onCloseCanvas={onCloseCanvas}
      />,
    );

    const composingEscape = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    Object.defineProperty(composingEscape, 'isComposing', { value: true });
    window.dispatchEvent(composingEscape);

    expect(onCloseCanvas).not.toHaveBeenCalled();
    expect(composingEscape.defaultPrevented).toBe(false);
  });

  it('ignores Escape when data-workspace-dialog="open", dialog[open], or defaultPrevented is present', () => {
    const onCloseCanvas = vi.fn();
    render(
      <div>
        <ShortcutHarness
          canvasOpen={true}
          hasOpenModal={false}
          onFocusComposer={vi.fn()}
          onNewThread={vi.fn()}
          onCloseCanvas={onCloseCanvas}
        />
        <div data-workspace-dialog="open" />
      </div>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseCanvas).not.toHaveBeenCalled();

    const prevented = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    prevented.preventDefault();
    window.dispatchEvent(prevented);
    expect(onCloseCanvas).not.toHaveBeenCalled();
  });

  it('handles Ctrl+B / Cmd+B to toggle the sidebar', () => {
    const onToggleSidebar = vi.fn();
    render(
      <ShortcutHarness
        canvasOpen={false}
        hasOpenModal={false}
        onFocusComposer={vi.fn()}
        onNewThread={vi.fn()}
        onCloseCanvas={vi.fn()}
        onToggleSidebar={onToggleSidebar}
      />,
    );

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'b', metaKey: true });
    expect(onToggleSidebar).toHaveBeenCalledTimes(2);
  });

  it('does not consume modified Ctrl/Cmd+B shortcuts', () => {
    const onToggleSidebar = vi.fn();
    render(
      <ShortcutHarness
        canvasOpen={false}
        hasOpenModal={false}
        onFocusComposer={vi.fn()}
        onNewThread={vi.fn()}
        onCloseCanvas={vi.fn()}
        onToggleSidebar={onToggleSidebar}
      />,
    );

    const shiftedShortcut = new KeyboardEvent('keydown', {
      key: 'B',
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    const altShortcut = new KeyboardEvent('keydown', {
      key: 'b',
      metaKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(shiftedShortcut);
    window.dispatchEvent(altShortcut);

    expect(onToggleSidebar).not.toHaveBeenCalled();
    expect(shiftedShortcut.defaultPrevented).toBe(false);
    expect(altShortcut.defaultPrevented).toBe(false);
  });

  it('toggles the mobile drawer for Ctrl/Cmd+B below the desktop breakpoint', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
    const onToggleSidebar = vi.fn();
    const onToggleMobileDrawer = vi.fn();
    render(
      <ShortcutHarness
        canvasOpen={false}
        hasOpenModal={false}
        onFocusComposer={vi.fn()}
        onNewThread={vi.fn()}
        onCloseCanvas={vi.fn()}
        onToggleSidebar={onToggleSidebar}
        onToggleMobileDrawer={onToggleMobileDrawer}
      />,
    );

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });

    expect(onToggleSidebar).not.toHaveBeenCalled();
    expect(onToggleMobileDrawer).toHaveBeenCalledTimes(1);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  });
});
