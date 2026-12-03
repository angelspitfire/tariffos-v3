import { describe, expect, it } from 'vitest';
import {
  evaluateUnifiedMerceologyGate,
  toHitlClarifyingQuestion,
} from './unified-merceology-evaluator.js';

describe('unified-merceology-evaluator', () => {
  it('converts DiscriminatingQuestion into canonical HitlClarifyingQuestion without duplicate bridges', () => {
    const q = toHitlClarifyingQuestion({
      id: 'q-mat',
      axis: 'MATERIAL_COMPOSITION',
      question: '¿De qué material está hecho?',
      options: [
        { label: 'Acero inoxidable', narrowsToPrefixes: ['73'] },
        { label: 'Plástico PVC', narrowsToPrefixes: ['39'] },
      ],
      allowCustomTextOrDatasheet: true,
    });

    expect(q).toEqual({
      id: 'q-mat',
      fieldKey: 'MATERIAL_COMPOSITION',
      question: '¿De qué material está hecho?',
      inputType: 'select',
      options: ['Acero inoxidable', 'Plástico PVC'],
      critical: true,
    });
  });

  it('catches lexical traps first and also catches vague industrial motors uniformly', () => {
    const opaque = evaluateUnifiedMerceologyGate({ description: 'P/N 4491-B20' });
    expect(opaque.needsHitl).toBe(true);
    expect(opaque.blockingReason).toBe('OPAQUE_PART_NUMBER_ONLY');
    expect(opaque.questions.length).toBeGreaterThan(0);

    const motor = evaluateUnifiedMerceologyGate({ description: 'Motor eléctrico' });
    expect(motor.needsHitl).toBe(true);
    expect(motor.missingKeys.length).toBeGreaterThan(0);
    expect(motor.questions.length).toBeGreaterThan(0);

    const resolvedMotor = evaluateUnifiedMerceologyGate({
      description: 'Motor eléctrico',
      hitlAnswers: { especificaciones_tecnicas: '5 HP trifásico CA' },
    });
    expect(resolvedMotor.needsHitl).toBe(false);
  });

  it('preserves LOW_CONFIDENCE HITL in individual mode even when all critical attributes are present', () => {
    const res = evaluateUnifiedMerceologyGate({
      description:
        'Transformador eléctrico trifásico de acero inoxidable 100% cobre 50 kVA 220V para uso industrial terminado en caja',
      mode: 'individual',
      confidencePct: 55,
      confidenceThreshold: 80,
    });
    expect(res.needsHitl).toBe(true);
    expect(res.blockingReason).toBe('LOW_CONFIDENCE');
  });
});
