// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { A2UIQuestionnaireComponent } from '@tariffos/shared-types';
import { QuestionnaireCard } from './QuestionnaireCard';

const singleChipQuestion: A2UIQuestionnaireComponent = {
  type: 'questionnaire',
  id: 'q-single-chip',
  title: '¿Tipo de dieléctrico del transformador?',
  fields: [
    {
      id: 'dielectric',
      label: 'Selecciona el aislamiento principal',
      fieldType: 'select',
      options: ['Aceite (líquido)', 'Resina seca'],
    },
  ],
};

describe('QuestionnaireCard 1-click single-field chips', () => {
  it('submits immediately on 1 click when there is a single select field with <= 5 options', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<QuestionnaireCard component={singleChipQuestion} onSubmit={onSubmit} />);

    expect(screen.queryByRole('button', { name: /Continuar/i })).toBeNull();
    expect(screen.queryByText('0/1')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Aceite (líquido)' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ dielectric: 'Aceite (líquido)' });
  });

  it('reveals a custom text input when clicking "Otro / especificar" and submits the typed answer', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<QuestionnaireCard component={singleChipQuestion} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /Otro \/ especificar/i }));
    const input = screen.getByPlaceholderText(/Especificar respuesta/i);
    await user.type(input, 'Gas SF6{Enter}');

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ dielectric: 'Gas SF6' });
  });

  it('keeps multi-field selection and Continuar CTA when fields.length > 1', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    const multiField: A2UIQuestionnaireComponent = {
      type: 'questionnaire',
      id: 'q-multi',
      title: 'Datos del equipo',
      fields: [
        {
          id: 'phase',
          label: 'Fases',
          fieldType: 'select',
          options: ['Monofásico', 'Trifásico'],
        },
        {
          id: 'origin',
          label: 'País de origen',
          fieldType: 'text',
          placeholder: 'Ej. China',
        },
      ],
    };

    render(<QuestionnaireCard component={multiField} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Trifásico' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('1/2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    expect(onSubmit).toHaveBeenCalledWith({ phase: 'Trifásico' });
  });
  it("submits multi-field questionnaire with Ctrl/Cmd + Enter when at least one field is answered", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    const multiField: A2UIQuestionnaireComponent = {
      type: "questionnaire",
      id: "q-multi-kbd",
      title: "Datos técnicos",
      fields: [
        { id: "material", label: "Material", fieldType: "text" },
        { id: "power", label: "Potencia", fieldType: "text" },
      ],
    };

    render(<QuestionnaireCard component={multiField} onSubmit={onSubmit} />);
    const input = screen.getByLabelText("Material");
    await user.click(input);
    await user.type(input, "Acero inoxidable");
    await user.keyboard("{Control>}{Enter}{/Control}");

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ material: "Acero inoxidable" });
  });

  it('advances focus to the next empty field on plain Enter and prevents double-submit on SingleChipQuestionCard', async () => {
    const user = userEvent.setup();
    const onMultiSubmit = vi.fn();
    const multiField: A2UIQuestionnaireComponent = {
      type: 'questionnaire',
      id: 'q-enter-advance',
      title: 'Especificaciones faltantes',
      fields: [
        { id: 'material', label: 'Material', fieldType: 'text' },
        { id: 'power', label: 'Potencia', fieldType: 'text' },
      ],
    };

    const { rerender } = render(<QuestionnaireCard component={multiField} onSubmit={onMultiSubmit} />);
    const matInput = screen.getByLabelText('Material');
    const powInput = screen.getByLabelText('Potencia');

    await user.type(matInput, 'Aluminio{Enter}');
    expect(onMultiSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(powInput);

    await user.type(powInput, '5 kW{Enter}');
    expect(onMultiSubmit).toHaveBeenCalledTimes(1);
    expect(onMultiSubmit).toHaveBeenCalledWith({ material: 'Aluminio', power: '5 kW' });

    const onChipSubmit = vi.fn();
    rerender(<QuestionnaireCard component={singleChipQuestion} onSubmit={onChipSubmit} />);
    const chipBtn = screen.getByRole('button', { name: 'Aceite (líquido)' });
    await user.dblClick(chipBtn);
    expect(onChipSubmit).toHaveBeenCalledTimes(1);
  });

  it('advances focus to chip group button on plain Enter when next empty field is a short select', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const mixedFields: A2UIQuestionnaireComponent = {
      type: 'questionnaire',
      id: 'q-enter-chip-next',
      title: 'Datos mixtos',
      fields: [
        { id: 'material', label: 'Material', fieldType: 'text' },
        { id: 'phase', label: 'Fases', fieldType: 'select', options: ['Monofásico', 'Trifásico'] },
      ],
    };

    render(<QuestionnaireCard component={mixedFields} onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Material'), 'Cobre{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Monofásico' }));
  });
});
