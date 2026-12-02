import { getDefaultLandingCountry } from '@/lib/runtime-config';

export interface LandingFaqItem {
  readonly q: string;
  readonly a: string;
}

export interface LandingEditionConfig {
  readonly slug: 'global' | 've';
  readonly countryCode?: string;
  readonly hreflang: string;
  readonly canonicalPath: string;
  readonly editionLabel: string;
  readonly normativeBadge?: string;
  readonly heroHeading: string;
  readonly heroSubtitle: string;
  readonly demoHeading: string;
  readonly demoSubheading: string;
  readonly onboardingHref: string;
  readonly footerTag: string;
  readonly seoTitle: string;
  readonly seoDescription: string;
  readonly faqItems: readonly LandingFaqItem[];
}

export const GLOBAL_LANDING_CONFIG: LandingEditionConfig = {
  slug: 'global',
  hreflang: 'x-default',
  canonicalPath: '/',
  editionLabel: 'Global',
  normativeBadge: 'Sistema Armonizado OMA, RGI 1 a 6, Arquitectura Multi-Jurisdicción',
  heroHeading: 'Clasificación arancelaria auditable con respaldo RGI',
  heroSubtitle:
    'Valida fichas merceológicas con detección de vacíos técnicos, clasifica lotes Excel y emite dictámenes PDF firmables.',
  demoHeading: 'Validación normativa en minutos, paso a paso',
  demoSubheading: 'Diseñado para agentes de aduanas e importadores que exigen sustento técnico verificable',
  onboardingHref: '/onboarding?plan=pilot&cycle=monthly',
  footerTag: 'OMA, RGI 1 a 6',
  seoTitle: 'Haforis — Clasificación Arancelaria Auditable con IA y Respaldo RGI 1–6',
  seoDescription:
    'Automatiza la clasificación merceológica bajo reglas OMA RGI 1 a 6, valida controles OGA/PGA, liquida tributos CIF y emite dictámenes PDF con Trazabilidad Documental Versionada.',
  faqItems: [
    {
      q: '¿Quién asume la responsabilidad legal de la clasificación sugerida?',
      a: 'Haforis es una plataforma de soporte pericial y Trazabilidad Documental Versionada. Fundamenta cada dictamen con RGI 1 a 6 y Notas Legales oficiales, mientras el Agente de Aduanas revisa, valida y suscribe el dictamen final con su credencial.',
    },
    {
      q: '¿Cómo funciona la arquitectura multi-jurisdicción de Haforis?',
      a: 'El motor razona sobre el Sistema Armonizado (OMA) y cruza cada código contra el arancel nacional vigente del país configurado en tu espacio de trabajo (hoy operativo en vivo para Venezuela NCM 10 dígitos, con despliegue corporativo asistido para nuevas jurisdicciones).',
    },
    {
      q: '¿Qué pasa si una factura comercial o PDF escaneado no trae datos suficientes?',
      a: 'Haforis realiza extracción automática de PDFs con detección de vacíos técnicos: cuando faltan atributos críticos que dividen subpartidas, no inventa códigos; acota la partida y lista las preguntas exactas para el proveedor.',
    },
    {
      q: '¿Qué pasa con la confidencialidad de las facturas y clientes de mi agencia?',
      a: 'Tus facturas, valores CIF y catálogos SKU están aislados por organización mediante PostgreSQL Row-Level Security (RLS) y almacenamiento privado firmado. Nunca usamos documentos de clientes para entrenar modelos públicos.',
    },
    {
      q: '¿En qué se diferencia Haforis de un chat genérico con IA?',
      a: 'Un chat genérico improvisa códigos sin verificar. Haforis valida atributos merceológicos (HITL), verifica cada código dígito a dígito contra la base arancelaria oficial, calcula tributos de forma determinista y sella el dictamen con hash SHA-256.',
    },
    {
      q: '¿Cómo funciona el Piloto Operativo de $150 y la activación de planes?',
      a: 'El Piloto Operativo ($150 pago único) incluye 250 clasificaciones sin fecha de vencimiento, lotes Excel y dictámenes PDF, 100% acreditables a tu primer mes del Plan Agencia ($300/mes) dentro de los primeros 30 días, con facturación asistida en menos de 24 horas hábiles.',
    },
  ],
};

export const VE_LANDING_CONFIG: LandingEditionConfig = {
  slug: 've',
  countryCode: 'VE',
  hreflang: 'es-VE',
  canonicalPath: '/ve',
  editionLabel: 'Venezuela',
  normativeBadge:
    'Arancel NCM 10 Dígitos, Decreto 4.944 y Reforma 5.198 (VE-SENIAT)',
  heroHeading: 'Clasificación arancelaria auditable con respaldo RGI para Venezuela',
  heroSubtitle:
    'Automatiza la clasificación merceológica a 10 dígitos, valida Regímenes Legales (RL 1 al 21, COMEX y exoneraciones vigentes) y genera la sábana técnica auditable previa a SIDUNEA.',
  demoHeading: 'Validación normativa en minutos, antes de declarar en SIDUNEA',
  demoSubheading:
    'Evita retenciones en reconocimiento, multas ancladas al TCMMV (BCV) y discrepancias de Unidad Física, Ex.AEC o Regímenes Legales',
  onboardingHref: '/onboarding?plan=pilot&cycle=monthly&country=VE',
  footerTag: 'RGI 1 a 6, VE-SENIAT',
  seoTitle: 'Haforis Venezuela — Clasificación Arancelaria NCM 10 Dígitos (Decreto 4.944 / 5.198 y RGI)',
  seoDescription:
    'Clasificación merceológica auditable a 10 dígitos para agencias de aduanas e importadores en Venezuela. Valida RGI 1–6, Regímenes Legales 1–21, COMEX y Unidad Física antes de declarar en SIDUNEA.',
  faqItems: [
    {
      q: '¿Con qué versión del Arancel de Aduanas de Venezuela opera Haforis?',
      a: 'Operamos sobre los más de 12.000 códigos NCM nacionales a 10 dígitos del Decreto N° 4.944, su reforma en el Decreto N° 5.198 y demás modificaciones publicadas en Gaceta Oficial, validando alícuotas efectivas Ex.AEC, condición BK/BIT, Unidad Física oficial (Columna 7, Art. 37) y Regímenes Legales del 1 al 21.',
    },
    {
      q: '¿Valida decretos de exoneración vigentes y el requisito de Permiso COMEX?',
      a: 'Sí. Cuando una subpartida se encuentra listada en los decretos de exoneración vigentes (como el Decreto N° 5.197 o sus prórrogas y reformas aplicables) sujeta a Certificado de No Producción Nacional / COMEX (Régimen Legal 9), Haforis muestra la alícuota ordinaria de respaldo, advierte la obligatoriedad del RL 9 y alerta sobre la vigencia aplicable al registro de la DUA.',
    },
    {
      q: '¿Quién asume la responsabilidad técnica y legal antes de declarar en SIDUNEA?',
      a: 'Haforis actúa como copiloto pericial: construye un expediente con Trazabilidad Documental Versionada, cita expresa de RGI 1 a 6, Notas Legales de Sección/Capítulo y huella digital inalterable (SHA-256) del documento fuente. Conforme a la Ley Orgánica de Aduanas, el Agente de Aduanas revisa, aprueba y suscribe el dictamen final bajo su criterio y Registro SENIAT.',
    },
    {
      q: '¿Qué ocurre si la factura comercial llega escaneada, borrosa o con descripciones genéricas?',
      a: 'El motor extrae datos de PDFs escaneados y fotografías, pero nunca inventa ni adivina una partida cuando faltan criterios determinantes. Si la factura solo dice "repuesto industrial" sin indicar material constitutivo o función, Haforis acota las partidas candidatas y genera la lista exacta de preguntas técnicas para solicitar al proveedor o importador antes de declarar.',
    },
    {
      q: '¿Cómo garantizan el secreto comercial de nuestras facturas CIF, clientes y proveedores?',
      a: 'Cada agencia opera en un entorno privado y lógicamente aislado: ningún otro usuario puede consultar tu catálogo SKU ni tus documentos. Tus archivos viajan y se almacenan con cifrado de grado bancario, los enlaces de descarga expiran automáticamente en minutos y mantenemos una prohibición estricta de usar tus expedientes para entrenar modelos de IA de terceros.',
    },
    {
      q: '¿Qué métodos de pago aceptan en Venezuela y cuánto tarda la activación?',
      a: 'Aceptamos Zelle, Transferencia internacional (USD/EUR), Binance Pay (USDT) y Pago Móvil / Transferencia nacional a tasa oficial BCV, con emisión de comprobante / factura corporativa bajo solicitud. El Piloto Operativo ($150 pago único, con 250 clasificaciones sin vencimiento y 100% acreditables durante los primeros 30 días) se activa en menos de 24 horas hábiles junto con tu sesión de configuración inicial.',
    },
  ],
};

export const COUNTRY_LANDINGS_BY_SLUG: Readonly<Record<string, LandingEditionConfig>> = {
  ve: VE_LANDING_CONFIG,
};

export function getCountryLandingBySlug(slug: string): LandingEditionConfig | null {
  return COUNTRY_LANDINGS_BY_SLUG[slug.trim().toLowerCase()] ?? null;
}

export function resolveRootLandingConfig(pinnedSlugOverride?: string): LandingEditionConfig {
  const pinnedSlug = (pinnedSlugOverride ?? getDefaultLandingCountry()).trim().toLowerCase();
  if (pinnedSlug && pinnedSlug !== 'global') {
    return getCountryLandingBySlug(pinnedSlug) ?? GLOBAL_LANDING_CONFIG;
  }
  return GLOBAL_LANDING_CONFIG;
}

export function buildLandingAlternates(canonicalPath: string) {
  return {
    canonical: canonicalPath,
    languages: {
      'es-VE': '/ve',
      'x-default': '/',
    },
  };
}

export function buildLandingMetadata(config: LandingEditionConfig) {
  return {
    title: config.seoTitle,
    description: config.seoDescription,
    alternates: buildLandingAlternates(config.canonicalPath),
    openGraph: {
      title: config.seoTitle,
      description: config.seoDescription,
      url: config.canonicalPath,
      siteName: 'Haforis',
      locale: config.slug === 've' ? 'es_VE' : 'es_ES',
      type: 'website' as const,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: config.seoTitle,
      description: config.seoDescription,
    },
  };
}

export function buildLandingJsonLd(config: LandingEditionConfig) {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://tariffos.app').replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'Haforis',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: `${siteUrl}${config.canonicalPath}`,
        description: config.seoDescription,
        offers: {
          '@type': 'Offer',
          price: '150',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: config.faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };
}
