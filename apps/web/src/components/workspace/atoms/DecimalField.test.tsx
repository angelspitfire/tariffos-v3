// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DecimalField } from './DecimalField';

function ControlledDecimal({ initial = 0, onValue }: { initial?: number; onValue?: (n: number) => void }) {
  const [val, setVal] = useState(initial);
  return (
    <DecimalField
      label="Valor Factura"
      name="invoiceValue"
      value={val}
      onChange={(next) => {
        setVal(next);
        onValue?.(next);
      }}
    />
  );
}

describe('DecimalField', () => {
  it('preserves leading decimal dot while typing and emits fractional value without clobbering', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<ControlledDecimal initial={10} onValue={onValue} />);
    const input = screen.getByLabelText<HTMLInputElement>('Valor Factura');

    await user.clear(input);
    await user.type(input, '.');
    expect(input.value).toBe('.');

    await user.type(input, '5');
    expect(input.value).toBe('.5');
    expect(onValue).toHaveBeenLastCalledWith(0.5);
  });

  it('normalizes currency pastes and distinguishes thousands commas from decimal commas', () => {
    const onValue = vi.fn();
    render(<ControlledDecimal initial={0} onValue={onValue} />);
    const input = screen.getByLabelText<HTMLInputElement>('Valor Factura');

    const cases: Array<[string, number]> = [
      ['$12,450.00', 12450],
      ['12,450', 12450],
      ['1,250,000', 1250000],
      ['12.450,75', 12450.75],
      ['1.250.000', 1250000],
      ['USD 850.25', 850.25],
      ['12,50', 12.5],
      ['0,500', 0.5],
    ];

    for (const [raw, expected] of cases) {
      fireEvent.change(input, { target: { value: raw } });
      expect(onValue).toHaveBeenLastCalledWith(expected);
    }

    const prevCalls = onValue.mock.calls.length;
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(onValue).toHaveBeenCalledTimes(prevCalls);
    expect(input.value).toBe('0,500');
  });
});
