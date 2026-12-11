// ─── Shipment Types ───────────────────────────────────────────────────

export interface LineItem {
  item_description: string | null;
  HS_code: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  amount: number | null;
  currency: string | null;
  origin_country: string | null;
}

export interface FieldEvidence {
  value: string | number | null;
  confidence: number;
  evidence_text: string | null;
  page: number | null;
  bbox: number[] | null;
}

export interface ShipmentRecord {
  id?: string;
  document_id?: string;
  extraction_run_id?: string | null;
  document_type: string | null;
  document_subtype: string | null;
  job_number: string | null;
  shipment_reference: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  invoice_currency: string | null;
  invoice_total_value: number | null;
  supplier_name: string | null;
  buyer_name: string | null;
  importer_name: string | null;
  consignee_name: string | null;
  notify_party: string | null;
  BL_number: string | null;
  MBL_number: string | null;
  HBL_number: string | null;
  container_numbers: string[];
  seal_numbers: string[];
  vessel_name: string | null;
  voyage_number: string | null;
  ETA: string | null;
  ETD: string | null;
  port_of_loading: string | null;
  port_of_discharge: string | null;
  place_of_delivery: string | null;
  free_days: number | null;
  last_free_day: string | null;
  gross_weight: number | null;
  net_weight: number | null;
  package_count: number | null;
  package_type: string | null;
  country_of_origin: string | null;
  incoterm: string | null;
  line_items: LineItem[];
  risk_flags: string[];
  missing_fields: string[];
  conflicting_fields: string[];
  human_review_required: boolean;
  human_review_reason: string | null;
  confidence: { overall: number; field_level: Record<string, number> };
  evidence: { field_level: Record<string, FieldEvidence> };
}

// ─── Document ─────────────────────────────────────────────────────────

export interface Document {
  id: string;
  filename: string;
  source_type: 'pdf' | 'image' | 'excel' | 'text' | 'email' | 'csv';
  document_type: string | null;
  raw_text: string | null;
  ocr_output: string | null;
  status: 'pending' | 'processing' | 'needs_review' | 'export_ready' | 'exported' | 'failed';
  created_at: string;
  updated_at: string;
}

// ─── Extraction ───────────────────────────────────────────────────────

export interface ExtractionRun {
  id: string;
  document_id: string;
  provider: string;
  model: string;
  raw_model_output: string;
  parsed_output: ShipmentRecord;
  validation_status: 'pending' | 'valid' | 'invalid' | 'retry_failed';
  error: string | null;
  token_usage: number;
  estimated_cost: number;
  created_at: string;
}

export interface ExtractionRunResponse {
  extractionRun: ExtractionRun;
  shipmentRecord: ShipmentRecord;
}


// ─── Checklist ────────────────────────────────────────────────────────

export interface ChecklistItem {
  id: string;
  category: string;
  label: string;
  status: 'pass' | 'fail' | 'warning';
  reason: string;
  field_refs: string[];
  severity: 'low' | 'medium' | 'high' | 'blocking';
}

export interface ValidationError {
  code: string;
  message: string;
  severity: 'blocking';
  field?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  severity: 'warning' | 'high';
  field?: string;
}

export interface ChecklistOutput {
  ready_for_export: boolean;
  blocking_errors: ValidationError[];
  warnings: ValidationWarning[];
  checklist: ChecklistItem[];
  canopus_export: {
    allowed: boolean;
    reason: string;
    csv_preview: string | null;
  };
}

export interface ChecklistRun {
  id: string;
  shipment_record_id: string;
  checklist_output: ChecklistOutput;
  ready_for_export: boolean;
  blocking_error_count: number;
  warning_count: number;
  created_at: string;
}

// ─── Export ───────────────────────────────────────────────────────────

export interface ExportFile {
  id: string;
  shipment_record_id: string;
  checklist_run_id: string;
  export_type: string;
  csv_content: string;
  generated_by: string;
  created_at: string;
}

// ─── Audit ────────────────────────────────────────────────────────────

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// ─── Evaluation ───────────────────────────────────────────────────────

export interface EvaluationExample {
  id: string;
  name: string;
  input_text: string;
  expected_output: ShipmentRecord;
  tags: string[];
  created_at: string;
}

export interface EvaluationRun {
  id: string;
  example_id: string;
  model_output: ShipmentRecord;
  metrics: Record<string, number>;
  created_at: string;
}

// ─── API Response ─────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ─── Upload Form Data ─────────────────────────────────────────────────

export interface UploadPayload {
  file?: File;
  pasted_text?: string;
  document_type?: string;
}

// ─── Correction ───────────────────────────────────────────────────────

export interface CorrectionPayload {
  shipment_record_id: string;
  corrected_data: Partial<ShipmentRecord>;
  correction_notes?: string;
};

// ─── Import Workflow MVP (minimal isolated client types) ────────────────
export interface ImportLineItem {
  invoiceNo?: string | null;
  itemNo?: string | number | null;
  productDescription?: string | null;
  qty?: number | null;
  qtyUnit?: string | null;
  unitPrice?: number | null;
  ritc?: string | null;
  cth?: string | null;
  countryOfOrigin?: string | null;
  manufacturerName?: string | null;
  item_description?: string | null;
  HS_code?: string | null;
  quantity?: number | null;
  unit?: string | null;
  unit_price?: number | null;
  amount?: number | null;
  currency?: string | null;
  [key: string]: any;
}

export interface MatchCandidate {
  master: Record<string, any>;
  score: number;
  reasons: string[];
}

export interface BatchMatchResult {
  item: ImportLineItem;
  candidates: MatchCandidate[];
  confidence: 'high' | 'medium' | 'review';
  reasons: string[];
}

export type ResolvedImportRow = Record<string, any>;
