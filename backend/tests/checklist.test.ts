/**
 * Unit tests for the checklist engine.
 */

import { describe, it, expect } from 'vitest';
import { runChecklist } from '../src/services/validation/checklistEngine';
import { createTestShipment, createMissingCriticalShipment, createUnknownDocTypeShipment } from './testFixtures';

describe('checklist engine', () => {
  it('should mark a valid shipment as ready for export', () => {
    const data = createTestShipment();
    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(true);
    expect(result.canopus_export.allowed).toBe(true);
    expect(result.blocking_errors).toHaveLength(0);
    expect(result.checklist.length).toBeGreaterThan(0);
  });

  it('should block export when invoice number is missing', () => {
    const data = createMissingCriticalShipment();
    data.invoice_number = null;

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.canopus_export.allowed).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'MISSING_INVOICE_NUMBER')).toBe(true);
  });

  it('should block export when BL number is missing', () => {
    const data = createMissingCriticalShipment();
    data.BL_number = null;

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'MISSING_BL_NUMBER')).toBe(true);
  });

  it('should block export when container numbers are missing', () => {
    const data = createMissingCriticalShipment();
    data.container_numbers = [];

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'MISSING_CONTAINER_NUMBER')).toBe(true);
  });

  it('should block export when HS code is missing on line item (default: blocking)', () => {
    const data = createTestShipment();
    data.line_items[0].HS_code = null;

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'MISSING_HS_CODE')).toBe(true);
  });

  it('should warn (not block) when HS code missing and severity is warning', () => {
    const data = createTestShipment();
    data.line_items[0].HS_code = null;

    const result = runChecklist(data, { hsCodeMissingSeverity: 'warning' });

    expect(result.ready_for_export).toBe(true);
    expect(result.blocking_errors.some((e) => e.code === 'MISSING_HS_CODE')).toBe(false);
    expect(result.warnings.some((w) => w.code === 'MISSING_HS_CODE')).toBe(true);
  });

  it('should block export when invoice total mismatches line items', () => {
    const data = createTestShipment();
    data.invoice_total_value = 999999; // Way off from line item sum
    data.conflicting_fields = ['invoice_total_value'];

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'CONFLICTING_INVOICE_TOTAL')).toBe(true);
  });

  it('should warn when ETA is missing', () => {
    const data = createTestShipment();
    data.ETA = null;

    const result = runChecklist(data);

    expect(result.warnings.some((w) => w.code === 'MISSING_ETA')).toBe(true);
    // Still ready if no blocking errors
    expect(result.ready_for_export).toBe(true);
  });

  it('should warn when free days are missing on NOA', () => {
    const data = createTestShipment();
    data.document_type = 'noa';
    data.free_days = null;
    data.last_free_day = null;

    const result = runChecklist(data);

    expect(result.warnings.some((w) => w.code === 'MISSING_FREE_DAYS_NOA')).toBe(true);
    expect(result.warnings.some((w) => w.code === 'MISSING_LAST_FREE_DAY_NOA')).toBe(true);
  });

  it('should block export for unknown document type', () => {
    const data = createUnknownDocTypeShipment();

    const result = runChecklist(data);

    expect(result.ready_for_export).toBe(false);
    expect(result.blocking_errors.some((e) => e.code === 'UNKNOWN_DOCUMENT_TYPE')).toBe(true);
  });

  it('should warn when OCR confidence is low', () => {
    const data = createTestShipment();
    data.confidence.overall = 0.3;

    const result = runChecklist(data);

    expect(result.warnings.some((w) => w.code === 'LOW_OCR_CONFIDENCE')).toBe(true);
  });

  it('should generate checklist items grouped by category', () => {
    const data = createTestShipment();
    const result = runChecklist(data);

    const categories = new Set(result.checklist.map((item) => item.category));
    expect(categories.size).toBeGreaterThan(5);
  });

  it('should include canopus export section in output', () => {
    const data = createTestShipment();
    const result = runChecklist(data);

    expect(result.canopus_export).toBeDefined();
    expect(result.canopus_export.allowed).toBe(true);
    expect(result.canopus_export.reason).toBeDefined();
  });

  it('should detect numeric inconsistency in line items', () => {
    const data = createTestShipment();
    data.line_items[0].quantity = 100;
    data.line_items[0].unit_price = 10;
    data.line_items[0].amount = 5000; // Should be 1000

    const result = runChecklist(data);

    expect(result.checklist.some((c) => c.id.startsWith('line_amount_check'))).toBe(true);
  });
});
