import type { NeedsMerceologyHitlVerdict } from './merceology-gate.schema.js';

const METAL_BASE_RE = /\b(?:acero|hierro|inoxidable|cobre|lat[oó]n|bronce|aluminio|titanio|n[ií]quel|zinc|steel|iron|copper|brass|aluminum|titanium)\b/i;
const POWER_RATING_RE = /\b\d+(?:[.,]\d+)?\s*(?:w|kw|mw|hp|cv)\b/i;
const RUBBER_SPECIFIC_RE = /\b(?:celular|alveolar|no\s+celular|maciz[oa]|ebonita|endurecid[oa]|vulcanizad[oa]\s+sin\s+endurecer|nbr|epdm|viton|fkm|silicone|tpe|elast[oó]mero\s+termopl[aá]stico)\b/i;
const PERCENT_RE = /\b\d{1,3}(?:[.,]\d+)?\s*%/;
const PUMP_PRINCIPLE_RE = /\b(?:centr[ií]fug[ao]|rotativ[ao]|alternativ[ao]|desplazamiento\s+positivo|pist[oó]n|diafragma|engranaje|tornillo|perist[aá]ltic[ao])\b/i;
const PHARMA_PRESENTATION_RE = /\b(?:principio\s+activo|api\b|materia\s+prima|granel\s+no\s+dosificad|dosificad[oa]|venta\s+al\s+por\s+menor|bl[ií]ster|c[aá]psulas?|comprimidos?|tabletas?|suspensi[oó]n\s+oral|inyectable|ampollas?)\b/i;
const SHEET_STRUCTURE_RE = /\b(?:compact[oa]|no\s+celular|maciz[oa]|alveolar|celular|acanalad[oa]|corrugad[oa]|multicapa)\b/i;
const BOOT_MATERIALS_RE = /\b(?:suela\s+de|corte\s+de|parte\s+superior\s+de|cuero|piel\s+natural|pvc|poliuretano|caucho)\b/i;

function makeSplitVerdict(
  safeLockedPrefix: string | null,
  candidateBranchesCount: number,
  missingAxes: NeedsMerceologyHitlVerdict['missingAxes'],
  question: NeedsMerceologyHitlVerdict['questions'][number],
  requestDatasheetUpload: boolean,
): NeedsMerceologyHitlVerdict {
  return {
    status: 'NEEDS_MERCEOLOGY_HITL',
    safeLockedPrefix,
    blockingReason: 'UNRESOLVED_TARIFF_BRANCH_SPLIT',
    candidateBranchesCount,
    missingAxes,
    questions: [question],
    requestDatasheetUpload,
  };
}

/**
 * Pure 0-token structural detector for mandatory WCO HS tariff bifurcations
 * where an essential discriminating attribute is explicitly missing.
 */
export function detectDeterministicBranchSplit(
  rawDescription: string,
): NeedsMerceologyHitlVerdict | null {
  const desc = rawDescription.trim();

  if (/\b(?:tornillos?|pernos?|tuercas?|arandelas?|bolts?|screws?|nuts?)\b/i.test(desc) && !METAL_BASE_RE.test(desc)) {
    return makeSplitVerdict(null, 4, ['MATERIAL_COMPOSITION', 'SPECIFIC_VS_GENERAL_PART'], {
      id: 'q-fastener-metal', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: 'Por Nota 2 Secc. XV los tornillos/pernos son partes de uso general y se clasifican por su metal base. ¿De qué metal están fabricados?',
      options: [
        { label: 'Hierro o acero (7318)', narrowsToPrefixes: ['7318'] },
        { label: 'Cobre o latón (7415)', narrowsToPrefixes: ['7415'] },
        { label: 'Aluminio (7616)', narrowsToPrefixes: ['7616'] },
        { label: 'Titanio (8108)', narrowsToPrefixes: ['8108'] },
      ],
    }, false);
  }

  if (/\bmotor(?:es)?\s+el[eé]ctric[oa]s?\b/i.test(desc) && /\b(?:corriente\s+alterna|ca\b|ac\b|trif[aá]sic|monof[aá]sic)/i.test(desc) && !POWER_RATING_RE.test(desc)) {
    return makeSplitVerdict(/trif[aá]sic/i.test(desc) ? '8501.5' : '8501', 3, ['TECHNICAL_THRESHOLD'], {
      id: 'q-motor-power', axis: 'TECHNICAL_THRESHOLD', allowCustomTextOrDatasheet: true,
      question: 'La subpartida de motores eléctricos en 8501 se divide por potencia nominal. ¿Cuál es la potencia en W o kW?',
      options: [
        { label: 'Hasta 750 W (8501.51)', narrowsToPrefixes: ['8501.51'] },
        { label: 'Superior a 750 W hasta 75 kW (8501.52)', narrowsToPrefixes: ['8501.52'] },
        { label: 'Superior a 75 kW (8501.53)', narrowsToPrefixes: ['8501.53'] },
      ],
    }, false);
  }

  if (/\b(?:empacadura|empaquetadura|junta|sello|gasket)\b/i.test(desc) && /\bcaucho\b/i.test(desc) && !RUBBER_SPECIFIC_RE.test(desc)) {
    return makeSplitVerdict(null, 4, ['MATERIAL_COMPOSITION', 'DEGREE_OF_PROCESSING'], {
      id: 'q-rubber-type', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: '¿Qué tipo exacto de caucho es la empacadura (vulcanizado no celular 4016.93, celular 4016.10, ebonita 4017 o TPE Cap. 39)?',
      options: [
        { label: 'Caucho vulcanizado sin endurecer, no celular (4016.93)', narrowsToPrefixes: ['4016.93'] },
        { label: 'Caucho celular (4016.10)', narrowsToPrefixes: ['4016.10'] },
        { label: 'Caucho endurecido / ebonita (4017)', narrowsToPrefixes: ['4017'] },
        { label: 'Elastómero termoplástico TPE (Cap. 39)', narrowsToPrefixes: ['3926'] },
      ],
    }, true);
  }

  if (/\b(?:tejido|tela|hilado|fabric)\b/i.test(desc) && /\bmezcla\b/i.test(desc) && !PERCENT_RE.test(desc)) {
    return makeSplitVerdict(null, 3, ['MATERIAL_COMPOSITION', 'DEGREE_OF_PROCESSING'], {
      id: 'q-textile-composition', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: 'Por Nota 2 Secc. XI se requiere el % exacto en peso de cada fibra y si el poliéster es filamento (Cap. 54) o fibra discontinua (Cap. 55).',
      options: [
        { label: 'Predomina algodón (>50% en peso)', narrowsToPrefixes: ['52'] },
        { label: 'Predomina poliéster filamento continuo (Cap. 54)', narrowsToPrefixes: ['54'] },
        { label: 'Predomina poliéster fibra discontinua (Cap. 55)', narrowsToPrefixes: ['55'] },
      ],
    }, true);
  }

  if (/\baleaci[oó]n\b/i.test(desc) && !PERCENT_RE.test(desc)) {
    return makeSplitVerdict(null, 3, ['MATERIAL_COMPOSITION'], {
      id: 'q-alloy-predominance', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: 'Por Nota 5 Secc. XV la aleación se clasifica según el metal que predomine en peso. ¿Cuál es la composición porcentual exacta?',
      options: [
        { label: 'Predomina cobre en peso (Cap. 74)', narrowsToPrefixes: ['74'] },
        { label: 'Predomina níquel en peso (Cap. 75)', narrowsToPrefixes: ['75'] },
        { label: 'Predomina zinc en peso (Cap. 79)', narrowsToPrefixes: ['79'] },
      ],
    }, true);
  }

  if (/\bsolvente\b/i.test(desc) && /\b(?:desengrasante|industrial|org[aá]nic[oa])\b/i.test(desc) && !PERCENT_RE.test(desc) && !/\b(?:cas\b|msds|acetona|tolueno|xileno|metanol|etanol|hexano)\b/i.test(desc)) {
    return makeSplitVerdict(null, 4, ['MATERIAL_COMPOSITION', 'IDENTITY_WHAT_IS_IT'], {
      id: 'q-solvent-msds', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: 'Los solventes desengrasantes requieren MSDS para distinguir petróleo ≥70% (2710), compuesto puro (Cap. 29), tensoactivo (3402) o mezcla orgánica (3814).',
      options: [
        { label: 'Adjuntar hoja de seguridad (MSDS / ficha química)', narrowsToPrefixes: [] },
        { label: 'Contiene ≥70% aceites de petróleo (2710)', narrowsToPrefixes: ['2710'] },
        { label: 'Mezcla orgánica compuesta sin tensoactivo (3814)', narrowsToPrefixes: ['3814'] },
      ],
    }, true);
  }

  if (/\bbomba\b/i.test(desc) && /\b(?:agua|l[ií]quido|trasiego)\b/i.test(desc) && !PUMP_PRINCIPLE_RE.test(desc)) {
    return makeSplitVerdict('8413', 3, ['PRINCIPAL_FUNCTION', 'TECHNICAL_THRESHOLD'], {
      id: 'q-pump-principle', axis: 'PRINCIPAL_FUNCTION', allowCustomTextOrDatasheet: true,
      question: 'La partida 8413 se bifurca a 6 dígitos según el principio operativo de la bomba. ¿Qué tipo de bomba es?',
      options: [
        { label: 'Centrífuga (8413.70)', narrowsToPrefixes: ['8413.70'] },
        { label: 'Volumétrica rotativa (8413.60)', narrowsToPrefixes: ['8413.60'] },
        { label: 'Volumétrica alternativa / pistón / diafragma (8413.50)', narrowsToPrefixes: ['8413.50'] },
      ],
    }, false);
  }

  if (/\b(?:amoxicilina|ampicilina|azitromicina|ibuprofeno|paracetamol|cefadroxilo)\b/i.test(desc) && !PHARMA_PRESENTATION_RE.test(desc)) {
    return makeSplitVerdict(null, 3, ['PRESENTATION_OR_PACKAGING', 'MATERIAL_COMPOSITION'], {
      id: 'q-pharma-presentation', axis: 'PRESENTATION_OR_PACKAGING', allowCustomTextOrDatasheet: true,
      question: '¿Se presenta como principio activo puro (2941), medicamento a granel sin dosificar (3003) o dosificado para venta al por menor (3004)?',
      options: [
        { label: 'Principio activo puro / materia prima API (2941)', narrowsToPrefixes: ['2941'] },
        { label: 'Mezcla a granel sin dosificar (3003)', narrowsToPrefixes: ['3003'] },
        { label: 'Dosificado / venta al por menor (3004)', narrowsToPrefixes: ['3004'] },
      ],
    }, true);
  }

  if (/\bl[aá]minas?\b/i.test(desc) && /\bpolicarbonato\b/i.test(desc) && !SHEET_STRUCTURE_RE.test(desc)) {
    return makeSplitVerdict(null, 2, ['DEGREE_OF_PROCESSING', 'MATERIAL_COMPOSITION'], {
      id: 'q-polycarbonate-structure', axis: 'DEGREE_OF_PROCESSING', allowCustomTextOrDatasheet: true,
      question: '¿Las láminas de policarbonato son compactas/no celulares (3920.61) o alveolares/celulares (3921.19)?',
      options: [
        { label: 'Compactas / sólidas no celulares (3920.61)', narrowsToPrefixes: ['3920.61'] },
        { label: 'Alveolares / celulares (3921.19)', narrowsToPrefixes: ['3921.19'] },
      ],
    }, false);
  }

  if (/\b(?:botas?|calzado|zapatos?)\s+de\s+seguridad\b/i.test(desc) && !BOOT_MATERIALS_RE.test(desc)) {
    return makeSplitVerdict('64', 4, ['MATERIAL_COMPOSITION', 'TECHNICAL_THRESHOLD'], {
      id: 'q-boot-materials', axis: 'MATERIAL_COMPOSITION', allowCustomTextOrDatasheet: true,
      question: 'El Cap. 64 exige el material de la suela, material del corte y si la puntera protectora es metálica o composite.',
      options: [
        { label: 'Suela caucho/plástico + corte cuero natural + puntera metálica (6403.40)', narrowsToPrefixes: ['6403.40'] },
        { label: 'Suela caucho/plástico + corte cuero natural + puntera composite (6403.91)', narrowsToPrefixes: ['6403.91'] },
        { label: 'Suela y corte de caucho o plástico impermeable (6401.10)', narrowsToPrefixes: ['6401.10'] },
      ],
    }, false);
  }

  return null;
}
