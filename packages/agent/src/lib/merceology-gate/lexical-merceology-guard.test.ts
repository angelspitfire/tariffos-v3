import { describe, expect, it } from 'vitest';
import { SufficiencyVerdictSchema } from './merceology-gate.schema.js';
import { evaluateLexicalMerceologyGuard } from './lexical-merceology-guard.js';

describe('evaluateLexicalMerceologyGuard', () => {
  it('blocks opaque alphanumeric part numbers without physical noun (TRAP-01)', () => {
    const verdict = evaluateLexicalMerceologyGuard('ASSY PN 4491-B20 REV.C 12X40MM OEM');
    expect(verdict).not.toBeNull();
    expect(() => SufficiencyVerdictSchema.parse(verdict)).not.toThrow();
    expect(verdict?.status).toBe('NEEDS_MERCEOLOGY_HITL');
    expect(verdict?.blockingReason).toBe('OPAQUE_PART_NUMBER_ONLY');
    expect(verdict?.safeLockedPrefix).toBeNull();
    expect(verdict?.missingAxes).toContain('IDENTITY_WHAT_IS_IT');
    expect(verdict?.requestDatasheetUpload).toBe(true);
  });

  it('blocks prohibited generic customs descriptions without specific product identity (TRAP-02)', () => {
    const verdict = evaluateLexicalMerceologyGuard('Industrial Spare Parts for Bottling Factory Line');
    expect(verdict).not.toBeNull();
    expect(verdict?.blockingReason).toBe('PROHIBITED_GENERIC_TERM');
    expect(verdict?.safeLockedPrefix).toBeNull();
    expect(verdict?.missingAxes).toContain('IDENTITY_WHAT_IS_IT');

    const spanishGeneric = evaluateLexicalMerceologyGuard('Repuestos varios y accesorios para planta');
    expect(spanishGeneric?.blockingReason).toBe('PROHIBITED_GENERIC_TERM');
  });

  it('blocks heterogeneous kits / assortments without itemized breakdown (TRAP-03, TRAP-10, TRAP-11)', () => {
    const sealKit = evaluateLexicalMerceologyGuard('P/N 7781-X SEAL KIT');
    expect(sealKit?.blockingReason).toBe('SET_OR_ASSORTMENT_MISSING_BREAKDOWN');
    expect(sealKit?.safeLockedPrefix).toBeNull();
    expect(sealKit?.missingAxes).toContain('MATERIAL_COMPOSITION');

    const welcomeKit = evaluateLexicalMerceologyGuard(
      'Kit de bienvenida corporativo en caja impresa: termo, cuaderno, bolígrafo y memoria USB',
    );
    expect(welcomeKit?.blockingReason).toBe('SET_OR_ASSORTMENT_MISSING_BREAKDOWN');
    expect(welcomeKit?.safeLockedPrefix).toBeNull();

    const maintKit = evaluateLexicalMerceologyGuard(
      'Compressor 2000h Preventive Maintenance Kit (oil filter, air filter, V-belt, synthetic oil 5L, o-rings)',
    );
    expect(maintKit?.blockingReason).toBe('SET_OR_ASSORTMENT_MISSING_BREAKDOWN');
    expect(maintKit?.safeLockedPrefix).toBeNull();
  });

  it('allows well-described commercial products to pass without false positives', () => {
    expect(
      evaluateLexicalMerceologyGuard('Laptop portátil HP ProBook 14 pulgadas SSD 512GB 16GB RAM'),
    ).toBeNull();
    expect(
      evaluateLexicalMerceologyGuard('Tornillos cabeza hexagonal de acero inoxidable AISI 304 M10x50'),
    ).toBeNull();
    expect(
      evaluateLexicalMerceologyGuard('Motor eléctrico de corriente alterna trifásico 5 kW 220V'),
    ).toBeNull();
    expect(
      evaluateLexicalMerceologyGuard('Bomba centrífuga eléctrica para agua limpia 2 HP 220V'),
    ).toBeNull();
  });
});
