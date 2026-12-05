import { describe, expect, it, vi } from 'vitest';
import { evaluateFiscalProposals } from './fiscal-advisor.js';

describe('evaluateFiscalProposals (Post-Classification HITL Specialist)', () => {
  it('returns empty array when no trade agreement, exemption, or BK/BIT applies', async () => {
    const advise = vi.fn();
    const proposals = await evaluateFiscalProposals({
      hsCode: '8471.30.00.00',
      productDescription: 'Laptop empresarial 14 pulgadas',
      originCountry: 'CN',
      countryCode: 'VE',
      adValoremRate: 15,
      ivaRate: 16,
      advise,
    });

    expect(proposals).toEqual([]);
    expect(advise).not.toHaveBeenCalled();
  });

  it('proposes preferential trade agreement as pending_broker_approval for MERCOSUR/ALADI origin', async () => {
    const proposals = await evaluateFiscalProposals({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro industrial de agua',
      originCountry: 'BR',
      countryCode: 'VE',
      adValoremRate: 14,
      ivaRate: 16,
    });

    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      kind: 'trade_agreement',
      referenceCode: 'MERCOSUR / ACE-59 (ALADI)',
      discountPercent: 100,
      potentialAdValoremPercent: 0,
      status: 'pending_broker_approval',
    });
    expect(proposals[0]?.requiredDocument).toContain('Certificado de Origen');
  });

  it('proposes active exemption decree (e.g. Decreto 5.197) as pending_broker_approval', async () => {
    const proposals = await evaluateFiscalProposals({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro industrial',
      originCountry: 'CN',
      countryCode: 'VE',
      adValoremRate: 14,
      ivaRate: 16,
      activeExemption: {
        programCode: 'EX-5197',
        title: 'Exoneración Bienes de Capital',
        decreeRef: 'Decreto N° 5.197',
        exemptAdValoremPct: 100,
        exemptVatPct: 100,
        requiredPermitCode: 'RL-9',
        validToDate: '2026-12-31',
      },
    });

    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      kind: 'exemption_decree',
      referenceCode: 'Decreto N° 5.197',
      potentialAdValoremPercent: 0,
      potentialVatPercent: 0,
      status: 'pending_broker_approval',
    });
    expect(proposals[0]?.requiredDocument).toContain('RL-9');
  });

  it('proposes BK/BIT benefit when isBK or isBIT is true without an activeExemption', async () => {
    const proposals = await evaluateFiscalProposals({
      hsCode: '8471.50.00.00',
      productDescription: 'Servidor rack',
      originCountry: 'US',
      countryCode: 'VE',
      adValoremRate: 10,
      ivaRate: 16,
      isBIT: true,
    });

    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      kind: 'bk_bit_benefit',
      referenceCode: 'BIT',
      status: 'pending_broker_approval',
    });
  });

  it('enriches proposals via bounded LLM advisor when injected and degrades gracefully on error', async () => {
    const advise = vi.fn().mockResolvedValue([
      {
        id: 'agreement-ve-CO-8421210000',
        rationale: 'Aplica AAP.AC N° 28 con 70% de preferencia si presenta Certificado de Origen vigente.',
        requiredDocument: 'Certificado de Origen ALADI / AAP.AC 28 visado',
      },
    ]);

    const enriched = await evaluateFiscalProposals({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro de agua',
      originCountry: 'CO',
      countryCode: 'VE',
      adValoremRate: 10,
      ivaRate: 16,
      advise,
    });
    expect(advise).toHaveBeenCalledTimes(1);
    expect(enriched[0]?.requiredDocument).toBe('Certificado de Origen ALADI / AAP.AC 28 visado');

    const failingAdvise = vi.fn().mockRejectedValue(new Error('timeout'));
    const fallback = await evaluateFiscalProposals({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro de agua',
      originCountry: 'CO',
      countryCode: 'VE',
      adValoremRate: 10,
      ivaRate: 16,
      advise: failingAdvise,
    });
    expect(fallback).toHaveLength(1);
    expect(fallback[0]?.kind).toBe('trade_agreement');
  });

  it('maps US and MX destinations to us-htsus and mx-tigie for USMCA / T-MEC proposals', async () => {
    const usProposals = await evaluateFiscalProposals({
      hsCode: '8471.30.00.00',
      productDescription: 'Industrial laptop',
      originCountry: 'MX',
      countryCode: 'US',
      adValoremRate: 5,
      ivaRate: 0,
    });
    expect(usProposals).toHaveLength(1);
    expect(usProposals[0]).toMatchObject({
      kind: 'trade_agreement',
      referenceCode: 'USMCA (Column 1 Special)',
      potentialAdValoremPercent: 0,
    });

    const mxProposals = await evaluateFiscalProposals({
      hsCode: '8471.30.00.00',
      productDescription: 'Industrial laptop',
      originCountry: 'US',
      countryCode: 'MX',
      adValoremRate: 15,
      ivaRate: 16,
    });
    expect(mxProposals).toHaveLength(1);
    expect(mxProposals[0]).toMatchObject({
      kind: 'trade_agreement',
      referenceCode: 'T-MEC (USMCA)',
      potentialAdValoremPercent: 0,
    });
  });

  it('converts exemption shares (exemptAdValoremPct / exemptVatPct) into resulting tax rates', async () => {
    const proposals = await evaluateFiscalProposals({
      hsCode: '8421.21.00.00',
      productDescription: 'Filtro industrial',
      originCountry: 'CN',
      countryCode: 'VE',
      adValoremRate: 20,
      ivaRate: 16,
      activeExemption: {
        programCode: 'EX-5197',
        title: 'Exoneración Parcial',
        decreeRef: 'Decreto N° 5.197',
        exemptAdValoremPct: 90,
        exemptVatPct: 50,
      },
    });

    expect(proposals[0]).toMatchObject({
      kind: 'exemption_decree',
      potentialAdValoremPercent: 2,
      potentialVatPercent: 8,
    });
  });
});
