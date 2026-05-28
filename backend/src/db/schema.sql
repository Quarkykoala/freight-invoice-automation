-- Database schema for Freight/Customs Invoice Automation
-- Supabase-compatible Postgres

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- Documents: Original uploaded files
-- ============================================
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  filename TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('pdf', 'image', 'excel', 'text', 'email', 'csv')),
  document_type TEXT, -- invoice, bl, packing_list, noa, etc.
  raw_text TEXT,
  ocr_output JSONB,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'extracted', 'reviewed', 'exported', 'failed')),
  file_path TEXT,
  mime_type TEXT,
  file_size INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Extraction Runs: Each AI extraction attempt
-- ============================================
CREATE TABLE extraction_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'glm-ocr+glm-5.1', 'mock', etc.
  model TEXT NOT NULL,
  raw_model_output TEXT,
  parsed_output JSONB,
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending', 'valid', 'invalid', 'retry_failed')),
  error TEXT,
  token_usage INTEGER,
  estimated_cost DECIMAL(10, 6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_extraction_runs_document_id ON extraction_runs(document_id);

-- ============================================
-- Shipment Records: Canonical shipment data
-- ============================================
CREATE TABLE shipment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  extraction_run_id UUID REFERENCES extraction_runs(id),
  current_data JSONB NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'human_correction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shipment_records_document_id ON shipment_records(document_id);
CREATE INDEX idx_shipment_records_extraction_run_id ON shipment_records(extraction_run_id);

-- ============================================
-- Checklist Runs: Validation checklist output
-- ============================================
CREATE TABLE checklist_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_record_id UUID NOT NULL REFERENCES shipment_records(id) ON DELETE CASCADE,
  checklist_output JSONB NOT NULL,
  ready_for_export BOOLEAN NOT NULL DEFAULT FALSE,
  blocking_error_count INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_checklist_runs_shipment_record_id ON checklist_runs(shipment_record_id);

-- ============================================
-- Human Corrections: Field-level corrections
-- ============================================
CREATE TABLE human_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_record_id UUID NOT NULL REFERENCES shipment_records(id) ON DELETE CASCADE,
  previous_data JSONB NOT NULL,
  corrected_data JSONB NOT NULL,
  correction_notes TEXT,
  failure_type TEXT, -- 'missing_field', 'incorrect_value', 'conflict_resolution', etc.
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_human_corrections_shipment_record_id ON human_corrections(shipment_record_id);

-- ============================================
-- Export Files: Generated Canopus CSVs
-- ============================================
CREATE TABLE export_files (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_record_id UUID NOT NULL REFERENCES shipment_records(id) ON DELETE CASCADE,
  checklist_run_id UUID REFERENCES checklist_runs(id),
  export_type TEXT NOT NULL DEFAULT 'canopus_csv',
  csv_content TEXT NOT NULL,
  generated_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_export_files_shipment_record_id ON export_files(shipment_record_id);
CREATE INDEX idx_export_files_checklist_run_id ON export_files(checklist_run_id);

-- ============================================
-- Audit Logs: Complete audit trail
-- ============================================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entity_type TEXT NOT NULL, -- 'document', 'extraction_run', 'shipment_record', 'checklist_run', 'human_correction', 'export_file'
  entity_id UUID NOT NULL,
  action TEXT NOT NULL, -- 'created', 'updated', 'validated', 'corrected', 'exported', 'error', etc.
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- ============================================
-- Evaluation Examples: Test fixtures for benchmarking
-- ============================================
CREATE TABLE evaluation_examples (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  input_text TEXT NOT NULL,
  expected_output JSONB NOT NULL,
  tags TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- Evaluation Runs: Benchmark results
-- ============================================
CREATE TABLE evaluation_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  example_id UUID NOT NULL REFERENCES evaluation_examples(id) ON DELETE CASCADE,
  model_output JSONB,
  metrics JSONB, -- { field_accuracy, json_valid, critical_field_recall, human_correction_rate }
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_evaluation_runs_example_id ON evaluation_runs(example_id);

-- ============================================
-- Update timestamp triggers
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shipment_records_updated_at
  BEFORE UPDATE ON shipment_records
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
