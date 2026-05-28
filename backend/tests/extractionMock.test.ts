/**
 * Unit tests for the mock extraction provider.
 */

import { describe, it, expect } from 'vitest';
import { mockExtract, getAvailableScenarios } from '../src/services/ai/providers/mockProvider';
import { validateShipmentSchema } from '../src/services/validation/shipmentSchema';

describe('mock extraction provider', () => {
  it('should return valid shipment data for complete_valid scenario', async () => {
    const result = await mockExtract('complete_valid', 0);

    expect(result.rawOutput).toBeDefined();
    expect(result.parsedOutput).toBeDefined();
    expect(result.confidence.overall).toBeGreaterThan(0);
    expect(result.errors).toHaveLength(0);
    expect(result.usage).not.toBeNull();
  });

  it('should return data with missing fields for missing_critical scenario', async () => {
    const result = await mockExtract('missing_critical', 0);

    expect(result.parsedOutput.invoice_number).toBeNull();
    expect(result.parsedOutput.BL_number).toBeNull();
    expect(result.parsedOutput.container_numbers).toHaveLength(0);
    expect(result.parsedOutput.missing_fields.length).toBeGreaterThan(0);
    expect(result.parsedOutput.risk_flags.length).toBeGreaterThan(0);
  });

  it('should return data with numeric mismatches for numeric_mismatch scenario', async () => {
    const result = await mockExtract('numeric_mismatch', 0);

    // Line item 2 has corrupted amount
    const item2 = result.parsedOutput.line_items[1];
    expect(item2.quantity).toBe(120);
    expect(item2.unit_price).toBe(85);
    expect(item2.amount).toBe(9800); // Should be 10200
    // Invoice total doesn't match sum
    expect(result.parsedOutput.invoice_total_value).toBe(49500);
  });

  it('should return low confidence for low_confidence scenario', async () => {
    const result = await mockExtract('low_confidence', 0);

    expect(result.confidence.overall).toBeLessThan(0.5);
    expect(result.parsedOutput.risk_flags).toContain('low_ocr_quality');
  });

  it('should return conflicting fields for conflicting scenario', async () => {
    const result = await mockExtract('conflicting', 0);

    expect(result.parsedOutput.conflicting_fields.length).toBeGreaterThan(0);
    expect(result.parsedOutput.risk_flags).toContain('conflicting_invoice_values');
  });

  it('should produce Zod-valid output for all scenarios', async () => {
    const scenarios = getAvailableScenarios();

    for (const scenario of scenarios) {
      const result = await mockExtract(scenario, 0);
      const schemaResult = validateShipmentSchema(result.parsedOutput);

      expect(schemaResult.valid).toBe(true);
    }
  });

  it('should return all available scenario names', () => {
    const scenarios = getAvailableScenarios();

    expect(scenarios).toContain('complete_valid');
    expect(scenarios).toContain('missing_critical');
    expect(scenarios).toContain('numeric_mismatch');
    expect(scenarios).toContain('low_confidence');
    expect(scenarios).toContain('conflicting');
  });

  it('should default to complete_valid when no scenario specified', async () => {
    const result = await mockExtract(undefined, 0);

    expect(result.parsedOutput.invoice_number).toBe('INV-2026-00847');
    expect(result.parsedOutput.line_items.length).toBe(4);
  });

  it('should return line items as arrays', async () => {
    const result = await mockExtract('complete_valid', 0);

    expect(Array.isArray(result.parsedOutput.line_items)).toBe(true);
    expect(result.parsedOutput.line_items.length).toBe(4);

    for (const item of result.parsedOutput.line_items) {
      expect(item).toHaveProperty('item_description');
      expect(item).toHaveProperty('HS_code');
      expect(item).toHaveProperty('quantity');
      expect(item).toHaveProperty('unit_price');
      expect(item).toHaveProperty('amount');
    }
  });

  it('should include evidence for extracted fields', async () => {
    const result = await mockExtract('complete_valid', 0);

    expect(Object.keys(result.evidence.field_level).length).toBeGreaterThan(0);

    for (const [field, entry] of Object.entries(result.evidence.field_level)) {
      expect(entry).toHaveProperty('value');
      expect(entry).toHaveProperty('confidence');
      expect(entry).toHaveProperty('evidence_text');
    }
  });

  it('should have realistic field values', async () => {
    const result = await mockExtract('complete_valid', 0);
    const data = result.parsedOutput;

    // Check that key fields have realistic values
    expect(data.invoice_number).toMatch(/^INV-/);
    expect(data.BL_number).toMatch(/^HBL-/);
    expect(data.container_numbers).toHaveLength(2);
    expect(data.container_numbers[0]).toMatch(/^[A-Z]{4}-\d+$/);
    expect(data.invoice_currency).toBe('USD');
    expect(data.incoterm).toBe('CIF');
    expect(data.line_items).toHaveLength(4);

    // Check that HS codes are present
    for (const item of data.line_items) {
      expect(item.HS_code).not.toBeNull();
      expect(item.HS_code).toMatch(/^\d+\.\d+$/);
    }
  });
});
