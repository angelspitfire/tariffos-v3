const MAX_QUERY_TERMS = 12;
const MAX_FTS_SCORE = 0.84;
const EXACT_HINT_SCORE = 0.95;
const MIN_FTS_SCORE = 0.15;
const BASE_FTS_SCORE = 0.35;
const DEFAULT_TERM_RATIO = 0.35;
const TERM_RATIO_WEIGHT = 0.35;
const MAX_NODE_BONUS = 0.2;
const NODE_MATCH_STEP = 0.03;
const DEFAULT_NODE_BONUS = 0.05;
const MAX_RANK_DECAY = 0.25;
const RANK_DECAY_STEP = 0.02;

export interface FtsGroupRow {
  grp6: string;
  distinct_terms: number;
  node_matches: number;
}

const STOP_AND_NOISE_WORDS = new Set([
  'sin', 'con', 'para', 'por', 'del', 'las', 'los', 'una', 'uno', 'unos', 'unas',
  'sobre', 'entre', 'que', 'como', 'desde', 'hasta', 'bajo', 'ante', 'tras',
  'peso', 'pulgadas', 'pulgada', 'cm', 'mm', 'kg', 'litros', 'litro', 'metros',
  'metro', 'unidad', 'unidades', 'nuevo', 'nueva', 'nuevos', 'usado', 'usada',
  'marca', 'modelo', 'color', 'tipo', 'serie', 'talla', 'tamano', 'medida',
  'supplier', 'vendor', 'proforma', 'new', 'with', 'for', 'the', 'and',
]);

const EN_TO_ES_TARIFF_TERMS: Record<string, string[]> = {
  tire: ['neumatico', 'caucho'],
  tires: ['neumatico', 'caucho'],
  car: ['automovil', 'turismo'],
  passenger: ['turismo', 'personas'],
  watch: ['reloj', 'pulsera'],
  smartwatch: ['reloj', 'pulsera'],
  smartphone: ['telefono', 'inteligente'],
  phone: ['telefono'],
  pump: ['bomba'],
  submersible: ['sumergible'],
  water: ['agua'],
  valve: ['valvula'],
  ball: ['esferica', 'bola'],
  bolt: ['perno'],
  bolts: ['perno'],
  nut: ['tuerca'],
  nuts: ['tuerca'],
  hex: ['hexagonal'],
  stainless: ['inoxidable'],
  steel: ['acero'],
  cotton: ['algodon'],
  pants: ['pantalon'],
  jeans: ['pantalon'],
  woven: ['tejido', 'plano'],
  filter: ['filtro', 'filtrar'],
  oil: ['lubricante', 'aceite'],
  engine: ['motor'],
  bearing: ['rodamiento'],
  hose: ['manguera'],
  screw: ['tornillo'],
  pebd: ['polietileno', 'densidad'],
  ldpe: ['polietileno', 'densidad'],
  pead: ['polietileno', 'densidad'],
  hdpe: ['polietileno', 'densidad'],
  pvc: ['policloruro', 'vinilo'],
  pet: ['politereftalato', 'etileno'],
  laptop: ['portatil', 'datos'],
  notebook: ['portatil', 'datos'],
  webcam: ['camara', 'digital'],
  inverter: ['convertidor', 'estatico'],
  inversor: ['convertidor', 'estatico'],
  mppt: ['convertidor', 'estatico'],
  router: ['enrutador', 'telecomunicacion'],
  ssd: ['almacenamiento', 'semiconductor'],
  ups: ['alimentacion', 'ininterrumpida'],
};

const SUPPLIER_HS_TRAP_REGEX =
  /\b(?:supplier|vendor|proforma|cliente|referencia|ref)(?:\s+(?:hs|code|c[oó]digo))*\s*[:#-]?\s*\d{4}(?:\.\d{2}(?:\.\d{2}(?:\.\d{2})?)?|\d{2,6})?/gi;

export function extractSearchTerms(query: string): string[] {
  const normalized = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.length < 3 || /^\d+$/.test(token) || STOP_AND_NOISE_WORDS.has(token)) continue;
    const mapped = Object.hasOwn(EN_TO_ES_TARIFF_TERMS, token)
      ? EN_TO_ES_TARIFF_TERMS[token]
      : undefined;
    if (mapped) {
      for (const esTerm of mapped) {
        seen.add(esTerm);
        if (seen.size >= MAX_QUERY_TERMS) break;
      }
    } else {
      seen.add(token);
    }
    if (seen.size >= MAX_QUERY_TERMS) break;
  }
  return Array.from(seen);
}

export function buildSpanishOrTsQuery(query: string): string | null {
  const terms = extractSearchTerms(query);
  return terms.length > 0 ? terms.join(' | ') : null;
}

export function extractHsPrefixHint(query: string): string | null {
  const cleaned = query.replace(SUPPLIER_HS_TRAP_REGEX, ' ');
  const match = cleaned.match(/\b(\d{4}(?:\.\d{2}(?:\.\d{2}(?:\.\d{2})?)?|\d{2,6})?)\b/);
  if (!match?.[1]) return null;
  const compact = match[1].replace(/\./g, '');
  return compact.length >= 4 && compact.length <= 10 ? compact : null;
}

export function countDirectTermHits(description: string, terms: string[]): number {
  if (terms.length === 0) return 0;
  const normalized = description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  let hits = 0;
  for (const term of terms) {
    if (normalized.includes(term)) hits += 1;
  }
  return hits;
}

export function collectAncestorPrefixes(codes: string[]): string[] {
  const prefixes = new Set<string>();
  for (const code of codes) {
    for (let len = 4; len < code.length; len += 1) {
      prefixes.add(code.slice(0, len));
    }
  }
  return Array.from(prefixes);
}

export function computeFtsScore(
  hsCode: string,
  hint: string | null,
  group: FtsGroupRow | undefined,
  totalTerms: number,
  rankIndex: number,
): number {
  if (hint && hint.length === 10 && hsCode === hint) return EXACT_HINT_SCORE;
  const termRatio = group && totalTerms > 0 ? group.distinct_terms / totalTerms : DEFAULT_TERM_RATIO;
  const nodeBonus = group ? Math.min(MAX_NODE_BONUS, group.node_matches * NODE_MATCH_STEP) : DEFAULT_NODE_BONUS;
  const decay = Math.min(MAX_RANK_DECAY, rankIndex * RANK_DECAY_STEP);
  const raw = BASE_FTS_SCORE + termRatio * TERM_RATIO_WEIGHT + nodeBonus - decay;
  return Number(Math.max(MIN_FTS_SCORE, Math.min(MAX_FTS_SCORE, raw)).toFixed(4));
}

const SPECIAL_REGIME_CH98_PATTERN =
  /\b(diplomatic\w*|menajes?|equipajes?|donacion(?:es)?|postal(?:es)?|courier|regimen(?:es)?\s+especial(?:es)?|capitulo\s+98)\b/i;
const CH98_CODE_PATTERN =
  /\b98\d{2}(?:\.\d{2}){1,3}\b|\b98\.\d{2}(?:\.\d{2}){0,3}\b|\b98\d{2}(?:\d{2}){1,3}\b|\b(?:partida|subpartida|hs|codigo|arancel)\s*[:#-]?\s*98\d{2}\b/i;

/** Allows Chapter 98 special-regime tariff rows only when the query explicitly requests them. */
export function allowsChapter98(query: string): boolean {
  const withoutTraps = query.replace(SUPPLIER_HS_TRAP_REGEX, ' ');
  const normalized = withoutTraps.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return SPECIAL_REGIME_CH98_PATTERN.test(normalized) || CH98_CODE_PATTERN.test(normalized);
}
