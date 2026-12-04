export interface HeroSampleCase {
  readonly key: string;
  readonly prompt: string;
  readonly shortLabel: string;
  readonly expediente: string;
  readonly jurisdiction: string;
  readonly confidence: number;
  readonly merchandise: string;
  readonly hsCode: string;
  readonly hsDescription: string;
  readonly unitOfMeasure: string;
  readonly conditionLabel: string;
  readonly legalRegime: string;
  readonly badges: readonly string[];
  readonly taxes: readonly { label: string; value: string; pct: number }[];
  readonly hitlNote: string;
  readonly latency: string;
}

export const HERO_SAMPLE_CASES: readonly HeroSampleCase[] = [
  {
    key: 'bomba',
    prompt: 'Bomba sumergible acero inox 2HP 120 L/min',
    shortLabel: 'Bomba sumergible 2HP',
    expediente: 'EXP-2026-0842',
    jurisdiction: 'VE-SENIAT',
    confidence: 96,
    merchandise:
      'Bomba centrífuga sumergible trifásica 2 HP, cuerpo de acero inoxidable AISI 304, caudal 120 L/min, para pozo profundo.',
    hsCode: '8413.70.10.00',
    hsDescription: 'Las demás bombas centrífugas: electrobombas sumergibles.',
    unitOfMeasure: 'u (Unidad)',
    conditionLabel: 'BK · Ex.AEC 0A',
    legalRegime: 'RL 9 · COMEX',
    badges: ['RGI 1', 'RGI 6', 'Decreto 4.944 / 5.198'],
    taxes: [
      { label: 'AEC Base', value: '14%', pct: 70 },
      { label: 'IVA', value: '16%', pct: 80 },
      { label: 'Tasa Servicio', value: '1%', pct: 18 },
    ],
    hitlNote: '7/7 atributos verificados; AEC base 14% BK (0% con Ex.AEC 0A) y alerta RL 9 (COMEX).',
    latency: '2.4 s',
  },
  {
    key: 'laptop',
    prompt: 'Laptop Dell Latitude i7 16GB RAM SSD 512GB',
    shortLabel: 'Laptop Dell Latitude i7',
    expediente: 'EXP-2026-0915',
    jurisdiction: 'VE-SENIAT',
    confidence: 98,
    merchandise:
      'Computador portátil Dell Latitude, procesador Intel Core i7, 16 GB RAM, unidad SSD 512 GB, pantalla 14 pulgadas sin sintonizador TV.',
    hsCode: '8471.30.19.90',
    hsDescription:
      'Máquinas automáticas para tratamiento de datos, portátiles (≤ 10 kg), sin sintonizador de señal de TV.',
    unitOfMeasure: 'u (Unidad)',
    conditionLabel: 'BIT · Ex.AEC 0A',
    legalRegime: 'Sin restricción',
    badges: ['RGI 1', 'Nota Legal 6 Cap. 84', 'Decreto 4.944 / 5.198'],
    taxes: [
      { label: 'AEC Base', value: '16%', pct: 80 },
      { label: 'IVA', value: '16%', pct: 80 },
      { label: 'Tasa Servicio', value: '1%', pct: 18 },
    ],
    hitlNote: '6/6 atributos verificados; AEC base 16% BIT (0% con Ex.AEC 0A).',
    latency: '1.9 s',
  },
  {
    key: 'aceite',
    prompt: 'Aceite de oliva virgen extra en botella vidrio 1L',
    shortLabel: 'Aceite de oliva 1L',
    expediente: 'EXP-2026-0931',
    jurisdiction: 'VE-SENIAT',
    confidence: 95,
    merchandise:
      'Aceite de oliva virgen extra obtenido por presión en frío, acidez menor a 0,8%, envasado en botella de vidrio de 1 L.',
    hsCode: '1509.20.00.10',
    hsDescription: 'Aceite de oliva virgen extra en envases con capacidad inferior o igual a 5 L.',
    unitOfMeasure: 'kg (Kilogramo)',
    conditionLabel: 'Ordinario',
    legalRegime: 'RL 5, 12, 20 · SACS / SENCAMER',
    badges: ['RGI 1', 'RGI 6', 'Decreto 4.944 / 5.198'],
    taxes: [
      { label: 'Ad Valorem', value: '10%', pct: 50 },
      { label: 'IVA', value: '16%', pct: 80 },
      { label: 'Tasa Servicio', value: '1%', pct: 18 },
    ],
    hitlNote: '5/5 atributos verificados; exige RL 5 (origen), RL 12 (SACS) y RL 20 (SENCAMER).',
    latency: '2.1 s',
  },
] as const;

export interface HeroSampleMatch {
  readonly sample: HeroSampleCase;
  readonly isCustomQuery: boolean;
}

/** Match a user prompt against the 3 hero sample cases or flag it as a custom query. */
export function matchHeroSampleCase(prompt: string, autoIndex: number): HeroSampleMatch {
  const normalized = prompt.trim().toLowerCase();
  if (normalized.length === 0) {
    return {
      sample: HERO_SAMPLE_CASES[autoIndex] ?? HERO_SAMPLE_CASES[0]!,
      isCustomQuery: false,
    };
  }
  if (normalized.includes('laptop') || normalized.includes('dell')) {
    return { sample: HERO_SAMPLE_CASES[1]!, isCustomQuery: false };
  }
  if (normalized.includes('aceite') || normalized.includes('oliva')) {
    return { sample: HERO_SAMPLE_CASES[2]!, isCustomQuery: false };
  }
  const matchesPump =
    normalized.includes('bomba') ||
    normalized.includes('sumergible') ||
    normalized.includes('8413');
  return {
    sample: HERO_SAMPLE_CASES[0]!,
    isCustomQuery: !matchesPump,
  };
}
