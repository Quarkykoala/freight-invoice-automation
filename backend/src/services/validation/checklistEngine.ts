/**
 * Checklist engine for export readiness validation.
 */
import type { ShipmentData, ChecklistOutput, ChecklistItem, ValidationError, ValidationWarning, ValidationConfig, NumericIssue } from '../../types';
import { validateBusinessRules } from './businessRules';
import { validateNumericConsistency } from './numericConsistency';
import { detectInternalConflicts } from './conflictDetector';

export function runChecklist(data: ShipmentData, config: Partial<ValidationConfig> = {}, numericIssues?: NumericIssue[]): ChecklistOutput {
  const checklist: ChecklistItem[] = [];
  const blocking_errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  const biz = validateBusinessRules(data, config);
  blocking_errors.push(...biz.blocking_errors);
  warnings.push(...biz.warnings);

  const num = numericIssues ? { valid: numericIssues.length === 0, issues: numericIssues } : validateNumericConsistency(data, config.numericTolerancePct ?? 0.05);
  const conflicts = detectInternalConflicts(data);
  for (const c of conflicts) {
    blocking_errors.push({
      code: `CONFLICTING_${c.field.toUpperCase()}`,
      message: c.description,
      severity: 'blocking',
      field: String(c.field)
    });
  }

  // Document identity
  for (const c of conflicts) {
    checklist.push({
      id: `conflict_${c.field}`,
      category: 'document_identity',
      label: `No conflicting ${c.field.replace(/_/g, ' ')}`,
      status: 'fail',
      reason: c.description,
      field_refs: [String(c.field)],
      severity: 'blocking'
    });
  }

  checklist.push(mkItem('document_type_known', 'document_identity', 'Document type identified', data.document_type != null ? 'pass' : 'fail', data.document_type ? `Type: ${data.document_type}` : 'Unknown', ['document_type'], data.document_type != null ? 'low' : 'blocking'));

  // Invoice details
  checklist.push(mkItem('invoice_number_present', 'invoice_details', 'Invoice number present', data.invoice_number ? 'pass' : 'fail', data.invoice_number || 'Missing', ['invoice_number'], data.invoice_number ? 'low' : 'blocking'));
  checklist.push(mkItem('invoice_total_present', 'invoice_details', 'Invoice total present', data.invoice_total_value != null ? 'pass' : 'fail', data.invoice_total_value != null ? `${data.invoice_currency ?? ''} ${data.invoice_total_value}` : 'Missing', ['invoice_total_value'], data.invoice_total_value != null ? 'low' : 'blocking'));
  checklist.push(mkItem('invoice_currency_present', 'invoice_details', 'Invoice currency present', data.invoice_currency ? 'pass' : 'fail', data.invoice_currency || 'Missing', ['invoice_currency'], data.invoice_currency ? 'low' : 'blocking'));

  const totalMismatch = num.issues.find(i => i.type === 'total_mismatch');
  if (totalMismatch) checklist.push(mkItem('invoice_total_consistency', 'invoice_details', 'Invoice total matches line items', 'fail', totalMismatch.message, ['invoice_total_value', 'line_items'], 'blocking'));

  // Party details
  for (const f of ['supplier_name', 'importer_name', 'consignee_name'] as const) {
    const has = data[f] != null;
    const isBlock = biz.blocking_errors.some(e => e.field === f);
    checklist.push(mkItem(`${f}_present`, 'party_details', `${f.replace('_name', '')} name present`, has ? 'pass' : (isBlock ? 'fail' : 'warning'), has ? String(data[f]) : 'Missing', [f], isBlock ? 'blocking' : 'medium'));
  }

  // BL/Container
  checklist.push(mkItem('bl_number_present', 'bl_container_details', 'BL number present', data.BL_number ? 'pass' : 'fail', data.BL_number || 'Missing', ['BL_number'], data.BL_number ? 'low' : 'blocking'));
  checklist.push(mkItem('container_numbers_present', 'bl_container_details', 'Container numbers present', data.container_numbers?.length ? 'pass' : 'fail', data.container_numbers?.join(', ') || 'Missing', ['container_numbers'], data.container_numbers?.length ? 'low' : 'blocking'));

  // Vessel/port
  for (const f of ['vessel_name', 'port_of_loading', 'port_of_discharge'] as const) {
    checklist.push(mkItem(`${f}_present`, 'vessel_voyage_port', `${f.replace(/_/g, ' ')} present`, data[f] ? 'pass' : 'warning', data[f] || 'Missing', [f], 'medium'));
  }

  // Line items
  checklist.push(mkItem('line_items_present', 'line_items', 'Line items present', data.line_items.length > 0 ? 'pass' : 'fail', `${data.line_items.length} items`, ['line_items'], data.line_items.length > 0 ? 'low' : 'high'));

  // HS codes
  const missingHs = data.line_items.filter(item => !item.HS_code);
  const hsSev = config.hsCodeMissingSeverity ?? 'blocking';
  checklist.push(mkItem('hs_codes_complete', 'hs_code_readiness', 'All line items have HS codes', missingHs.length === 0 ? 'pass' : 'fail', missingHs.length ? `${missingHs.length} missing` : 'All present', ['line_items[*].HS_code'], hsSev === 'blocking' ? 'blocking' : 'high'));

  // Numeric consistency
  const lineMismatches = num.issues.filter(i => i.type === 'line_amount_mismatch');
  for (const m of lineMismatches) {
    checklist.push(mkItem(`line_amount_check_${m.lineIndex}`, 'quantity_price_consistency', `Line ${m.lineIndex! + 1} amount consistency`, 'fail', m.message, [`line_items[${m.lineIndex!}]`], 'high'));
  }

  // Weight
  if (data.gross_weight != null && data.net_weight != null) {
    checklist.push(mkItem('weight_consistency', 'weight_package_consistency', 'Gross > Net weight', data.gross_weight > data.net_weight ? 'pass' : 'fail', `${data.gross_weight} / ${data.net_weight}`, ['gross_weight', 'net_weight'], data.gross_weight > data.net_weight ? 'low' : 'high'));
  }

  // ETA
  checklist.push(mkItem('eta_present', 'eta_free_days_risk', 'ETA present', data.ETA ? (biz.warnings.some(w => w.field === 'ETA') ? 'warning' : 'pass') : 'warning', data.ETA || 'Missing', ['ETA'], 'medium'));
  checklist.push(mkItem('free_days_present', 'eta_free_days_risk', 'Free days present', data.free_days != null ? 'pass' : 'warning', data.free_days != null ? `${data.free_days}` : 'Missing — demurrage risk', ['free_days'], data.free_days != null ? 'low' : 'high'));

  // ETA proximity check (Rule 14: ETA within threshold)
  if (data.ETA) {
    const etaDate = new Date(data.ETA);
    const now = new Date();
    const daysUntilEta = Math.ceil((etaDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const threshold = config.etaNearDays ?? 3;
    if (daysUntilEta >= 0 && daysUntilEta <= threshold) {
      checklist.push(mkItem('eta_near_threshold', 'eta_free_days_risk', `ETA within ${threshold} days`, 'warning', `ETA is ${daysUntilEta} days away (threshold: ${threshold})`, ['ETA'], 'high'));
      warnings.push({ code: 'ETA_NEAR', message: `ETA is within ${threshold} days (${daysUntilEta} days away)`, severity: 'high', field: 'ETA' });
    }
  }

  // Country of origin / Incoterm (category 10)
  checklist.push(mkItem('country_of_origin_present', 'country_origin_incoterm', 'Country of origin present', data.country_of_origin ? 'pass' : 'warning', data.country_of_origin || 'Missing — may be required for customs', ['country_of_origin'], data.country_of_origin ? 'low' : 'medium'));
  checklist.push(mkItem('incoterm_present', 'country_origin_incoterm', 'Incoterm specified', data.incoterm ? 'pass' : 'warning', data.incoterm || 'Missing — affects duty/tax calculation', ['incoterm'], data.incoterm ? 'low' : 'medium'));

  // Canopus export
  const allowed = blocking_errors.length === 0;
  checklist.push(mkItem('canopus_export_allowed', 'canopus_export_readiness', 'Canopus export allowed', allowed ? 'pass' : 'fail', allowed ? 'All checks passed' : `${blocking_errors.length} blocking error(s)`, [], 'blocking'));

  return {
    ready_for_export: allowed,
    blocking_errors,
    warnings,
    checklist,
    canopus_export: { allowed, reason: allowed ? 'All validation gates passed.' : `${blocking_errors.length} blocking error(s) blocked export. Must be resolved.`, csv_preview: null },
  };
}

function mkItem(id: string, category: string, label: string, status: 'pass' | 'fail' | 'warning', reason: string, field_refs: string[], severity: 'low' | 'medium' | 'high' | 'blocking'): ChecklistItem {
  return { id, category, label, status, reason, field_refs, severity };
}
