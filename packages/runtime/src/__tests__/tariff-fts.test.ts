import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn<(...args: unknown[]) => Promise<unknown[]>>(),
  findMany: vi.fn<(...args: unknown[]) => Promise<unknown[]>>(),
}));

vi.mock('@tariffos/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tariffos/database')>();
  return {
    ...actual,
    prisma: {
      $queryRaw: mocks.queryRaw,
      nationalTariff: { findMany: mocks.findMany },
    },
  };
});

import {
  buildSpanishOrTsQuery,
  extractHsPrefixHint,
  extractSearchTerms,
  searchTariffCandidatesFts,
} from '../prisma-ports/tariff-fts.js';
import { allowsChapter98 } from '../prisma-ports/tariff-fts-terms.js';

describe('extractSearchTerms and buildSpanishOrTsQuery', () => {
  it('strips accents, punctuation, stopwords, and measurement noise words', () => {
    const terms = extractSearchTerms(
      'Computadora portátil MacBook Pro 14" peso 1.6 kg, sin sintonizador de TV!',
    );
    expect(terms).toContain('computadora');
    expect(terms).toContain('portatil');
    expect(terms).toContain('sintonizador');
    expect(terms).not.toContain('peso');
    expect(terms).not.toContain('kg');
    expect(terms).not.toContain('sin');
    expect(terms).not.toContain('de');

    const tsQuery = buildSpanishOrTsQuery(
      'Computadora portátil MacBook Pro 14" (aluminio), sin sintonizador de TV!',
    );
    expect(tsQuery).not.toBeNull();
    expect(tsQuery).not.toMatch(/[("!'&:]/);
    expect(tsQuery?.split(' | ')).toContain('portatil');
  });

  it('returns null when no searchable words remain', () => {
    expect(buildSpanishOrTsQuery('de la el peso kg cm !@#')).toBeNull();
  });

  it('treats Object prototype property names as ordinary search terms', () => {
    const terms = extractSearchTerms('constructor toString valueOf hasOwnProperty pump');
    expect(terms).toContain('constructor');
    expect(terms).toContain('tostring');
    expect(terms).toContain('valueof');
    expect(terms).toContain('hasownproperty');
    expect(terms).toContain('bomba');
  });
});

describe('extractHsPrefixHint', () => {
  it('extracts dotted or compact HS prefixes of 4 to 10 digits', () => {
    expect(extractHsPrefixHint('Verificar partida 8471.30.90.90 laptop')).toBe('8471309090');
    expect(extractHsPrefixHint('Partida 9102 reloj')).toBe('9102');
    expect(extractHsPrefixHint('MacBook Pro 14 pulgadas')).toBeNull();
    expect(extractHsPrefixHint('APPLE WATCH (VENDOR HS: 9102.12.00)')).toBeNull();
    expect(extractHsPrefixHint('SMARTPHONE 5G (PROFORMA HS: 8517.12.00)')).toBeNull();
    expect(extractHsPrefixHint('OIL FILTER (SUPPLIER HS: 8421.99.00)')).toBeNull();
    expect(extractHsPrefixHint('OIL FILTER (SUPPLIER HS CODE: 8421.99.00)')).toBeNull();
    expect(extractHsPrefixHint('APPLE WATCH (VENDOR HS CODE 9102.12.00)')).toBeNull();
    expect(extractHsPrefixHint('PROFORMA CODIGO HS: 8517.12.00')).toBeNull();
    expect(extractHsPrefixHint('HS CODE 8471.30.90.90 laptop')).toBe('8471309090');
  });

  it('expands common English commercial invoice terms into Spanish tariff terms', () => {
    const tireTerms = extractSearchTerms('NEW RADIAL CAR TIRE 205/55R16 PASSENGER');
    expect(tireTerms).toContain('neumatico');
    expect(tireTerms).toContain('automovil');

    const watchTerms = extractSearchTerms('APPLE WATCH SERIES 9 SMARTWATCH');
    expect(watchTerms).toContain('reloj');
  });

  it('expands polymer acronyms and electronics commercial terms into official SA terms', () => {
    expect(extractSearchTerms('Resina de polietileno PEBD LDPE')).toEqual(
      expect.arrayContaining(['polietileno', 'densidad']),
    );
    expect(extractSearchTerms('Resina PEAD HDPE alta densidad')).toEqual(
      expect.arrayContaining(['polietileno', 'densidad']),
    );
    expect(extractSearchTerms('Tubo de PVC y envase PET')).toEqual(
      expect.arrayContaining(['policloruro', 'vinilo', 'politereftalato', 'etileno']),
    );
    expect(extractSearchTerms('Laptop notebook webcam SSD')).toEqual(
      expect.arrayContaining(['portatil', 'datos', 'camara', 'digital', 'almacenamiento', 'semiconductor']),
    );
    expect(extractSearchTerms('Inversor solar MPPT router UPS')).toEqual(
      expect.arrayContaining(['convertidor', 'estatico', 'enrutador', 'telecomunicacion', 'alimentacion', 'ininterrumpida']),
    );
  });
});

describe('searchTariffCandidatesFts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('expands tree-aggregated grp6 hits into 10-digit leaves with full ancestry and diversity cap', async () => {
    mocks.queryRaw.mockResolvedValueOnce([
      { grp6: '847130', distinct_terms: 2, node_matches: 5 },
      { grp6: '851714', distinct_terms: 2, node_matches: 4 },
    ]);

    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '8471309090', description: 'Las demás', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8471309010', description: 'Provistas de sintonizador de señal de televisión', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517143110', description: 'Provistos de sintonizador de señal de televisión', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517143190', description: 'Los demás', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517143210', description: 'Provistos de sintonizador de señal de televisión', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517143290', description: 'Los demás', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517143910', description: 'Provistos de sintonizador de señal de televisión', adValorem: 16, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([
        { hsCode: '8471', description: 'MÁQUINAS AUTOMÁTICAS PARA TRATAMIENTO DE DATOS' },
        { hsCode: '847130', description: 'Máquinas automáticas para tratamiento de datos, portátiles, peso <= 10 kg' },
        { hsCode: '84713090', description: 'Las demás:' },
        { hsCode: '8517', description: 'TELÉFONOS' },
        { hsCode: '851714', description: 'Los demás teléfonos celulares:' },
      ]);

    const results = await searchTariffCandidatesFts('VE', 'Computadora portátil sin sintonizador TV');

    const group8471 = results.filter((r) => r.hsCode.startsWith('847130'));
    const group8517 = results.filter((r) => r.hsCode.startsWith('851714'));
    expect(group8471).toHaveLength(2);
    expect(group8517).toHaveLength(4);
    expect(group8471[0]?.description).toContain('MÁQUINAS AUTOMÁTICAS PARA TRATAMIENTO DE DATOS');
    expect(group8471[0]?.description).toContain('portátiles');
    expect(group8471[0]?.score).toBeGreaterThan(0);
    expect(group8471[0]?.score).toBeLessThanOrEqual(0.84);
  });

  it('assigns 0.95 score when query carries an exact 10-digit HS hint', async () => {
    mocks.queryRaw.mockResolvedValueOnce([]);
    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '8471309090', description: 'Las demás', adValorem: 16, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([
        { hsCode: '8471', description: 'MÁQUINAS AUTOMÁTICAS PARA TRATAMIENTO DE DATOS' },
      ]);

    const results = await searchTariffCandidatesFts('VE', 'Confirmar partida 8471.30.90.90');
    expect(results).toHaveLength(1);
    expect(results[0]?.hsCode).toBe('8471309090');
    expect(results[0]?.score).toBe(0.95);
  });

  it('balances leaves across top grp6 prefixes so an earlier group does not starve 851713', async () => {
    mocks.queryRaw.mockResolvedValueOnce([
      { grp6: '851714', distinct_terms: 2, node_matches: 6 },
      { grp6: '851713', distinct_terms: 2, node_matches: 2 },
    ]);

    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '8517130000', description: 'Teléfonos inteligentes 16BIT', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8517141000', description: 'De radiotelefonía, analógicos', adValorem: 12, iva: 16, legalNotes: null },
        { hsCode: '8517149000', description: 'Los demás', adValorem: 16, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([
        { hsCode: '8517', description: 'TELÉFONOS' },
        { hsCode: '85171', description: 'Teléfonos, incluidos los teléfonos inteligentes y demás celulares' },
      ]);

    const results = await searchTariffCandidatesFts('VE', 'Teléfono celular inteligente smartphone 5G');
    expect(results.some((r) => r.hsCode === '8517130000')).toBe(true);
    expect(results[0]?.hsCode).toBe('8517130000');
  });

  it('ranks an exact HS hint candidate ahead of candidates with more direct term hits', async () => {
    mocks.queryRaw.mockResolvedValueOnce([
      { grp6: '847130', distinct_terms: 2, node_matches: 4 },
    ]);

    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '8471301910', description: 'Computadora portátil aluminio', adValorem: 16, iva: 16, legalNotes: null },
        { hsCode: '8471309090', description: 'Las demás', adValorem: 16, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([
        { hsCode: '8471', description: 'MÁQUINAS AUTOMÁTICAS PARA TRATAMIENTO DE DATOS' },
        { hsCode: '847130', description: 'Portátiles' },
      ]);

    const results = await searchTariffCandidatesFts('VE', 'Confirmar partida 8471.30.90.90 computadora portatil aluminio');
    expect(results[0]?.hsCode).toBe('8471309090');
    expect(results[0]?.score).toBe(0.95);
  });

  it('omits isActive filter on ancestor lookup so non-declarable 4-9 digit grouping nodes compose hierarchy', async () => {
    mocks.queryRaw.mockResolvedValueOnce([{ grp6: '847130', distinct_terms: 1, node_matches: 2 }]);
    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '8471301990', description: 'Las demás', adValorem: 16, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([
        { hsCode: '8471301', description: 'De peso inferior o igual a 3,5 kg, con teclado físico' },
        { hsCode: '84713019', description: 'Las demás' },
      ]);

    const results = await searchTariffCandidatesFts('VE', 'Computadora portátil');
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    const ancestorCall = mocks.findMany.mock.calls[1]?.[0] as { where?: Record<string, unknown> };
    expect(ancestorCall?.where).toEqual({
      countryCode: 'VE',
      hsCode: { in: expect.arrayContaining(['8471301', '84713019']) },
    });
    expect(results[0]?.description).toContain('con teclado físico');
  });

  it('excludes Chapter 98 for commercial FTS queries while allowing explicit special-regime queries', async () => {
    mocks.queryRaw.mockResolvedValue([{ grp6: '390110', distinct_terms: 1, node_matches: 2 }]);
    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '3901101000', description: 'Polietileno de densidad inferior a 0,94', adValorem: 12, iva: 16, legalNotes: null },
      ])
      .mockResolvedValueOnce([]);

    await searchTariffCandidatesFts('VE', 'resina polietileno pebd');
    const commercialSql = JSON.stringify(mocks.queryRaw.mock.calls[0]?.[0]);
    expect(commercialSql).toContain(`NOT LIKE '98%'`);
    const commercialFindWhere = (
      mocks.findMany.mock.calls[0]?.[0] as { where?: Record<string, unknown> } | undefined
    )?.where;
    expect(commercialFindWhere).toMatchObject({ NOT: { hsCode: { startsWith: '98' } } });

    vi.clearAllMocks();
    mocks.queryRaw.mockResolvedValue([{ grp6: '980100', distinct_terms: 1, node_matches: 1 }]);
    mocks.findMany
      .mockResolvedValueOnce([
        { hsCode: '9801001000', description: 'Equipaje diplomático', adValorem: 0, iva: 0, legalNotes: null },
      ])
      .mockResolvedValueOnce([]);

    await searchTariffCandidatesFts('VE', 'equipaje diplomatico');
    const specialSql = JSON.stringify(mocks.queryRaw.mock.calls[0]?.[0]);
    expect(specialSql).not.toContain(`NOT LIKE '98%'`);
    const specialFindWhere = (
      mocks.findMany.mock.calls[0]?.[0] as { where?: Record<string, unknown> } | undefined
    )?.where;
    expect(specialFindWhere?.NOT).toBeUndefined();
  });

  it('allows Chapter 98 on 6-10 digit/dotted codes and plurals while rejecting commercial 9800 models and vendor traps', () => {
    expect(allowsChapter98('9801001000')).toBe(true);
    expect(allowsChapter98('98.01')).toBe(true);
    expect(allowsChapter98('9801.00.00')).toBe(true);
    expect(allowsChapter98('Clasificar 9801.00.10.00')).toBe(true);
    expect(allowsChapter98('Capítulo 98 donación')).toBe(true);
    expect(allowsChapter98('menajes y equipajes diplomáticos')).toBe(true);
    expect(allowsChapter98('regímenes especiales')).toBe(true);
    expect(allowsChapter98('partida 9801')).toBe(true);

    expect(allowsChapter98('HP OfficeJet 9800')).toBe(false);
    expect(allowsChapter98('Samsung 9800 Pro')).toBe(false);
    expect(allowsChapter98('GeForce 9800 GT')).toBe(false);
    expect(allowsChapter98('PERNO ACERO (VENDOR HS: 9801.00.00)')).toBe(false);
  });
});
