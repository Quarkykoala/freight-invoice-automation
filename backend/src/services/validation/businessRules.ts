// Business rules validation
import type { ShipmentData, ValidationError, ValidationWarning, ValidationConfig } from '../../types';

const KNOWN_DOCUMENT_TYPES = ['invoice', 'packing_list', 'bl', 'noa', 'master_file', 'shipment_email'];

export function validateBusinessRules(
  data: ShipmentData,
  config: Partial<ValidationConfig> = {}
): { blocking_errors: ValidationError[]; warnings: ValidationWarning[] } {
  const blocking_errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Document type must be known
  if (!data.document_type || !KNOWN_DOCUMENT_TYPES.includes(data.document_type)) {
    blocking_errors.push({ code: 'UNKNOWN_DOCUMENT_TYPE', message: 'Document type is unknown', severity: 'blocking', field: 'document_type' });
  }

  // Invoice number is required
  if (!data.invoice_number) {
    blocking_errors.push({ code: 'MISSING_INVOICE_NUMBER', message: 'Invoice number is required', severity: 'blocking', field: 'invoice_number' });
  }

  // BL number is required
  if (!data.BL_number) {
    blocking_errors.push({ code: 'MISSING_BL_NUMBER', message: 'Bill of Lading number is required', severity: 'blocking', field: 'BL_number' });
  }

  // Container numbers required
  if (!data.container_numbers || data.container_numbers.length === 0) {
    blocking_errors.push({ code: 'MISSING_CONTAINER_NUMBER', message: 'At least one container number is required', severity: 'blocking', field: 'container_numbers' });
  }

  // Invoice total is required
  if (data.invoice_total_value == null) {
    blocking_errors.push({ code: 'MISSING_INVOICE_TOTAL', message: 'Invoice total value is required', severity: 'blocking', field: 'invoice_total_value' });
  }

  // Invoice currency is required
  if (!data.invoice_currency) {
    blocking_errors.push({ code: 'MISSING_INVOICE_CURRENCY', message: 'Invoice currency is required', severity: 'blocking', field: 'invoice_currency' });
  }

  // Party fields (supplier, importer, consignee)
  const partySev = config.missingPartySeverity ?? 'blocking';
  for (const [field, label] of [
    ['supplier_name', 'Supplier'],
    ['importer_name', 'Importer'],
    ['consignee_name', 'Consignee'],
  ] as const) {
    if (!data[field as keyof ShipmentData]) {
      if (partySev === 'blocking') {
        blocking_errors.push({ code: `MISSING_${field.toUpperCase()}`, message: `${label} name is required`, severity: 'blocking', field });
      } else {
        warnings.push({ code: `MISSING_${field.toUpperCase()}`, message: `${label} name is recommended`, severity: 'high', field });
      }
    }
  }

  // Cross-check: null critical fields must appear in missing_fields
  const criticalFields = ['invoice_number', 'BL_number', 'container_numbers', 'invoice_total_value', 'invoice_currency', 'supplier_name', 'importer_name', 'consignee_name'];
  const missingFromArray: string[] = [];
  for (const field of criticalFields) {
    const val = data[field as keyof ShipmentData];
    const isMissing = val == null || (Array.isArray(val) && val.length === 0) || (typeof val === 'string' && val.trim() === '');
    if (isMissing && !data.missing_fields.includes(field)) {
      missingFromArray.push(field);
    }
  }
  if (missingFromArray.length > 0) {
    warnings.push({ code: 'MISSING_FIELDS_INCOMPLETE', message: `Null critical fields not listed in missing_fields: ${missingFromArray.join(', ')}`, severity: 'high', field: 'missing_fields' });
  }

  // HS codes on line items
  const missingHsItems = data.line_items.filter(item => !item.HS_code);
  if (missingHsItems.length > 0) {
    const hsSev = config.hsCodeMissingSeverity ?? 'blocking';
    if (hsSev === 'blocking') {
      blocking_errors.push({ code: 'MISSING_HS_CODE', message: `${missingHsItems.length} line item(s) missing HS code`, severity: 'blocking', field: 'line_items[*].HS_code' });
    } else {
      warnings.push({ code: 'MISSING_HS_CODE', message: `${missingHsItems.length} line item(s) missing HS code`, severity: 'high', field: 'line_items[*].HS_code' });
    }
  }

  // Conflicting fields (e.g. from conflict detector)
  if (data.conflicting_fields) {
    if (data.conflicting_fields.includes('invoice_total_value')) {
      blocking_errors.push({ code: 'CONFLICTING_INVOICE_TOTAL', message: 'Conflicting invoice total values detected across documents', severity: 'blocking', field: 'invoice_total_value' });
    }
    if (data.conflicting_fields.includes('BL_number')) {
      blocking_errors.push({ code: 'CONFLICTING_BL_NUMBER', message: 'Conflicting Bill of Lading numbers detected across documents', severity: 'blocking', field: 'BL_number' });
    }
    if (data.conflicting_fields.includes('container_numbers')) {
      blocking_errors.push({ code: 'CONFLICTING_CONTAINER_NUMBERS', message: 'Conflicting container numbers detected across documents', severity: 'blocking', field: 'container_numbers' });
    }
  }

  // NOA-specific checks
  if (data.document_type === 'noa') {
    if (data.free_days == null) {
      warnings.push({ code: 'MISSING_FREE_DAYS_NOA', message: 'Free days missing on NOA — demurrage risk', severity: 'high', field: 'free_days' });
    }
    if (data.last_free_day == null) {
      warnings.push({ code: 'MISSING_LAST_FREE_DAY_NOA', message: 'Last free day missing on NOA — demurrage risk', severity: 'high', field: 'last_free_day' });
    }
  }

  // OCR confidence warning
  if (data.confidence?.overall != null && data.confidence.overall < 0.5) {
    warnings.push({ code: 'LOW_OCR_CONFIDENCE', message: `OCR confidence is low (${(data.confidence.overall * 100).toFixed(0)}%)`, severity: 'high', field: 'confidence.overall' });
  }

  // Warnings for missing optional fields
  if (!data.ETA) {
    warnings.push({ code: 'MISSING_ETA', message: 'ETA is recommended for planning', severity: 'warning', field: 'ETA' });
  }

  if (data.free_days == null) {
    warnings.push({ code: 'MISSING_FREE_DAYS', message: 'Free days information recommended', severity: 'high', field: 'free_days' });
  }

  return { blocking_errors, warnings };
}
