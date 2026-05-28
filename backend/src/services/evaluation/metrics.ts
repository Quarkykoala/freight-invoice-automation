/**
 * Evaluation metrics calculations.
 */
import type { ShipmentData, EvalMetrics, FieldComparison } from '../../types';

const CRITICAL_FIELDS: (keyof ShipmentData)[] = ['invoice_number', 'BL_number', 'container_numbers', 'invoice_total_value', 'invoice_currency', 'supplier_name', 'importer_name', 'consignee_name', 'document_type'];

export function calculateFieldAccuracy(comparisons: FieldComparison[]): number {
  if (comparisons.length === 0) return 0;
  return comparisons.filter(c => c.match).length / comparisons.length;
}

export function calculateCriticalFieldRecall(expected: Partial<ShipmentData>, actual: Partial<ShipmentData>): number {
  let total = 0, correct = 0;
  for (const f of CRITICAL_FIELDS) {
    const ev = expected[f];
    if (ev != null && !(Array.isArray(ev) && ev.length === 0)) {
      total++;
      if (deepEq(ev, actual[f])) correct++;
    }
  }
  return total === 0 ? 1 : correct / total;
}

export function calculateJsonValidity(rawOutput: string): number {
  try { JSON.parse(rawOutput); return 1; } catch {
    const m = rawOutput.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (m) try { JSON.parse(m[1].trim()); return 1; } catch {}
    return 0;
  }
}

export function calculateHumanCorrectionRate(comparisons: FieldComparison[]): number {
  if (comparisons.length === 0) return 0;
  return comparisons.filter(c => !c.match).length / comparisons.length;
}

export function calculateOverallScore(metrics: EvalMetrics): number {
  return metrics.field_accuracy * 0.3 + metrics.critical_field_recall * 0.4 + (metrics.json_valid ? 0.1 : 0) + (1 - metrics.human_correction_rate) * 0.2;
}

function deepEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => deepEq(v, b[i]));
  if (typeof a === 'object') return JSON.stringify(a) === JSON.stringify(b);
  return false;
}
