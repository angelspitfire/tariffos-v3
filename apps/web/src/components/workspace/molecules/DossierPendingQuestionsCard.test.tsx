// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DossierPendingQuestionsCard } from './DossierPendingQuestionsCard';

describe('DossierPendingQuestionsCard', () => {
  it('renders quick chips for origin / yes-no doubts, text inputs for open doubts, and submits answers in 1 click', async () => {
    const user = userEvent.setup();
    const onSubmitAnswers = vi.fn();

    render(
      <DossierPendingQuestionsCard
        questions={[
          'País de origen específico por confirmar',
          'Confirmar ausencia de chasis remolcable',
          'Potencia nominal en kW',
        ]}
        onSubmitAnswers={onSubmitAnswers}
      />,
    );

    // Submit button disabled until at least 1 answer is provided
    expect(screen.getByRole('button', { name: /Responder y actualizar dictamen/i })).toBeDisabled();

    // Quick chip for origin
    await user.click(screen.getByRole('button', { name: 'Estados Unidos' }));
    // Quick chip for confirmation
    await user.click(screen.getByRole('button', { name: 'Sí' }));
    // Free text for open spec
    await user.type(screen.getByLabelText(/Potencia nominal en kW/i), '75 kW');

    await user.click(screen.getByRole('button', { name: /Responder y actualizar dictamen/i }));

    expect(onSubmitAnswers).toHaveBeenCalledWith([
      { key: 'País de origen específico por confirmar', value: 'Estados Unidos' },
      { key: 'Confirmar ausencia de chasis remolcable', value: 'Sí' },
      { key: 'Potencia nominal en kW', value: '75 kW' },
    ]);
  });

  it('associates the custom answer textbox with its question for assistive technology', async () => {
    const user = userEvent.setup();
    const onSubmitAnswers = vi.fn();

    render(
      <DossierPendingQuestionsCard
        questions={['País de origen específico por confirmar']}
        onSubmitAnswers={onSubmitAnswers}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Otro' }));
    const customInput = screen.getByRole('textbox', {
      name: 'País de origen específico por confirmar',
    });
    expect(customInput).toBeInTheDocument();

    await user.type(customInput, 'Brasil');
    await user.click(screen.getByRole('button', { name: /Responder y actualizar dictamen/i }));

    expect(onSubmitAnswers).toHaveBeenCalledWith([
      { key: 'País de origen específico por confirmar', value: 'Brasil' },
    ]);
  });

  it('renders nothing when there are no pending questions', () => {
    const { container } = render(
      <DossierPendingQuestionsCard questions={[]} onSubmitAnswers={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
