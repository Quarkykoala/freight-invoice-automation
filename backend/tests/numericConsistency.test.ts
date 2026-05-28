/**
 * Unit tests for numeric consistency validation.
 */

import { describe, it, expect } from 'vitest';
import { validateNumericConsistency, sumLineAmounts, computeLineAmount } from '../src/services/validation/numericConsistency';
import { createTestShipment } from './testFixtures';

describe('numeric consistency', () => {
  it('should pass for a shipment with consistent numbers', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 5000,
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('should detect quantity x price mismatch', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 4000, // 100 * 50 = 5000, not 4000
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 4000, // Match the (wrong) amount to isolate line check
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(false);
    expect(result.issues.length).toBe(1);
    expect(result.issues[0].type).toBe('line_amount_mismatch');
    expect(result.issues[0].expected).toBe(5000);
    expect(result.issues[0].actual).toBe(4000);
  });

  it('should detect invoice total mismatch', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 8000, // Line sum is 5000
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.type === 'total_mismatch')).toBe(true);
  });

  it('should allow small deviations within tolerance', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 5010, // 100 * 50 = 5000, but 5010 is within 5%
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 5010, // Also within 5% of 5000
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('should reject large deviations beyond tolerance', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 6000, // 100 * 50 = 5000, 20% off
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 5000,
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(false);
  });

  it('should detect gross weight <= net weight', () => {
    const data = createTestShipment({
      gross_weight: 4000,
      net_weight: 5000, // Net can't be greater than gross
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.type === 'weight_inconsistency')).toBe(true);
  });

  it('should pass when gross weight > net weight', () => {
    const data = createTestShipment({
      gross_weight: 5000,
      net_weight: 4000,
    });

    const result = validateNumericConsistency(data);

    expect(result.issues.some((i) => i.type === 'weight_inconsistency')).toBe(false);
  });

  it('should skip checks when fields are null', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: null,
          unit: 'pcs',
          unit_price: null,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: null,
      gross_weight: null,
      net_weight: null,
    });

    const result = validateNumericConsistency(data);

    // No issues because we can't verify without all values
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('should handle multiple line items', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget A',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
        {
          item_description: 'Widget B',
          HS_code: '8481.80',
          quantity: 200,
          unit: 'pcs',
          unit_price: 30,
          amount: 5000, // Should be 6000
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 10000,
    });

    const result = validateNumericConsistency(data);

    expect(result.valid).toBe(false);
    // Line 2 mismatch + potential total mismatch
    expect(result.issues.length).toBeGreaterThanOrEqual(1);
  });

  it('should use custom tolerance when provided', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget',
          HS_code: '8482.10',
          quantity: 100,
          unit: 'pcs',
          unit_price: 50,
          amount: 5200, // 4% off
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
      invoice_total_value: 5200, // 4% off
    });

    // With 5% tolerance: passes
    const result5 = validateNumericConsistency(data, 0.05);
    expect(result5.valid).toBe(true);

    // With 1% tolerance: fails
    const result1 = validateNumericConsistency(data, 0.01);
    expect(result1.valid).toBe(false);
  });
});

describe('sumLineAmounts', () => {
  it('should sum all valid line amounts', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'A',
          HS_code: '0001',
          quantity: 1, unit: 'pcs', unit_price: 100,
          amount: 1000, currency: 'USD', origin_country: 'CN',
        },
        {
          item_description: 'B',
          HS_code: '0002',
          quantity: 1, unit: 'pcs', unit_price: 200,
          amount: 2000, currency: 'USD', origin_country: 'CN',
        },
        {
          item_description: 'C',
          HS_code: '0003',
          quantity: 1, unit: 'pcs', unit_price: 300,
          amount: null, // No amount
          currency: 'USD', origin_country: 'CN',
        },
      ],
    });

    expect(sumLineAmounts(data)).toBe(3000);
  });

  it('should return 0 for empty line items', () => {
    const data = createTestShipment({ line_items: [] });
    expect(sumLineAmounts(data)).toBe(0);
  });
});

describe('computeLineAmount', () => {
  it('should compute quantity x unit_price', () => {
    expect(computeLineAmount(100, 50)).toBe(5000);
    expect(computeLineAmount(0, 100)).toBe(0);
    expect(computeLineAmount(1, 1)).toBe(1);
  });
});
