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

  it('does NOT trigger HITL on well-specified offline queries like 5kW inverters or 5HP/5CV/750W motors', () => {
    expect(detectMissingCriticalInfo('Inversor solar híbrido 5 kW 48V MPPT').needsHitl).toBe(false);
    expect(detectMissingCriticalInfo('Motor eléctrico trifásico industrial 5 HP 220V 60Hz').needsHitl).toBe(false);
    expect(detectMissingCriticalInfo('Motor eléctrico 5 CV').needsHitl).toBe(false);
    expect(detectMissingCriticalInfo('Motor eléctrico 750 watts').needsHitl).toBe(false);
  });

  it('excludes combustion motors from electric HS 8501 fallback and requires power/voltage on weight-only electric motors', () => {
    const diesel = detectMissingCriticalInfo('Motor diésel 100 HP');
    expect(diesel.needsHitl).toBe(false);
    expect(diesel.tentativeProposal).toBeUndefined();

    const weightOnlyElectric = detectMissingCriticalInfo('Motor eléctrico 50 kg');
    expect(weightOnlyElectric.needsHitl).toBe(true);
    expect(weightOnlyElectric.tentativeProposal?.hsCode).toBe('8501.52.10.00');
  });
});
