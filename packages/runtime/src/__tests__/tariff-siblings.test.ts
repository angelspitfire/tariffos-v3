import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  nationalTariffFindMany: vi.fn(),
}));

vi.mock('@tariffos/database', () => ({
  prisma: {
    nationalTariff: { findMany: mocks.nationalTariffFindMany },
  },
  ancestryOf: (code: string, byCode: Map<string, string>) => {
    const out: string[] = [];
    for (let len = 1; len < code.length; len += 1) {
      const text = byCode.get(code.slice(0, len));
      if (text !== undefined) out.push(text);
    }
    return out;
  },
  composeDocument: (ancestry: string[], self: string) => [...ancestry, self].join(' › '),
}));

import { fetchSiblingSubheadings } from '../prisma-ports/tariff-siblings.js';

describe('fetchSiblingSubheadings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns [] without querying DB when prefixes are empty or too short', async () => {
    await expect(fetchSiblingSubheadings('VE', ['', '84'])).resolves.toEqual([]);
    expect(mocks.nationalTariffFindMany).not.toHaveBeenCalled();
  });

  it('expands 10-digit sibling leaves under unique 6-digit prefixes with hierarchical descriptions and BK/BIT/customsFee', async () => {
    mocks.nationalTariffFindMany
      .mockResolvedValueOnce([
        {
          hsCode: '8471301990',
          description: 'Las demás',
          adValorem: 16,
          iva: 16,
          legalNotes: null,
          customsFee: 1,
          isBK: false,
          isBIT: true,
        },
        {
          hsCode: '8471309090',
          description: 'Las demás',
          adValorem: 16,
          iva: 16,
          legalNotes: null,
          customsFee: 1,
          isBK: false,
          isBIT: true,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { hsCode: '8471', description: 'Máquinas automáticas para tratamiento de datos' },
        { hsCode: '847130', description: 'Portátiles, de peso inferior o igual a 10 kg' },
        { hsCode: '84713019', description: 'Las demás' },
        { hsCode: '84713090', description: 'Las demás' },
      ]);

    const siblings = await fetchSiblingSubheadings('VE', ['8471.30.90.90', '8471301990']);

    expect(siblings).toEqual([
      {
        hsCode: '8471.30.19.90',
        description:
          'Máquinas automáticas para tratamiento de datos › Portátiles, de peso inferior o igual a 10 kg › Las demás › Las demás',
        adValoremRate: 16,
        ivaRate: 16,
        unit: 'u',
        legalRegime: undefined,
        prohibited: false,
        permits: [],
        customsFeeRate: 1,
        isBK: false,
        isBIT: true,
      },
      {
        hsCode: '8471.30.90.90',
        description:
          'Máquinas automáticas para tratamiento de datos › Portátiles, de peso inferior o igual a 10 kg › Las demás › Las demás',
        adValoremRate: 16,
        ivaRate: 16,
        unit: 'u',
        legalRegime: undefined,
        prohibited: false,
        permits: [],
        customsFeeRate: 1,
        isBK: false,
        isBIT: true,
      },
    ]);
  });

  it('preserves primary prefix leaves even when earlier heading-wide rows fill the heading query limit', async () => {
    const earlierHeadingRows = Array.from({ length: 120 }, (_, i) => ({
      hsCode: `847110${String(i).padStart(4, '0')}`,
      description: `Earlier leaf ${i}`,
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    }));
    const primaryLeaf = {
      hsCode: '8471909090',
      description: 'Las demás unidades',
      adValorem: 16,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: true,
    };

    // Simulate separate queries: 1st = direct prefixes (847190), 2nd = heading-wide (8471, capped at 120), 3rd = ancestors.
    // On the unpatched combined query, the 1st call returns only earlierHeadingRows and the primary leaf is lost.
    mocks.nationalTariffFindMany
      .mockImplementationOnce(async (args?: { where?: { OR?: unknown[] } }) => {
        if (args?.where?.OR && args.where.OR.length === 1) {
          return [primaryLeaf];
        }
        return earlierHeadingRows;
      })
      .mockResolvedValueOnce(earlierHeadingRows)
      .mockResolvedValueOnce([
        { hsCode: '8471', description: 'Máquinas automáticas' },
        { hsCode: '847190', description: 'Las demás' },
      ]);

    const siblings = await fetchSiblingSubheadings('VE', ['8471.90.90.90']);
    expect(siblings.some((s) => s.hsCode === '8471.90.90.90')).toBe(true);
  });

  it('always retains residual .19/.90/.99 leaves when a primary 6-digit subheading exceeds 20 leaves', async () => {
    const specificLeaves = Array.from({ length: 24 }, (_, i) => ({
      hsCode: `8504401${String(i + 10).padStart(3, '0')}`,
      description: `Específico ${i + 1}`,
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    }));
    const residualLeaf = {
      hsCode: '8504409000',
      description: 'Los demás',
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    };

    mocks.nationalTariffFindMany
      .mockResolvedValueOnce([...specificLeaves, residualLeaf])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { hsCode: '8504', description: 'Transformadores eléctricos, convertidores estáticos' },
        { hsCode: '850440', description: 'Convertidores estáticos' },
      ]);

    const siblings = await fetchSiblingSubheadings('VE', ['8504.40.10.00']);
    expect(siblings).toHaveLength(20);
    expect(siblings.some((s) => s.hsCode === '8504.40.90.00')).toBe(true);
    expect(siblings[siblings.length - 1]?.hsCode).toBe('8504.40.90.00');
  });

  it('retains residuals for secondary prefixes and when maxResults < PRIMARY_SUB6_CAP', async () => {
    const primarySpecifics = Array.from({ length: 18 }, (_, i) => ({
      hsCode: `8501101${String(i + 10).padStart(3, '0')}`,
      description: `Motor spec ${i + 1}`,
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    }));
    const primaryResidual = {
      hsCode: '8501102900',
      description: 'Los demás, de corriente alterna',
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    };
    const secondarySpecifics = Array.from({ length: 12 }, (_, i) => ({
      hsCode: `8517141${String(i + 10).padStart(3, '0')}`,
      description: `Terminal spec ${i + 1}`,
      adValorem: 12,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    }));
    const secondaryResidual = {
      hsCode: '8517144900',
      description: 'Las demás',
      adValorem: 12,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    };

    mocks.nationalTariffFindMany
      .mockResolvedValueOnce([...primarySpecifics, primaryResidual, ...secondarySpecifics, secondaryResidual])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const capped = await fetchSiblingSubheadings('VE', ['8501.10.10.00', '8517.14.10.00'], 15);
    expect(capped).toHaveLength(15);
    expect(capped.some((s) => s.hsCode === '8501.10.29.00')).toBe(true);

    mocks.nationalTariffFindMany
      .mockResolvedValueOnce([...primarySpecifics.slice(0, 12), primaryResidual, ...secondarySpecifics, secondaryResidual])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const twoSubheadings = await fetchSiblingSubheadings('VE', ['8501.10.10.00', '8517.14.10.00'], 20);
    expect(twoSubheadings).toHaveLength(20);
    expect(twoSubheadings.some((s) => s.hsCode === '8517.14.49.00')).toBe(true);
  });

  it('reserves up to 6 distinct 6-digit heading siblings under topHeading4 even when directRows saturate maxResults', async () => {
    const mkRow = (hsCode: string, description: string) => ({
      hsCode,
      description,
      adValorem: 10,
      iva: 16,
      legalNotes: null,
      customsFee: 1,
      isBK: false,
      isBIT: false,
    });
    const primaryRows = Array.from({ length: 20 }, (_, i) =>
      mkRow(`8504401${String(i + 10).padStart(3, '0')}`, `Static ${i + 1}`),
    );
    const secondaryRows = Array.from({ length: 15 }, (_, i) =>
      mkRow(`8504501${String(i + 10).padStart(3, '0')}`, `Inductor ${i + 1}`),
    );
    const headingRows = [
      mkRow('8504100000', 'Balastos'),
      mkRow('8504100090', 'Balastos duplicate sub6'),
      mkRow('8504210000', 'Transformador <= 650 kVA'),
      mkRow('8504220000', 'Transformador 650-10000 kVA'),
      mkRow('8504230000', 'Transformador > 10000 kVA'),
      mkRow('8504310000', 'Transformador <= 1 kVA'),
      mkRow('8504320000', 'Transformador 1-16 kVA'),
      mkRow('8504330000', 'Transformador 16-500 kVA'),
    ];

    mocks.nationalTariffFindMany
      .mockResolvedValueOnce([...primaryRows, ...secondaryRows])
      .mockResolvedValueOnce(headingRows)
      .mockResolvedValueOnce([{ hsCode: '8504', description: 'Transformadores eléctricos' }]);

    const siblings = await fetchSiblingSubheadings('VE', ['8504.40.10.00', '8504.50.10.00'], 30);

    expect(siblings).toHaveLength(30);
    const distinctHeadingSub6 = new Set(
      siblings
        .map((s) => s.hsCode.replace(/\D/g, '').slice(0, 6))
        .filter((sub6) => sub6 !== '850440' && sub6 !== '850450'),
    );
    expect(distinctHeadingSub6.size).toBe(6);
    expect(siblings.some((s) => s.hsCode === '8504.21.00.00')).toBe(true);
    expect(siblings.some((s) => s.hsCode === '8504.32.00.00')).toBe(true);
  });
});
