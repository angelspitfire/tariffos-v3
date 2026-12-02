import type { ComponentType } from 'react';
import {
  Calculator,
  FileSpreadsheet,
  FileText,
  Layers,
  Scale,
  ShieldCheck,
} from 'lucide-react';

export interface ShowcaseCardData {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly metricLabel: string;
  readonly metricValue: string;
  readonly metricDelta: string;
  readonly bars: readonly number[];
  readonly icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

export const SHOWCASE_CARDS: readonly ShowcaseCardData[] = [
  {
    id: 'hitl',
    title: 'Validación Pericial Asistida',
    description:
      'Detecta atributos críticos faltantes antes de emitir la partida y documenta el origen técnico de cada dato para auditoría.',
    tags: ['Factura PDF', 'Ficha técnica', 'RGI 1 a 6'],
    metricLabel: 'Base normativa',
    metricValue: 'RGI 1 a 6',
    metricDelta: 'Trazabilidad completa',
    bars: [42, 65, 58, 78, 86, 95, 100],
    icon: ShieldCheck,
  },
  {
    id: 'lotes',
    title: 'Procesamiento por Lotes y Sábana Pre-SIDUNEA',
    description:
      'Sube facturas multipágina o manifiestos completos en Excel/CSV. Haforis clasifica cada línea a 10 dígitos, consolida Unidades Físicas y prioriza los ítems que requieren criterio del clasificador.',
    tags: ['Excel XLSX', 'Sábana Pre-SIDUNEA', 'Revisión priorizada'],
    metricLabel: 'Entrada masiva',
    metricValue: 'Sábana XLSX / CSV',
    metricDelta: 'Triage por confianza',
    bars: [35, 52, 64, 72, 81, 89, 94],
    icon: FileSpreadsheet,
  },
  {
    id: 'tributos',
    title: 'Cálculo Tributario y Decretos Oficiales',
    description:
      'Ad Valorem, IVA, tasa por servicio de aduana y regímenes legales (permisos y restricciones) alineados al arancel nacional vigente.',
    tags: ['Decreto 4.944 / 5.198', 'Ad Valorem', 'Regímenes'],
    metricLabel: 'Base imponible CIF',
    metricValue: '14% / 16%',
    metricDelta: '+1% Tasa',
    bars: [60, 48, 80, 32, 72, 66, 88],
    icon: Calculator,
  },
  {
    id: 'dictamen',
    title: 'Dictamen PDF con Firma y Sello Corporativo',
    description:
      'Genera informes merceológicos listos para respaldar el expediente ante clientes o fiscalizaciones posteriores, identificados con tu agencia, RIF, Registro SENIAT y firma gráfica.',
    tags: ['PDF Técnico', 'Registro SENIAT', 'Firma gráfica'],
    metricLabel: 'Entregable',
    metricValue: 'PDF + Firma',
    metricDelta: 'Respaldo de archivo',
    bars: [50, 70, 62, 85, 76, 92, 98],
    icon: FileText,
  },
  {
    id: 'sku',
    title: 'Catálogo SKU y Precedentes',
    description:
      'Reutiliza clasificaciones aprobadas en futuras importaciones para mantener consistencia técnica entre todos tus analistas.',
    tags: ['Catálogo SKU', 'Histórico', 'Equipo'],
    metricLabel: 'Precedentes',
    metricValue: 'Catálogo SKU',
    metricDelta: 'Criterio unificado',
    bars: [88, 82, 76, 90, 92, 95, 97],
    icon: Layers,
  },
  {
    id: 'jurisdiccion',
    title: 'Regímenes Legales (RL 1 al 21), COMEX y Exoneraciones',
    description:
      'Cruza cada partida contra restricciones sanitarias, SENCAMER, licencias, condición BK/BIT y decretos de exoneración vigentes, alertando requisitos de Certificado COMEX (RL 9) antes del embarque.',
    tags: ['RL 1 al 21', 'Permiso COMEX', 'BK / BIT'],
    metricLabel: 'Decreto 4.944 / 5.198',
    metricValue: 'Alertas pre-embarque',
    metricDelta: 'Ex.AEC y Unidad Física',
    bars: [55, 68, 74, 82, 86, 91, 96],
    icon: Scale,
  },
] as const;
