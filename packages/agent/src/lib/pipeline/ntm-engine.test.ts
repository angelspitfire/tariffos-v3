import { describe, expect, it, vi } from 'vitest';
import { evaluateNtmRequirements, hasConditionalNtmLanguage } from './ntm-engine.js';

describe('hasConditionalNtmLanguage', () => {
  it('detects conditional triggers in legal regime notes', () => {
    expect(hasConditionalNtmLanguage('RL-3 solo para uso humano; excepto uso industrial')).toBe(true);
    expect(hasConditionalNtmLanguage('Cuando se destine a consumo animal requiere INSAI')).toBe(true);
    expect(hasConditionalNtmLanguage('RL-5 (MPPS): Certificado Sanitario')).toBe(false);
  });
});

describe('evaluateNtmRequirements (Hybrid SQL + LLM NTM Engine)', () => {
  it('returns empty array with zero LLM calls when tariff has no permits and no OGA radar alert', async () => {
    const disambiguate = vi.fn();
    const result = await evaluateNtmRequirements({
      hsCode: '8471.30.00.00',
      productDescription: 'Laptop empresarial 14 pulgadas',
      originCountry: 'US',
      countryCode: 'VE',
      rawPermits: [],
      disambiguate,
    });

    expect(result).toEqual([]);
    expect(disambiguate).not.toHaveBeenCalled();
  });

  it('resolves unconditional SQL permits deterministically without invoking the LLM', async () => {
    const disambiguate = vi.fn();
    const result = await evaluateNtmRequirements({
      hsCode: '3004.90.29.00',
      productDescription: 'Tabletas de paracetamol 500mg',
      originCountry: 'IN',
      countryCode: 'VE',
      rawPermits: [
        'RL-5 (MPPS (Salud)): Certificado Sanitario del País de Origen',
        'RL-12 (MPPS (Salud)): Registro Sanitario',
      ],
      legalRegimeNote: 'RL-5, RL-12',
      disambiguate,
    });

    expect(disambiguate).not.toHaveBeenCalled();
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      code: 'RL-5',
      organism: 'MPPS (Salud)',
      mandatory: true,
      applicability: 'mandatory',
    });
    expect(result[0]?.preShipmentAction).toContain('MPPS');
  });

  it('marks RL-1/RL-2 as prohibited without invoking the LLM', async () => {
    const disambiguate = vi.fn();
    const result = await evaluateNtmRequirements({
      hsCode: '9302.00.00.00',
      productDescription: 'Revólver calibre 38',
      originCountry: 'US',
      countryCode: 'VE',
      rawPermits: ['RL-1 (Ministerio de Comercio Exterior): Importación o Exportación Prohibida'],
      prohibited: true,
      disambiguate,
    });

    expect(disambiguate).not.toHaveBeenCalled();
    expect(result[0]).toMatchObject({
      code: 'RL-1',
      mandatory: true,
      applicability: 'prohibited',
    });
  });

  it('invokes bounded LLM disambiguator when legalRegimeNote contains conditional language', async () => {
    const disambiguate = vi.fn().mockResolvedValue([
      {
        code: 'RL-3',
        applicability: 'conditional_exempt' as const,
        rationale: 'Producto de uso exclusivamente industrial; el RL-3 aplica solo para uso humano.',
        preShipmentAction: 'Declarar uso industrial en expediente para sustentar exención de RL-3.',
      },
    ]);

    const result = await evaluateNtmRequirements({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico grado industrial para limpieza de calderas en sacos de 25kg',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: ['RL-3 (MPPS (Salud)): Permiso Sanitario'],
      legalRegimeNote: 'RL-3 solo cuando se destine a uso humano o farmacéutico.',
      disambiguate,
    });

    expect(disambiguate).toHaveBeenCalledTimes(1);
    expect(result[0]).toMatchObject({
      code: 'RL-3',
      mandatory: false,
      applicability: 'conditional_exempt',
      rationale: expect.stringContaining('industrial'),
      preShipmentAction: expect.stringContaining('Declarar uso industrial'),
    });
  });

  it('adds verify_with_broker advisory when OGA radar flagged a domain with high confidence but SQL returned 0 permits', async () => {
    const result = await evaluateNtmRequirements({
      hsCode: '8517.62.90.00',
      productDescription: 'Router inalámbrico Wi-Fi 6 dual band',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: [],
      ogaHint: { domain: 'telecom_conatel', confidence: 0.91 },
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      code: 'OGA-CHECK',
      organism: 'CONATEL (Homologación Telecom)',
      mandatory: true,
      applicability: 'verify_with_broker',
    });
  });

  it('degrades gracefully to verify_with_broker if LLM disambiguator throws on conditional notes', async () => {
    const disambiguate = vi.fn().mockRejectedValue(new Error('LLM timeout'));
    const result = await evaluateNtmRequirements({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico en polvo',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: ['RL-3 (MPPS (Salud)): Permiso Sanitario'],
      legalRegimeNote: 'RL-3 excepto para uso industrial.',
      disambiguate,
    });

    expect(result[0]).toMatchObject({
      code: 'RL-3',
      mandatory: true,
      applicability: 'verify_with_broker',
    });
  });

  it('recognizes accented únicamente at start of note and full verb forms like si se destina', async () => {
    const disambiguate = vi.fn().mockResolvedValue([
      {
        code: 'RL-3',
        applicability: 'conditional_exempt',
        rationale: 'Uso industrial excluido.',
        preShipmentAction: 'Declarar uso industrial.',
      },
    ]);

    await evaluateNtmRequirements({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico industrial',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: ['RL-3 (MPPS (Salud)): Permiso Sanitario'],
      legalRegimeNote: 'Únicamente cuando sea para consumo humano.',
      disambiguate,
    });
    expect(disambiguate).toHaveBeenCalledTimes(1);

    await evaluateNtmRequirements({
      hsCode: '2918.14.00.00',
      productDescription: 'Ácido cítrico industrial',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: ['RL-3 (MPPS (Salud)): Permiso Sanitario'],
      legalRegimeNote: 'RL-3 si se destina a preparación farmacéutica',
      disambiguate,
    });
    expect(disambiguate).toHaveBeenCalledTimes(2);
  });

  it('selects OGA-CHECK assessment by code instead of assessed[0] and keeps fallbackItem when absent', async () => {
    const disambiguate = vi.fn().mockResolvedValue([
      {
        code: 'OTHER-CODE',
        applicability: 'conditional_exempt',
        rationale: 'Should be ignored.',
        preShipmentAction: 'Ignore.',
      },
      {
        code: 'OGA-CHECK',
        applicability: 'conditional_applies',
        rationale: 'Equipo Wi-Fi requiere homologación CONATEL.',
        preShipmentAction: 'Solicitar homologación CONATEL.',
      },
    ]);

    const matched = await evaluateNtmRequirements({
      hsCode: '8517.62.90.00',
      productDescription: 'Router Wi-Fi 6',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: [],
      ogaHint: { domain: 'telecom_conatel', confidence: 0.91 },
      disambiguate,
    });
    expect(matched[0]).toMatchObject({
      code: 'OGA-CHECK',
      applicability: 'conditional_applies',
      preShipmentAction: 'Solicitar homologación CONATEL.',
    });

    const disambiguateNoMatch = vi.fn().mockResolvedValue([
      {
        code: 'RL-3',
        applicability: 'conditional_exempt',
        rationale: 'Unrelated code.',
        preShipmentAction: 'Ignore.',
      },
    ]);
    const fallback = await evaluateNtmRequirements({
      hsCode: '8517.62.90.00',
      productDescription: 'Router Wi-Fi 6',
      originCountry: 'CN',
      countryCode: 'VE',
      rawPermits: [],
      ogaHint: { domain: 'telecom_conatel', confidence: 0.91 },
      disambiguate: disambiguateNoMatch,
    });
    expect(fallback[0]).toMatchObject({
      code: 'OGA-CHECK',
      applicability: 'verify_with_broker',
    });
  });
});
