/**
 * Unit tests for shipment schema validation.
 */

import { describe, it, expect } from 'vitest';
import { validateShipmentSchema } from '../src/services/validation/shipmentSchema';
import type { ShipmentData } from '../src/types';

function createValidShipment(): ShipmentData {
  return {
    document_type: 'invoice',
    document_subtype: 'commercial_invoice',
    job_number: 'JOB-001',
    shipment_reference: 'REF-001',
    invoice_number: 'INV-001',
    invoice_date: '2026-05-15',
    invoice_currency: 'USD',
    invoice_total_value: 10000,
    supplier_name: 'Supplier Co.',
    buyer_name: 'Buyer Co.',
    importer_name: 'Importer Co.',
    consignee_name: 'Consignee Co.',
    notify_party: 'Notify Co.',
    BL_number: 'BL-001',
    MBL_number: 'MBL-001',
    HBL_number: 'HBL-001',
    container_numbers: ['CONT-001'],
    seal_numbers: ['SEAL-001'],
    vessel_name: 'MV Vessel',
    voyage_number: 'V001',
    ETA: '2026-06-01',
    ETD: '2026-05-20',
    port_of_loading: 'Shanghai',
    port_of_discharge: 'Los Angeles',
    place_of_delivery: 'Chicago',
    free_days: 14,
    last_free_day: '2026-06-15',
    gross_weight: 5000,
    net_weight: 4500,
    package_count: 100,
    package_type: 'Cartons',
    country_of_origin: 'CN',
    incoterm: 'CIF',
    line_items: [
      {
        item_description: 'Widget A',
        HS_code: '8482.10',
        quantity: 500,
        unit: 'pcs',
        unit_price: 10,
        amount: 5000,
        currency: 'USD',
        origin_country: 'CN',
      },
    ],
    risk_flags: [],
    missing_fields: [],
    conflicting_fields: [],
    human_review_required: true,
    human_review_reason: null,
    confidence: { overall: 0.9, field_level: { invoice_number: 0.95 } },
    evidence: {
      field_level: {
        invoice_number: {
          value: 'INV-001',
          confidence: 0.95,
          evidence_text: 'Invoice No: INV-001',
          page: 1,
          bbox: null,
        },
      }
    },
  };
}

describe('shipmentSchema validation', () => {
  it('should pass for a valid complete shipment', () => {
    const data = createValidShipment();
    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.errors).toHaveLength(0);
  });

  it('should pass with null fields (they are nullable)', () => {
    const data = createValidShipment();
    data.invoice_date = null;
    data.buyer_name = null;
    data.notify_party = null;

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(true);
  });

  it('should fail when line_items is not an array', () => {
    const data = createValidShipment();
    (data as any).line_items = 'not an array';

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('should fail when confidence is missing', () => {
    const data = createValidShipment();
    (data as any).confidence = null;

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(false);
  });

  it('should fail when confidence.overall is out of range', () => {
    const data = createValidShipment();
    data.confidence.overall = 1.5;

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(false);
  });

  it('should fail when container_numbers contains non-strings', () => {
    const data = createValidShipment();
    (data.container_numbers as any) = [123, 'CONT-001'];

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(false);
  });

  it('should allow empty line_items array', () => {
    const data = createValidShipment();
    data.line_items = [];

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(true);
  });

  it('should reject unknown document_type enum value', () => {
    const data = createValidShipment();
    (data as any).document_type = 'unknown_type';

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(false);
  });

  it('should allow empty evidence object', () => {
    const data = createValidShipment();
    data.evidence = { field_level: {} };

    const result = validateShipmentSchema(data);
    expect(result.valid).toBe(true);
  });

  it('should fail with completely invalid input', () => {
    const result = validateShipmentSchema('not an object');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
