import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrokerSignaturePad } from '../molecules/BrokerSignaturePad';
import { SignatureQuickModal } from '../organisms/SignatureQuickModal';

describe('SignatureQuickModal with BrokerSignaturePad', () => {
  it('renders signature canvas, upload button, and exports with fallback SVG when not drawn', async () => {
    const user = userEvent.setup();
    const onSaveAndExport = vi.fn<(payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void>();

    render(
      <SignatureQuickModal
        open
        defaultName="María González"
        defaultLicense="SENIAT-AA-1042"
        onClose={vi.fn<() => void>()}
        onSaveAndExport={onSaveAndExport}
      />,
    );

    expect(screen.getByLabelText(/Área de firma manuscrita/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Subir imagen/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar firma y exportar PDF/i }));
    expect(onSaveAndExport).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'María González',
        brokerLicense: 'SENIAT-AA-1042',
      }),
    );
  });

  it('hides placeholder on pointerdown and does not clear/rescale canvas after local strokes', () => {
    const clearRect = vi.fn();
    const drawImage = vi.fn();
    const beginPath = vi.fn();
    const moveTo = vi.fn();
    const lineTo = vi.fn();
    const stroke = vi.fn();
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({
        clearRect,
        drawImage,
        beginPath,
        moveTo,
        lineTo,
        stroke,
        strokeStyle: '#0f172a',
        lineWidth: 2.4,
        lineCap: 'round',
        lineJoin: 'round',
      } as unknown as CanvasRenderingContext2D);
    let strokeCounter = 0;
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockImplementation(() => `data:image/png;base64,stroke-${++strokeCounter}`);

    function ControlledPad() {
      const [val, setVal] = useState<string | undefined>(undefined);
      return <BrokerSignaturePad value={val} onChange={setVal} />;
    }

    try {
      render(<ControlledPad />);
      const canvas = screen.getByLabelText(/Área de firma manuscrita/i);
      expect(screen.getByText(/Dibuja aquí tu firma manuscrita/i)).toBeInTheDocument();

      // Clear count on initial mount with undefined value
      clearRect.mockClear();

      fireEvent.pointerDown(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
      expect(screen.queryByText(/Dibuja aquí tu firma manuscrita/i)).not.toBeInTheDocument();

      fireEvent.pointerMove(canvas, { clientX: 60, clientY: 40, pointerId: 1 });
      fireEvent.pointerUp(canvas, { clientX: 60, clientY: 40, pointerId: 1 });

      expect(clearRect).not.toHaveBeenCalled();
      expect(drawImage).not.toHaveBeenCalled();

      // Second stroke must also not clear/rescale prior strokes
      fireEvent.pointerDown(canvas, { clientX: 80, clientY: 30, pointerId: 1 });
      fireEvent.pointerMove(canvas, { clientX: 120, clientY: 50, pointerId: 1 });
      fireEvent.pointerUp(canvas, { clientX: 120, clientY: 50, pointerId: 1 });

      expect(clearRect).not.toHaveBeenCalled();
      expect(drawImage).not.toHaveBeenCalled();
    } finally {
      getContextSpy.mockRestore();
      toDataUrlSpy.mockRestore();
    }
  });

  it('clears lastLocalUrlRef when controlled value changes away so restoring the saved URL redraws', () => {
    const clearRect = vi.fn();
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({
        clearRect,
        drawImage: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        strokeStyle: '#0f172a',
        lineWidth: 2.4,
        lineCap: 'round',
        lineJoin: 'round',
      } as unknown as CanvasRenderingContext2D);
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,saved-stroke');

    const imgSrcs: string[] = [];
    const OriginalImage = globalThis.Image;
    globalThis.Image = class MockImage {
      onload: (() => void) | null = null;
      set src(val: string) {
        imgSrcs.push(val);
      }
    } as unknown as typeof Image;

    try {
      const { rerender } = render(
        <BrokerSignaturePad value={undefined} onChange={vi.fn()} />,
      );
      const canvas = screen.getByLabelText(/Área de firma manuscrita/i);

      fireEvent.pointerDown(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
      fireEvent.pointerMove(canvas, { clientX: 50, clientY: 30, pointerId: 1 });
      fireEvent.pointerUp(canvas, { clientX: 50, clientY: 30, pointerId: 1 });

      rerender(<BrokerSignaturePad value="data:image/png;base64,saved-stroke" onChange={vi.fn()} />);
      expect(imgSrcs).toHaveLength(0);

      rerender(<BrokerSignaturePad value="data:image/png;base64,discarded-upload" onChange={vi.fn()} />);
      expect(imgSrcs).toEqual(['data:image/png;base64,discarded-upload']);

      rerender(<BrokerSignaturePad value="data:image/png;base64,saved-stroke" onChange={vi.fn()} />);
      expect(imgSrcs).toEqual([
        'data:image/png;base64,discarded-upload',
        'data:image/png;base64,saved-stroke',
      ]);
    } finally {
      globalThis.Image = OriginalImage;
      getContextSpy.mockRestore();
      toDataUrlSpy.mockRestore();
    }
  });
});
