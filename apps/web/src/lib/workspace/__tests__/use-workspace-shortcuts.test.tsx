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
});
