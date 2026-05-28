/**
 * Zod schema for the canonical shipment JSON.
 */
import { z } from 'zod';

export const lineItemSchema = z.object({
  item_description: z.nullable(z.string()),
  HS_code: z.nullable(z.string()),
  quantity: z.nullable(z.number()),
  unit: z.nullable(z.string()),
  unit_price: z.nullable(z.number()),
  amount: z.nullable(z.number()),
  currency: z.nullable(z.string()),
  origin_country: z.nullable(z.string()),
});

export const confidenceSchema = z.object({
  overall: z.number().min(0).max(1),
  field_level: z.record(z.string(), z.number().min(0).max(1)),
});

export const evidenceEntrySchema = z.object({
  value: z.nullable(z.union([z.string(), z.number()])),
  confidence: z.number().min(0).max(1),
  evidence_text: z.nullable(z.string()),
  page: z.nullable(z.number()),
  bbox: z.nullable(z.tuple([z.number(), z.number(), z.number(), z.number()])),
});

export const evidenceSchema = z.object({
  field_level: z.record(z.string(), evidenceEntrySchema),
});

export const shipmentSchema = z.object({
  document_type: z.enum(['invoice', 'bill_of_lading', 'packing_list', 'noa', 'master_file', 'email']),
  document_subtype: z.nullable(z.string()),
  job_number: z.nullable(z.string()),
  shipment_reference: z.nullable(z.string()),
  invoice_number: z.nullable(z.string()),
  invoice_date: z.nullable(z.string()),
  invoice_currency: z.nullable(z.string()),
  invoice_total_value: z.nullable(z.number()),
  supplier_name: z.nullable(z.string()),
  buyer_name: z.nullable(z.string()),
  importer_name: z.nullable(z.string()),
  consignee_name: z.nullable(z.string()),
  notify_party: z.nullable(z.string()),
  BL_number: z.nullable(z.string()),
  MBL_number: z.nullable(z.string()),
  HBL_number: z.nullable(z.string()),
  container_numbers: z.array(z.string()),
  seal_numbers: z.array(z.string()),
  vessel_name: z.nullable(z.string()),
  voyage_number: z.nullable(z.string()),
  ETA: z.nullable(z.string()),
  ETD: z.nullable(z.string()),
  port_of_loading: z.nullable(z.string()),
  port_of_discharge: z.nullable(z.string()),
  place_of_delivery: z.nullable(z.string()),
  free_days: z.nullable(z.number()),
  last_free_day: z.nullable(z.string()),
  gross_weight: z.nullable(z.number()),
  net_weight: z.nullable(z.number()),
  package_count: z.nullable(z.number()),
  package_type: z.nullable(z.string()),
  country_of_origin: z.nullable(z.string()),
  incoterm: z.nullable(z.string()),
  line_items: z.array(lineItemSchema),
  risk_flags: z.array(z.string()),
  missing_fields: z.array(z.string()),
  conflicting_fields: z.array(z.string()),
  human_review_required: z.boolean(),
  human_review_reason: z.nullable(z.string()),
  confidence: confidenceSchema,
  evidence: evidenceSchema,
});

export type ShipmentSchema = z.infer<typeof shipmentSchema>;

export function validateShipmentSchema(raw: unknown): { valid: boolean; data: ShipmentSchema | null; errors: string[] } {
  const result = shipmentSchema.safeParse(raw);
  if (result.success) return { valid: true, data: result.data, errors: [] };
  const errors: string[] = [];
  const flat = result.error.flatten();
  if (flat.formErrors.length) errors.push(...flat.formErrors);
  for (const [field, fieldErrors] of Object.entries(flat.fieldErrors)) {
    for (const msg of fieldErrors as string[]) errors.push(`${field}: ${msg}`);
  }
  return { valid: false, data: null, errors };
}
