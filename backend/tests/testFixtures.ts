// Test fixtures for checklist and validation tests
import type { ShipmentData } from '../src/types';

export function createTestShipment(overrides: Partial<ShipmentData> = {}): ShipmentData {
  const base: ShipmentData = {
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
          bbox: [0, 0, 100, 20],
        },
      }
    },
  };

  return {
    ...base,
    ...overrides,
  };
}

export function createMissingCriticalShipment(): ShipmentData {
  const base = createTestShipment();
  return {
    ...base,
    invoice_number: null,
    BL_number: null,
    container_numbers: [],
  };
}

export function createUnknownDocTypeShipment(): ShipmentData {
  const base = createTestShipment();
  return {
    ...base,
    document_type: 'unknown_doc_type',
  };
}
