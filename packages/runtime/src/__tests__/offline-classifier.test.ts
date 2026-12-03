import { describe, expect, it } from 'vitest';
import { detectMissingCriticalInfo } from '../offline-classifier.js';

describe('offline-classifier unified merceology gate', () => {
  it('catches opaque part numbers and generic spare parts via the unified @tariffos/agent gate', () => {
    const opaque = detectMissingCriticalInfo('P/N 4491-B20');
    expect(opaque.needsHitl).toBe(true);
    expect(opaque.questions.length).toBeGreaterThan(0);

    const generic = detectMissingCriticalInfo('repuestos varios');
    expect(generic.needsHitl).toBe(true);
    expect(generic.questions.length).toBeGreaterThan(0);
  });

  it('keeps tentative motor proposal when an electric motor lacks power specs, and clears when answered', () => {
    const missing = detectMissingCriticalInfo('Motor eléctrico industrial');
    expect(missing.needsHitl).toBe(true);
    expect(missing.tentativeProposal?.hsCode).toBe('8501.52.10.00');
    expect(missing.questions.length).toBeGreaterThan(0);

    const answered = detectMissingCriticalInfo('Motor eléctrico industrial', {
      especificaciones_tecnicas: '5 HP CA trifásico',
    });
    expect(answered.needsHitl).toBe(false);
  });

  it('does NOT trigger HITL on well-specified offline queries like 5kW inverters or 5HP motors', () => {
    expect(detectMissingCriticalInfo('Inversor solar híbrido 5 kW 48V MPPT').needsHitl).toBe(false);
    expect(detectMissingCriticalInfo('Motor eléctrico trifásico industrial 5 HP 220V 60Hz').needsHitl).toBe(false);
  });
});
