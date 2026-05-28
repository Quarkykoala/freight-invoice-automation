/**
 * Shared type definitions for the freight invoice automation backend.
 */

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

export interface ConfidenceInfo {
  overall: number;
  field_level: Record<string, number>;
}

export interface EvidenceEntry {
  value: string | number | null;
  confidence: number;
  evidence_text: string | null;
  page: number | null;
  bbox: [number, number, number, number] | null;
}

export interface EvidenceInfo {
  field_level: Record<string, EvidenceEntry>;
}

export interface ShipmentData {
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
  confidence: ConfidenceInfo;
  evidence: EvidenceInfo;
}

export interface ExtractionInput {
  documentId: string;
  rawText: string;
  filePath?: string;
  documentTypeHint?: string;
  schema?: string;
  options?: Record<string, unknown>;
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

export interface ExtractionResult {
  rawOutput: string;
  parsedOutput: ShipmentData;
  confidence: ConfidenceInfo;
  evidence: EvidenceInfo;
  usage: TokenUsage | null;
  errors: string[];
}

export interface ExtractionProvider {
  name: string;
  extract(input: ExtractionInput): Promise<ExtractionResult>;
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

export interface ChecklistItem {
  id: string;
  category: string;
  label: string;
  status: 'pass' | 'fail' | 'warning';
  reason: string;
  field_refs: string[];
  severity: 'low' | 'medium' | 'high' | 'blocking';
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

export interface Conflict {
  field: string;
  values: { source: string; value: unknown }[];
  description: string;
}

export interface NumericIssue {
  type: 'line_amount_mismatch' | 'total_mismatch' | 'weight_inconsistency';
  lineIndex?: number;
  expected: number;
  actual: number;
  tolerance_pct: number;
  message: string;
}

export interface ValidationConfig {
  etaNearDays: number;
  numericTolerancePct: number;
  hsCodeMissingSeverity: 'blocking' | 'warning';
  missingPartySeverity: 'blocking' | 'warning';
}

// ─── Database Entities ───────────────────────────────────────────────────

export interface Document {
  id: string;
  filename: string;
  source_type: 'pdf' | 'image' | 'excel' | 'text' | 'email' | 'csv';
  document_type: string | null;
  raw_text: string | null;
  ocr_output: any | null;
  status: 'pending' | 'processing' | 'needs_review' | 'export_ready' | 'exported' | 'failed';
  created_at: string;
  updated_at: string;
  file_path?: string | null;
  mime_type?: string | null;
  file_size?: number | null;
}

export interface ExtractionRun {
  id: string;
  document_id: string;
  provider: string;
  model: string;
  raw_model_output: string | null;
  parsed_output: ShipmentData;
  validation_status: 'pending' | 'valid' | 'invalid' | 'retry_failed';
  error: string | null;
  token_usage: number | null;
  estimated_cost: number | null;
  created_at: string;
}

export interface ShipmentRecord {
  id: string;
  document_id: string;
  extraction_run_id: string | null;
  current_data: ShipmentData;
  source: 'ai' | 'human_correction';
  created_at: string;
  updated_at: string;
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

export interface HumanCorrection {
  id: string;
  shipment_record_id: string;
  previous_data: ShipmentData;
  corrected_data: ShipmentData;
  correction_notes: string | null;
  failure_type: string | null;
  created_at: string;
}

export interface ExportFile {
  id: string;
  shipment_record_id: string;
  checklist_run_id: string | null;
  export_type: string;
  csv_content: string;
  generated_by: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  metadata: any | null;
  created_at: string;
}

export interface EvaluationExample {
  id: string;
  name: string;
  input_text: string;
  expected_output: ShipmentData;
  tags: string[];
  created_at: string;
}

export interface EvaluationRun {
  id: string;
  example_id: string;
  model_output: ShipmentData;
  metrics: EvalMetrics;
  created_at: string;
}

export interface EvalMetrics {
  field_accuracy: number;
  json_valid: boolean;
  critical_field_recall: number;
  human_correction_rate: number;
  overall_score: number;
}

export interface FieldComparison {
  field: string;
  expected: unknown;
  actual: unknown;
  match: boolean;
}
