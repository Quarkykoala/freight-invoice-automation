/**
 * AI prompt templates for document extraction.
 * The extraction prompt instructs GLM-5.1 to produce strict, evidence-backed shipment JSON.
 */

export const SYSTEM_PROMPT = `You are a freight and customs document extraction specialist.
Your task is to extract structured shipment data from document text with maximum accuracy and zero hallucination.

CRITICAL RULES:
1. Return ONLY valid JSON. No markdown, no explanation, no code fences.
2. NEVER hallucinate or infer field values. If a field is not clearly present in the source text, set it to null.
3. For absent fields, use null (not empty string, not "N/A", not "unknown").
4. Include missing_fields array listing every critical field that is null or absent.
5. Include conflicting_fields array if you detect any contradictions in the source.
6. Include evidence_text for every extracted field showing the exact source text it came from.
7. Line items MUST remain an array. Do not flatten or summarize them.
8. Preserve currency codes (USD, EUR, CNY, etc.) and units (kg, lbs, CBM, etc.) exactly as written.
9. Do NOT calculate any fields (like totals, weights, amounts) unless the source explicitly states them.
10. Flag uncertainty: if you are unsure about a value, still extract it but lower the confidence and note it in human_review_reason.
11. If the document type cannot be determined, set document_type to null and flag it.
12. Do not guess dates, numbers, or codes from partial information.`;

export const EXTRACTION_PROMPT = `Extract structured shipment data from the following document text.

${SYSTEM_PROMPT}

DOCUMENT TEXT:
---
{{DOCUMENT_TEXT}}
---

Return the result as a JSON object matching this exact schema:

{
  "document_type": null | "invoice" | "bill_of_lading" | "packing_list" | "noa" | "master_file" | "email",
  "document_subtype": null | string,
  "job_number": null | string,
  "shipment_reference": null | string,
  "invoice_number": null | string,
  "invoice_date": null | string (ISO date or as written),
  "invoice_currency": null | string (3-letter ISO code),
  "invoice_total_value": null | number,
  "supplier_name": null | string,
  "buyer_name": null | string,
  "importer_name": null | string,
  "consignee_name": null | string,
  "notify_party": null | string,
  "BL_number": null | string,
  "MBL_number": null | string,
  "HBL_number": null | string,
  "container_numbers": [] | [string, ...],
  "seal_numbers": [] | [string, ...],
  "vessel_name": null | string,
  "voyage_number": null | string,
  "ETA": null | string (ISO date or as written),
  "ETD": null | string (ISO date or as written),
  "port_of_loading": null | string,
  "port_of_discharge": null | string,
  "place_of_delivery": null | string,
  "free_days": null | number,
  "last_free_day": null | string,
  "gross_weight": null | number,
  "net_weight": null | number,
  "package_count": null | number,
  "package_type": null | string,
  "country_of_origin": null | string (2-letter ISO code),
  "incoterm": null | string (e.g., FOB, CIF, EXW),
  "line_items": [
    {
      "item_description": null | string,
      "HS_code": null | string,
      "quantity": null | number,
      "unit": null | string,
      "unit_price": null | number,
      "amount": null | number,
      "currency": null | string,
      "origin_country": null | string
    }
  ],
  "risk_flags": [] | string[],
  "missing_fields": [] | string[],
  "conflicting_fields": [] | string[],
  "human_review_required": true,
  "human_review_reason": null | string,
  "confidence": {
    "overall": 0.0 | number (0-1),
    "field_level": {} | { "field_name": 0.0-1.0 }
  },
  "evidence": {} | {
    "field_name": {
      "value": null | string | number,
      "confidence": 0.0-1.0,
      "evidence_text": "exact source text",
      "page": null | number,
      "bbox": null | [x1, y1, x2, y2]
    }
  }
}

IMPORTANT:
- critical fields for missing_fields check: invoice_number, BL_number, container_numbers, invoice_total_value, invoice_currency, supplier_name, importer_name, consignee_name, document_type
- If any critical field is null, add its name to missing_fields
- If you detect any contradictions (e.g., different invoice totals in different places), add the field name to conflicting_fields and explain in human_review_reason
- Set human_review_required to true always (human must review all AI extractions)
- confidence.overall should reflect your overall certainty (0.0 to 1.0)
- field_level confidence should be per-field confidence scores
- evidence must include the exact source text snippet for every field you extracted`;

/**
 * Builds the extraction prompt by replacing the document text placeholder.
 */
export function buildExtractionPrompt(documentText: string): string {
  return EXTRACTION_PROMPT.replace('{{DOCUMENT_TEXT}}', documentText);
}

/**
 * System prompt used as the system message for GLM-5.1 calls.
 */
export function getSystemPrompt(): string {
  return SYSTEM_PROMPT;
}
