import type { NeedsMerceologyHitlVerdict } from './merceology-gate.schema.js';

/** Noise / non-identifying tokens common in opaque part numbers. */
const OPAQUE_NOISE_TOKEN_RE =
  /^(?:assy|assembly|p\/?n|pn|sku|ref|item|rev\.?[a-z0-9]*|oem|odm|lot|qty|pcs|ea|set|ver\.?[a-z0-9]*|no\.?|num|part|model|mod|code|std|iso|din|ansi)$/i;

/** Alphanumeric code or dimension token (e.g. 4491-B20, 12X40MM, 7781-X). */
const CODE_OR_DIMENSION_TOKEN_RE =
  /^(?:[a-z]{0,4}\d+[a-z0-9._/-]*|\d+[a-z0-9._/-]*[a-z]+|\d+x\d+(?:x\d+)?(?:mm|cm|in|m)?)$/i;

/** Prohibited generic customs terms when not paired with a specific physical noun + material/spec. */
const PROHIBITED_GENERIC_RE =
  /\b(?:spare\s+parts?|replacement\s+parts?|general\s+merchandise|miscellaneous(?:\s+goods)?|various\s+(?:items|parts|goods)|samples?\b|accessories\b|repuestos?(?:\s+varios)?|partes?\s+y\s+piezas?|accesorios?\s+(?:varios|generales|para\b)|mercanc[ií]a\s+general|art[ií]culos?\s+varios|insumos?\s+varios)\b/i;

/** Concrete physical product nouns that override generic terms if explicitly named. */
const CONCRETE_PHYSICAL_NOUN_RE =
  /\b(?:laptop|computador[a]?|servidor|router|switch|tel[eé]fono|celular|impresora|monitor|televisor|motor|bomba|compresor|transformador|v[aá]lvula|rodamiento|cojinete|tornillo|perno|tuerca|arandela|cable|tuber[ií]a|tubo|l[aá]mina|plancha|barra|perfil|tejido|tela|camisa|pantal[oó]n|bota|zapato|calzado|neum[aá]tico|llanta|bater[ií]a|panel\s+solar|inversor|medicamento|amoxicilina|vacuna|resina|pol[ií]mero|aceite\s+lubricante|solvente|filtro\s+de\s+(?:aceite|aire|combustible)|empacadura|empaquetadura|junta|ret[eé]n|correa|engranaje|sensor|actuador|cilindro|pist[oó]n|freno|radiador|alternador)\b/i;

/** Kit / assortment / set patterns requiring itemized breakdown under WCO RGI 3(b). */
const SEAL_OR_GASKET_KIT_RE = /\b(?:seal\s+kit|gasket\s+kit|o-?ring\s+kit|kit\s+de\s+(?:sellos|empaques|empacaduras|juntas|o-?rings))\b/i;
const MATERIAL_MENTION_RE =
  /\b(?:caucho|nbr|viton|fkm|epdm|ptfe|tefl[oó]n|silicona|poliuretano|acero|cobre|aluminio|bronce|lat[oó]n|pl[aá]stico|policarbonato|pvc|polipropileno|polietileno|goma|rubber|steel|copper|brass|silicone|graphite|grafito)\b/i;
const HETEROGENEOUS_KIT_RE =
  /\b(?:kit\s+de\s+bienvenida|welcome\s+kit|preventive\s+maintenance\s+kit|maintenance\s+kit|service\s+kit|kit\s+de\s+mantenimiento(?:\s+preventivo)?|surtido\s+corporativo|gift\s+set|promotional\s+kit)\b/i;

function isOpaquePartNumberOnly(description: string): boolean {
  const tokens = description
    .trim()
    .split(/[\s,;()]+/)
    .map((t) => t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, ''))
    .filter(Boolean);

  if (tokens.length === 0) return true;
  const meaningfulWords = tokens.filter(
    (token) =>
      !OPAQUE_NOISE_TOKEN_RE.test(token) &&
      !CODE_OR_DIMENSION_TOKEN_RE.test(token) &&
      token.length >= 3,
  );
  return meaningfulWords.length === 0;
}

function buildOpaqueVerdict(): NeedsMerceologyHitlVerdict {
  return {
    status: 'NEEDS_MERCEOLOGY_HITL',
    safeLockedPrefix: null,
    blockingReason: 'OPAQUE_PART_NUMBER_ONLY',
    candidateBranchesCount: 0,
    missingAxes: ['IDENTITY_WHAT_IS_IT', 'MATERIAL_COMPOSITION', 'PRINCIPAL_FUNCTION'],
    questions: [
      {
        id: 'q-identity',
        axis: 'IDENTITY_WHAT_IS_IT',
        question:
          'La descripción solo contiene códigos de parte/SKU. ¿Qué producto físico es, de qué material está hecho y cuál es su función principal?',
        options: [
          { label: 'Adjuntar ficha técnica / catálogo del fabricante', narrowsToPrefixes: [] },
          { label: 'Describir producto, material y función en texto libre', narrowsToPrefixes: [] },
        ],
        allowCustomTextOrDatasheet: true,
      },
    ],
    requestDatasheetUpload: true,
  };
}

function buildGenericTermVerdict(): NeedsMerceologyHitlVerdict {
  return {
    status: 'NEEDS_MERCEOLOGY_HITL',
    safeLockedPrefix: null,
    blockingReason: 'PROHIBITED_GENERIC_TERM',
    candidateBranchesCount: 0,
    missingAxes: ['IDENTITY_WHAT_IS_IT', 'SPECIFIC_VS_GENERAL_PART', 'MATERIAL_COMPOSITION'],
    questions: [
      {
        id: 'q-generic-breakdown',
        axis: 'IDENTITY_WHAT_IS_IT',
        question:
          'Los términos genéricos ("repuestos", "spare parts", "accesorios") no son clasificables en aduana. ¿Qué pieza específica es y de qué material está fabricada?',
        options: [
          { label: 'Desglosar piezas individuales (packing list / factura detallada)', narrowsToPrefixes: [] },
          { label: 'Es una única pieza específica (indicar nombre técnico y material)', narrowsToPrefixes: [] },
        ],
        allowCustomTextOrDatasheet: true,
      },
    ],
    requestDatasheetUpload: true,
  };
}

function buildKitBreakdownVerdict(isSealKit: boolean): NeedsMerceologyHitlVerdict {
  return {
    status: 'NEEDS_MERCEOLOGY_HITL',
    safeLockedPrefix: null,
    blockingReason: 'SET_OR_ASSORTMENT_MISSING_BREAKDOWN',
    candidateBranchesCount: 0,
    missingAxes: isSealKit
      ? ['MATERIAL_COMPOSITION', 'PRESENTATION_OR_PACKAGING', 'SPECIFIC_VS_GENERAL_PART']
      : ['PRESENTATION_OR_PACKAGING', 'IDENTITY_WHAT_IS_IT', 'MATERIAL_COMPOSITION'],
    questions: [
      {
        id: 'q-kit-breakdown',
        axis: isSealKit ? 'MATERIAL_COMPOSITION' : 'PRESENTATION_OR_PACKAGING',
        question: isSealKit
          ? 'Un kit de sellos/empacaduras puede ir a 8484.90 (materiales distintos en sobre/envase), 4016 (caucho vulcanizado) o Cap. 39 (plástico). ¿De qué materiales exactos son las piezas y vienen en un único envase de juego?'
          : 'Este kit contiene artículos heterogéneos (RGI 3b). ¿Se clasifican individualmente con desglose de valor por componente o cumplen una única función inseparable?',
        options: isSealKit
          ? [
              { label: 'Juego de juntas de materiales distintos (ej. metal + caucho/PTFE)', narrowsToPrefixes: ['8484'] },
              { label: 'Todos los sellos son de caucho vulcanizado sin endurecer', narrowsToPrefixes: ['4016'] },
              { label: 'Todos los sellos son de plástico / PTFE / poliuretano', narrowsToPrefixes: ['3926'] },
            ]
          : [
              { label: 'Proveer desglose individual por componente y valor', narrowsToPrefixes: [] },
              { label: 'Adjuntar lista de empaque / ficha técnica del kit', narrowsToPrefixes: [] },
            ],
        allowCustomTextOrDatasheet: true,
      },
    ],
    requestDatasheetUpload: true,
  };
}

/**
 * Filter 1 (0 tokens, < 1 ms): deterministic lexical merceology pre-gate.
 * Runs AFTER tenant `ProductMaster` lookup so previously approved SKUs bypass it.
 * Returns `null` when the description passes to Filter 2 / tariff retrieval.
 */
export function evaluateLexicalMerceologyGuard(
  rawDescription: string,
): NeedsMerceologyHitlVerdict | null {
  const description = rawDescription.trim();
  if (!description || isOpaquePartNumberOnly(description)) {
    return buildOpaqueVerdict();
  }

  if (SEAL_OR_GASKET_KIT_RE.test(description) && !MATERIAL_MENTION_RE.test(description)) {
    return buildKitBreakdownVerdict(true);
  }

  if (HETEROGENEOUS_KIT_RE.test(description)) {
    return buildKitBreakdownVerdict(false);
  }

  if (PROHIBITED_GENERIC_RE.test(description) && !CONCRETE_PHYSICAL_NOUN_RE.test(description)) {
    return buildGenericTermVerdict();
  }

  return null;
}
