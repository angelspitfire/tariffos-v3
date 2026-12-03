// @vitest-environment jsdom
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MerceologicalAttribute } from '@tariffos/shared-types';
import { MerceologicalSheetField } from './MerceologicalSheetField';

const BASE_ATTR: MerceologicalAttribute = {
  key: 'composicion',
  label: 'Material principal',
  category: 'morphological',
  value: '',
  provenance: 'missing',
  weight: 20,
  critical: true,
  placeholder: 'Ej. Acero inoxidable 304',
};

function ControlledField({
  initialValue = '',
  onEnterSubmit = vi.fn(),
}: {
  initialValue?: string;
  onEnterSubmit?: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <MerceologicalSheetField
      componentId="sheet-1"
      attr={BASE_ATTR}
      value={value}
      spanFull={false}
      onChange={setValue}
      onEnterSubmit={onEnterSubmit}
    />
  );
}

describe('MerceologicalSheetField', () => {
  it('submits on Enter in textarea, ignores Shift+Enter, and skips submission during IME composition', () => {
    const onEnterSubmit = vi.fn();
    render(<ControlledField initialValue={'a'.repeat(49)} onEnterSubmit={onEnterSubmit} />);

    const textarea = screen.getByLabelText(/Material principal/i);
    expect(textarea.tagName).toBe('TEXTAREA');

    // Shift+Enter should not submit
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(onEnterSubmit).not.toHaveBeenCalled();

    // Enter during IME composition should not submit
    const composingEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEvent, 'isComposing', { value: true });
    textarea.dispatchEvent(composingEvent);
    expect(onEnterSubmit).not.toHaveBeenCalled();

    // Ordinary Enter should submit
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onEnterSubmit).toHaveBeenCalledTimes(1);
  });

  it('preserves focus and caret when editing across 48-to-49 and 49-to-48 character boundaries', async () => {
    const user = userEvent.setup();
    render(<ControlledField initialValue={'a'.repeat(48)} />);

    const input = screen.getByLabelText(/Material principal/i) as HTMLInputElement;
    expect(input.tagName).toBe('INPUT');

    await user.click(input);
    input.setSelectionRange(48, 48);
    await user.keyboard('b');

    const textarea = screen.getByLabelText(/Material principal/i) as HTMLTextAreaElement;
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea.value).toBe(`${'a'.repeat(48)}b`);
    expect(document.activeElement).toBe(textarea);
    expect(textarea.selectionStart).toBe(49);
    expect(textarea.selectionEnd).toBe(49);

    await user.keyboard('{Backspace}');

    const inputAgain = screen.getByLabelText(/Material principal/i) as HTMLInputElement;
    expect(inputAgain.tagName).toBe('INPUT');
    expect(inputAgain.value).toBe('a'.repeat(48));
    expect(document.activeElement).toBe(inputAgain);
    expect(inputAgain.selectionStart).toBe(48);
    expect(inputAgain.selectionEnd).toBe(48);
  });
});
