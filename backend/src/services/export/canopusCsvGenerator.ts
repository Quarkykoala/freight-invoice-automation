/**
 * Canopus CSV generator.
 */
import type { ShipmentData, ChecklistOutput } from '../../types';
import { sanitizeCsvField } from './csvSafety';

const DEFAULT_MAPPING = [
  { canopusColumn: 'Invoice Number', sourceField: 'invoice_number' },
  { canopusColumn: 'Invoice Date', sourceField: 'invoice_date' },
  { canopusColumn: 'Invoice Currency', sourceField: 'invoice_currency' },
  { canopusColumn: 'Invoice Total', sourceField: 'invoice_total_value' },
  { canopusColumn: 'Supplier', sourceField: 'supplier_name' },
  { canopusColumn: 'Importer', sourceField: 'importer_name' },
  { canopusColumn: 'Consignee', sourceField: 'consignee_name' },
  { canopusColumn: 'BL Number', sourceField: 'BL_number' },
  { canopusColumn: 'Container Numbers', sourceField: 'container_numbers', transform: (v: unknown) => Array.isArray(v) ? v.join('; ') : String(v ?? '') },
  { canopusColumn: 'Vessel', sourceField: 'vessel_name' },
  { canopusColumn: 'ETA', sourceField: 'ETA' },
  { canopusColumn: 'Port of Loading', sourceField: 'port_of_loading' },
  { canopusColumn: 'Port of Discharge', sourceField: 'port_of_discharge' },
  { canopusColumn: 'Gross Weight', sourceField: 'gross_weight' },
  { canopusColumn: 'Country of Origin', sourceField: 'country_of_origin' },
  { canopusColumn: 'Incoterm', sourceField: 'incoterm' },
];

const LINE_ITEM_MAPPING = [
  { canopusColumn: 'Invoice Number', sourceField: 'invoice_number' },
  { canopusColumn: 'Item Description', sourceField: 'item_description' },
  { canopusColumn: 'HS Code', sourceField: 'HS_code' },
  { canopusColumn: 'Quantity', sourceField: 'quantity' },
  { canopusColumn: 'Unit Price', sourceField: 'unit_price' },
  { canopusColumn: 'Amount', sourceField: 'amount' },
  { canopusColumn: 'Line Currency', sourceField: 'currency' },
];

export interface CsvGenerationResult { allowed: boolean; reason: string; csvContent: string | null; rowCount: number; }

export function generateCanopusCsv(data: ShipmentData, checklist: ChecklistOutput, mapping?: typeof DEFAULT_MAPPING): CsvGenerationResult {
  if (!checklist.canopus_export.allowed) return { allowed: false, reason: checklist.canopus_export.reason, csvContent: null, rowCount: 0 };
  const cols = mapping ?? DEFAULT_MAPPING;
  const headers = cols.map(c => sanitizeCsvField(c.canopusColumn));
  const lines: string[] = [headers.join(',')];
  const rowVals = cols.map(c => {
    const v = getNestedField(data as unknown as Record<string, unknown>, c.sourceField);
    const s = c.transform ? c.transform(v) : (v != null ? String(v) : '');
    return sanitizeCsvField(s);
  });
  lines.push(rowVals.join(','));

  if (data.line_items.length > 0) {
    lines.push(cols.map(() => '""').join(','));
    const lh = LINE_ITEM_MAPPING.map(c => sanitizeCsvField(c.canopusColumn));
    lines.push(lh.join(','));
    for (const item of data.line_items) {
      const lr = LINE_ITEM_MAPPING.map(c => {
        const v = (item as unknown as Record<string, unknown>)[c.sourceField];
        return sanitizeCsvField(v != null ? String(v) : '');
      });
      lines.push(lr.join(','));
    }
  }
  return { allowed: true, reason: 'CSV generated successfully', csvContent: lines.join('\n'), rowCount: lines.length };
}

function getNestedField(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.replace(/(\w+)\[(\d+)\]/g, '$1.$2').split('.');
  let current: unknown = obj;
  for (const p of parts) {
    if (current == null || typeof current !== 'object') return null;
    const idx = parseInt(p, 10);
    current = (!isNaN(idx) && Array.isArray(current)) ? current[idx] : (current as Record<string, unknown>)[p];
  }
  return current;
}
