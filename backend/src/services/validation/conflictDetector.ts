/**
 * Conflict detection between shipment records.
 */
import type { ShipmentData, Conflict } from '../../types';

const CONFLICT_FIELDS: { field: keyof ShipmentData; label: string }[] = [
  { field: 'invoice_number', label: 'Invoice Number' },
  { field: 'BL_number', label: 'BL Number' },
  { field: 'invoice_total_value', label: 'Invoice Total' },
  { field: 'invoice_currency', label: 'Invoice Currency' },
  { field: 'container_numbers', label: 'Container Numbers' },
  { field: 'ETA', label: 'ETA' },
  { field: 'gross_weight', label: 'Gross Weight' },
  { field: 'net_weight', label: 'Net Weight' },
];

export function detectConflicts(recordA: ShipmentData, recordB: ShipmentData, sourceA = 'a', sourceB = 'b'): Conflict[] {
  const conflicts: Conflict[] = [];
  for (const { field, label } of CONFLICT_FIELDS) {
    const a = recordA[field], b = recordB[field];
    if (isNil(a) && isNil(b)) continue;
    if (isNil(a) || isNil(b)) continue;
    if (!valsMatch(field, a, b)) {
      conflicts.push({ field, values: [{ source: sourceA, value: a }, { source: sourceB, value: b }], description: `${label}: "${fmt(a)}" vs "${fmt(b)}"` });
    }
  }
  const ca = recordA.container_numbers ?? [], cb = recordB.container_numbers ?? [];
  if (ca.length > 0 && cb.length > 0) {
    const sa = new Set(ca), sb = new Set(cb);
    if (ca.length !== cb.length || ![...sa].every(c => sb.has(c))) {
      conflicts.push({ field: 'container_numbers', values: [{ source: sourceA, value: ca }, { source: sourceB, value: cb }], description: 'Container sets differ' });
    }
  }
  return conflicts;
}

export function detectInternalConflicts(record: ShipmentData): Conflict[] {
  if (!record.conflicting_fields?.length) return [];
  const conflicts: Conflict[] = [];
  for (const field of record.conflicting_fields) {
    const entries = Object.entries(record.evidence ?? {}).filter(([k]) => k.startsWith(field) || k === field);
    if (entries.length >= 2) {
      conflicts.push({ field: field as keyof ShipmentData, values: entries.map(([k, e]) => ({ source: k, value: e.value })), description: `Conflicting values for ${field}` });
    }
  }
  return conflicts;
}

function isNil(v: unknown): boolean { return v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0); }
function valsMatch(field: keyof ShipmentData, a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) return false; const s = new Set(b.map(String)); return a.every(i => s.has(String(i))); }
  return String(a) === String(b);
}
function fmt(v: unknown): string { if (v == null) return 'null'; if (Array.isArray(v)) return v.join(', '); return String(v); }
