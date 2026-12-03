// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InspectorClarifyingQuestions } from './InspectorClarifyingQuestions';

describe('InspectorClarifyingQuestions 1-click chips & re-classify CTA', () => {
  it('supports "Otro / especificar" custom input and triggers onReclassify when at least one answer is filled', async () => {
    const user = userEvent.setup();
    const onChangeAnswer = vi.fn();
    const onReclassify = vi.fn();

    const { rerender } = render(
      <InspectorClarifyingQuestions
        lineNumber={2}
        confidencePct={62}
        questions={[
          {
            id: 'dielectric',
            fieldKey: 'dielectric',
            inputType: 'select',
            question: '¿Tipo de dieléctrico?',
            options: ['Aceite (líquido)', 'Resina seca'],
          },
        ]}
        answers={{}}
        onChangeAnswer={onChangeAnswer}
        onReclassify={onReclassify}
      />,
    );

    // Re-classify button disabled until at least 1 answer is provided
    expect(screen.getByRole('button', { name: /Re-clasificar con respuestas/i })).toBeDisabled();

    // Open custom input via "Otro / especificar"
    await user.click(screen.getByRole('button', { name: /Otro \/ especificar/i }));
    const customInput = screen.getByPlaceholderText(/Especificar respuesta/i);
    await user.type(customInput, 'Gas SF6');
    expect(onChangeAnswer).toHaveBeenCalled();

    rerender(
      <InspectorClarifyingQuestions
        lineNumber={2}
        confidencePct={62}
        questions={[
          {
            id: 'dielectric',
            fieldKey: 'dielectric',
            inputType: 'select',
            question: '¿Tipo de dieléctrico?',
            options: ['Aceite (líquido)', 'Resina seca'],
          },
        ]}
        answers={{ dielectric: 'Gas SF6' }}
        onChangeAnswer={onChangeAnswer}
        onReclassify={onReclassify}
      />,
    );

    const reclassifyBtn = screen.getByRole('button', { name: /Re-clasificar con respuestas/i });
    expect(reclassifyBtn).toBeEnabled();
    await user.click(reclassifyBtn);
    expect(onReclassify).toHaveBeenCalledTimes(1);
  });
});
