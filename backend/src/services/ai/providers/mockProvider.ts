/**
 * Mock extraction provider for testing and local development.
 */
import type { ExtractionInput, ExtractionResult, ExtractionProvider, ShipmentData } from '../../../types';

function createCompleteValidShipment(): ShipmentData {
  return {
    document_type: 'invoice', document_subtype: 'commercial_invoice',
    job_number: 'JOB-2026-0542', shipment_reference: 'REF-SH-88321',
    invoice_number: 'INV-2026-00847', invoice_date: '2026-05-15',
    invoice_currency: 'USD', invoice_total_value: 48750.00,
    supplier_name: 'Shanghai Precision Manufacturing Co., Ltd.',
    buyer_name: 'Global Trade Solutions Inc.',
    importer_name: 'Global Trade Solutions Inc.',
    consignee_name: 'Midwest Distribution Center LLC',
    notify_party: 'Midwest Distribution Center LLC',
    BL_number: 'HBL-SHA-20260515-001', MBL_number: 'MBL-COSCO-991247',
    HBL_number: 'HBL-SHA-20260515-001',
    container_numbers: ['TCNU-7742150', 'FSCU-3388912'],
    seal_numbers: ['SL-449201', 'SL-449202'],
    vessel_name: 'COSCO SHIPPING GALAXY', voyage_number: '2615E',
    ETA: '2026-06-02', ETD: '2026-05-18',
    port_of_loading: 'Shanghai, CN', port_of_discharge: 'Los Angeles, US',
    place_of_delivery: 'Chicago, IL',
    free_days: 14, last_free_day: '2026-06-16',
    gross_weight: 18420, net_weight: 17100,
    package_count: 840, package_type: 'Cartons',
    country_of_origin: 'CN', incoterm: 'CIF',
    line_items: [
      { item_description: 'Precision Ball Bearings 6205-2RS', HS_code: '8482.10', quantity: 5000, unit: 'pcs', unit_price: 2.50, amount: 12500.00, currency: 'USD', origin_country: 'CN' },
      { item_description: 'Hydraulic Cylinder Assembly HC-400', HS_code: '8412.21', quantity: 120, unit: 'pcs', unit_price: 85.00, amount: 10200.00, currency: 'USD', origin_country: 'CN' },
      { item_description: 'Stainless Steel Fastener Kit M8x40', HS_code: '7318.15', quantity: 10000, unit: 'sets', unit_price: 1.25, amount: 12500.00, currency: 'USD', origin_country: 'CN' },
      { item_description: 'Industrial Valve Assembly VA-200', HS_code: '8481.80', quantity: 200, unit: 'pcs', unit_price: 67.75, amount: 13550.00, currency: 'USD', origin_country: 'CN' },
    ],
    risk_flags: [], missing_fields: [], conflicting_fields: [],
    human_review_required: true, human_review_reason: 'Standard AI extraction review required',
    confidence: { overall: 0.92, field_level: { invoice_number: 0.98, BL_number: 0.96, container_numbers: 0.94, invoice_total_value: 0.97, invoice_currency: 0.99, supplier_name: 0.95, consignee_name: 0.93, ETA: 0.88, gross_weight: 0.91, line_items: 0.90 } },
    evidence: {
      field_level: {
        invoice_number: { value: 'INV-2026-00847', confidence: 0.98, evidence_text: 'Invoice No: INV-2026-00847', page: 1, bbox: [120, 85, 340, 105] },
        BL_number: { value: 'HBL-SHA-20260515-001', confidence: 0.96, evidence_text: 'Bill of Lading No: HBL-SHA-20260515-001', page: 1, bbox: [120, 210, 420, 230] },
        invoice_total_value: { value: '48750.00', confidence: 0.97, evidence_text: 'TOTAL: USD 48,750.00', page: 2, bbox: [450, 620, 560, 640] },
      }
    },
  };
}

function createMissingCriticalShipment(): ShipmentData {
  return {
    document_type: 'invoice', document_subtype: 'commercial_invoice',
    job_number: null, shipment_reference: null,
    invoice_number: null, invoice_date: '2026-05-15',
    invoice_currency: null, invoice_total_value: null,
    supplier_name: 'Shanghai Precision Manufacturing Co., Ltd.',
    buyer_name: null, importer_name: null, consignee_name: null,
    notify_party: null, BL_number: null, MBL_number: null, HBL_number: null,
    container_numbers: [], seal_numbers: [],
    vessel_name: 'COSCO SHIPPING GALAXY', voyage_number: '2615E',
    ETA: null, ETD: null,
    port_of_loading: 'Shanghai, CN', port_of_discharge: 'Los Angeles, US',
    place_of_delivery: null, free_days: null, last_free_day: null,
    gross_weight: 18420, net_weight: 17100,
    package_count: 840, package_type: 'Cartons',
    country_of_origin: 'CN', incoterm: null,
    line_items: [
      { item_description: 'Precision Ball Bearings 6205-2RS', HS_code: null, quantity: 5000, unit: 'pcs', unit_price: 2.50, amount: 12500.00, currency: 'USD', origin_country: 'CN' },
    ],
    risk_flags: ['invoice_number_missing', 'BL_number_missing', 'container_number_missing', 'invoice_value_missing', 'currency_missing', 'eta_missing', 'HS_code_missing', 'missing_mandatory_customs_field'],
    missing_fields: ['invoice_number', 'invoice_currency', 'invoice_total_value', 'BL_number', 'container_numbers', 'supplier_name', 'importer_name', 'consignee_name'],
    conflicting_fields: [],
    human_review_required: true, human_review_reason: 'Multiple critical fields missing. Manual review required.',
    confidence: { overall: 0.45, field_level: { supplier_name: 0.82, vessel_name: 0.78, gross_weight: 0.70 } },
    evidence: { 
      field_level: {
        supplier_name: { value: 'Shanghai Precision Manufacturing Co., Ltd.', confidence: 0.82, evidence_text: 'From: Shanghai Precision Manufacturing Co., Ltd.', page: 1, bbox: [50, 30, 400, 50] } 
      }
    },
  };
}

function createNumericMismatchShipment(): ShipmentData {
  const base = createCompleteValidShipment();
  base.line_items[1].amount = 9800.00; // should be 10200
  base.invoice_total_value = 49500.00; // doesn't match sum
  base.risk_flags = ['charges_unclear'];
  base.human_review_reason = 'Numeric inconsistencies detected.';
  base.confidence.overall = 0.78;
  return base;
}

function createLowConfidenceShipment(): ShipmentData {
  const base = createCompleteValidShipment();
  base.confidence.overall = 0.35;
  base.confidence.field_level = { invoice_number: 0.40, BL_number: 0.30, container_numbers: 0.25, invoice_total_value: 0.50, invoice_currency: 0.35, supplier_name: 0.45, consignee_name: 0.28, ETA: 0.20, gross_weight: 0.42, line_items: 0.30 };
  base.risk_flags = ['low_ocr_quality', 'human_review_required'];
  base.human_review_reason = 'Low OCR confidence across all fields.';
  return base;
}

function createConflictingShipment(): ShipmentData {
  const base = createCompleteValidShipment();
  base.conflicting_fields = ['invoice_total_value', 'BL_number'];
  base.risk_flags = ['conflicting_invoice_values', 'conflicting_container_numbers'];
  base.human_review_reason = 'Conflicting values detected.';
  return base;
}

const MOCK_SCENARIOS: Record<string, () => ShipmentData> = {
  complete_valid: createCompleteValidShipment,
  missing_critical: createMissingCriticalShipment,
  numeric_mismatch: createNumericMismatchShipment,
  low_confidence: createLowConfidenceShipment,
  conflicting: createConflictingShipment,
};

export const mockProvider: ExtractionProvider = {
  name: 'mock',
  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    const scenarioName = (input.options?.scenario as string) ?? 'complete_valid';
    const generator = MOCK_SCENARIOS[scenarioName] ?? MOCK_SCENARIOS['complete_valid'];
    const shipmentData = generator();
    const delay = typeof input.options?.delayMs === 'number' ? input.options.delayMs : 50;
    await new Promise((r) => setTimeout(r, delay));
    return {
      rawOutput: JSON.stringify(shipmentData, null, 2),
      parsedOutput: shipmentData,
      confidence: shipmentData.confidence,
      evidence: shipmentData.evidence,
      usage: { input_tokens: 4200, output_tokens: 1800, total_tokens: 6000 },
      errors: [],
    };
  },
};

export async function mockExtract(scenario: string = 'complete_valid', delayMs: number = 50): Promise<ExtractionResult> {
  return mockProvider.extract({ documentId: 'mock-doc-001', rawText: `Mock text for ${scenario}`, options: { scenario, delayMs } });
}

export function getAvailableScenarios(): string[] {
  return Object.keys(MOCK_SCENARIOS);
}
