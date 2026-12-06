import type { DeterministicTariffBatchResult } from '@tariffos/agent/client';

export type ScannerFindingCode =
  | 'MISSING_HS_CODE'
  | 'INVALID_HS_FORMAT'
  | 'MISSING_ORIGIN'
  | 'MISSING_COST_OR_VALUE';

export const SCANNER_FINDING_LABELS: Record<ScannerFindingCode, string> = {
  MISSING_HS_CODE: 'Sin partida HS',
  INVALID_HS_FORMAT: 'Formato HS inválido',
  MISSING_ORIGIN: 'Sin país de origen',
  MISSING_COST_OR_VALUE: 'Sin costo / valor',
};

export type ScannerSourceFormat = 'shopify_csv' | 'generic_csv' | 'generic_xlsx';

export interface ScannerRow {
  lineNumber: number;
  sku: string;
  description: string;
  hsCode: string;
  originCode: string;
  quantity: number;
  unitValue: number | null;
  totalValue: number | null;
  findings: ScannerFindingCode[];
}

export interface ScannerAuditSummary {
  fileName: string;
  sourceFormat: ScannerSourceFormat;
  totalRows: number;
  validRows: number;
  rowsWithFindings: number;
  missingHsCount: number;
  invalidHsCount: number;
  missingOriginCount: number;
  missingCostCount: number;
}

export interface ScannerParseResult {
  summary: ScannerAuditSummary;
  rows: ScannerRow[];
  deterministicBatch: DeterministicTariffBatchResult | null;
}

export const SCANNER_SAMPLE_CSV = [
  'Handle,Title,Variant SKU,Variant Inventory Qty,Variant Price,Cost per item,HS Code,Country/Region of origin',
  'bomba-centrifuga,Bomba centrífuga industrial 3HP,PUMP-01,2,780.00,520.00,8413.70.10.00,US',
  'valvula-acero,Válvula de retención acero inox 2 pulg.,VALVE-02,4,195.00,115.00,,CO',
  'sensor-presion,Sensor digital de presión 0-10 bar,SENS-03,3,110.00,65.00,HS-INVALID,DE',
  'filtro-hidraulico,Filtro de aceite hidráulico alta presión,FILT-04,5,48.00,,8421.23.00.00,',
  'panel-control,Panel de control PLC 24V DC,CTRL-05,1,950.00,610.00,8537.10.90.00,CN',
  'empaque-viton,Kit de empaques Viton industriales,SEAL-06,10,24.00,12.50,,IT',
].join('\n');
