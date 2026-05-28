/**
 * Supabase storage driver implementation of IStorage.
 */
import { supabase } from './supabaseClient';
import type { IStorage } from './storageAdapter';
import type {
  Document,
  ExtractionRun,
  ShipmentRecord,
  ChecklistRun,
  HumanCorrection,
  ExportFile,
  AuditLog,
  EvaluationExample,
  EvaluationRun
} from '../types';

export class SupabaseStorage implements IStorage {
  // Documents
  async createDocument(doc: Omit<Document, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Document> {
    const { data, error } = await supabase
      .from('documents')
      .insert({
        id: doc.id,
        filename: doc.filename,
        source_type: doc.source_type,
        document_type: doc.document_type,
        raw_text: doc.raw_text,
        ocr_output: doc.ocr_output,
        status: doc.status,
        file_path: doc.file_path,
        mime_type: doc.mime_type,
        file_size: doc.file_size
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createDocument failed: ${error.message}`);
    return data as Document;
  }

  async listDocuments(page: number, limit: number): Promise<{ data: Document[]; count: number }> {
    const offset = (page - 1) * limit;
    const { data, error, count } = await supabase
      .from('documents')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw new Error(`Supabase listDocuments failed: ${error.message}`);
    return {
      data: (data || []) as Document[],
      count: count || 0
    };
  }

  async getDocument(id: string): Promise<Document | null> {
    const { data, error } = await supabase
      .from('documents')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getDocument failed: ${error.message}`);
    return data as Document | null;
  }

  async deleteDocument(id: string): Promise<boolean> {
    const { error } = await supabase
      .from('documents')
      .delete()
      .eq('id', id);

    if (error) throw new Error(`Supabase deleteDocument failed: ${error.message}`);
    return true;
  }

  async updateDocumentStatus(id: string, status: Document['status'], ocrOutput?: any): Promise<Document> {
    const updateObj: any = { status };
    if (ocrOutput !== undefined) {
      updateObj.ocr_output = ocrOutput;
    }
    const { data, error } = await supabase
      .from('documents')
      .update(updateObj)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`Supabase updateDocumentStatus failed: ${error.message}`);
    return data as Document;
  }

  // Extraction Runs
  async createExtractionRun(run: Omit<ExtractionRun, 'id' | 'created_at'> & { id?: string }): Promise<ExtractionRun> {
    const { data, error } = await supabase
      .from('extraction_runs')
      .insert({
        id: run.id,
        document_id: run.document_id,
        provider: run.provider,
        model: run.model,
        raw_model_output: run.raw_model_output,
        parsed_output: run.parsed_output,
        validation_status: run.validation_status,
        error: run.error,
        token_usage: run.token_usage,
        estimated_cost: run.estimated_cost
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createExtractionRun failed: ${error.message}`);
    return data as ExtractionRun;
  }

  async getExtractionRun(id: string): Promise<ExtractionRun | null> {
    const { data, error } = await supabase
      .from('extraction_runs')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getExtractionRun failed: ${error.message}`);
    return data as ExtractionRun | null;
  }

  async listExtractionRuns(documentId: string): Promise<ExtractionRun[]> {
    const { data, error } = await supabase
      .from('extraction_runs')
      .select()
      .eq('document_id', documentId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listExtractionRuns failed: ${error.message}`);
    return (data || []) as ExtractionRun[];
  }

  // Shipment Records
  async createShipmentRecord(record: Omit<ShipmentRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<ShipmentRecord> {
    const { data, error } = await supabase
      .from('shipment_records')
      .insert({
        id: record.id,
        document_id: record.document_id,
        extraction_run_id: record.extraction_run_id,
        current_data: record.current_data,
        source: record.source
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createShipmentRecord failed: ${error.message}`);
    return data as ShipmentRecord;
  }

  async getShipmentRecord(id: string): Promise<ShipmentRecord | null> {
    const { data, error } = await supabase
      .from('shipment_records')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getShipmentRecord failed: ${error.message}`);
    return data as ShipmentRecord | null;
  }

  async getShipmentRecordByDocumentId(documentId: string): Promise<ShipmentRecord | null> {
    const { data, error } = await supabase
      .from('shipment_records')
      .select()
      .eq('document_id', documentId)
      .maybeSingle();

    if (error) throw new Error(`Supabase getShipmentRecordByDocumentId failed: ${error.message}`);
    return data as ShipmentRecord | null;
  }

  async updateShipmentRecord(id: string, currentData: ShipmentRecord['current_data'], source: ShipmentRecord['source']): Promise<ShipmentRecord> {
    const { data, error } = await supabase
      .from('shipment_records')
      .update({
        current_data: currentData,
        source: source
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`Supabase updateShipmentRecord failed: ${error.message}`);
    return data as ShipmentRecord;
  }

  async listShipmentRecords(): Promise<ShipmentRecord[]> {
    const { data, error } = await supabase
      .from('shipment_records')
      .select()
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listShipmentRecords failed: ${error.message}`);
    return (data || []) as ShipmentRecord[];
  }

  // Checklist Runs
  async createChecklistRun(run: Omit<ChecklistRun, 'id' | 'created_at'> & { id?: string }): Promise<ChecklistRun> {
    const { data, error } = await supabase
      .from('checklist_runs')
      .insert({
        id: run.id,
        shipment_record_id: run.shipment_record_id,
        checklist_output: run.checklist_output,
        ready_for_export: run.ready_for_export,
        blocking_error_count: run.blocking_error_count,
        warning_count: run.warning_count
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createChecklistRun failed: ${error.message}`);
    return data as ChecklistRun;
  }

  async getChecklistRun(id: string): Promise<ChecklistRun | null> {
    const { data, error } = await supabase
      .from('checklist_runs')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getChecklistRun failed: ${error.message}`);
    return data as ChecklistRun | null;
  }

  async listChecklistRuns(shipmentRecordId: string): Promise<ChecklistRun[]> {
    const { data, error } = await supabase
      .from('checklist_runs')
      .select()
      .eq('shipment_record_id', shipmentRecordId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listChecklistRuns failed: ${error.message}`);
    return (data || []) as ChecklistRun[];
  }

  // Human Corrections
  async createCorrection(correction: Omit<HumanCorrection, 'id' | 'created_at'> & { id?: string }): Promise<HumanCorrection> {
    const { data, error } = await supabase
      .from('human_corrections')
      .insert({
        id: correction.id,
        shipment_record_id: correction.shipment_record_id,
        previous_data: correction.previous_data,
        corrected_data: correction.corrected_data,
        correction_notes: correction.correction_notes,
        failure_type: correction.failure_type
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createCorrection failed: ${error.message}`);
    return data as HumanCorrection;
  }

  async listCorrections(shipmentRecordId: string): Promise<HumanCorrection[]> {
    const { data, error } = await supabase
      .from('human_corrections')
      .select()
      .eq('shipment_record_id', shipmentRecordId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listCorrections failed: ${error.message}`);
    return (data || []) as HumanCorrection[];
  }

  // Export Files
  async createExportFile(file: Omit<ExportFile, 'id' | 'created_at'> & { id?: string }): Promise<ExportFile> {
    const { data, error } = await supabase
      .from('export_files')
      .insert({
        id: file.id,
        shipment_record_id: file.shipment_record_id,
        checklist_run_id: file.checklist_run_id,
        export_type: file.export_type,
        csv_content: file.csv_content,
        generated_by: file.generated_by
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createExportFile failed: ${error.message}`);
    return data as ExportFile;
  }

  async getExportFile(id: string): Promise<ExportFile | null> {
    const { data, error } = await supabase
      .from('export_files')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getExportFile failed: ${error.message}`);
    return data as ExportFile | null;
  }

  async listExportFiles(shipmentRecordId: string): Promise<ExportFile[]> {
    const { data, error } = await supabase
      .from('export_files')
      .select()
      .eq('shipment_record_id', shipmentRecordId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listExportFiles failed: ${error.message}`);
    return (data || []) as ExportFile[];
  }

  // Audit Logs
  async createAuditLog(log: Omit<AuditLog, 'id' | 'created_at'> & { id?: string }): Promise<AuditLog> {
    const { data, error } = await supabase
      .from('audit_logs')
      .insert({
        id: log.id,
        entity_type: log.entity_type,
        entity_id: log.entity_id,
        action: log.action,
        metadata: log.metadata
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createAuditLog failed: ${error.message}`);
    return data as AuditLog;
  }

  async listAuditLogs(query?: { entityType?: string; entityId?: string; action?: string; limit?: number; offset?: number }): Promise<AuditLog[]> {
    let q = supabase.from('audit_logs').select('*');
    if (query?.entityType) q = q.eq('entity_type', query.entityType);
    if (query?.entityId) q = q.eq('entity_id', query.entityId);
    if (query?.action) q = q.eq('action', query.action);
    
    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? 100;
    
    const { data, error } = await q
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw new Error(`Supabase listAuditLogs failed: ${error.message}`);
    return (data || []) as AuditLog[];
  }

  // Evaluation Examples
  async createExample(example: Omit<EvaluationExample, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationExample> {
    const { data, error } = await supabase
      .from('evaluation_examples')
      .upsert({
        id: example.id,
        name: example.name,
        input_text: example.input_text,
        expected_output: example.expected_output,
        tags: example.tags
      }, { onConflict: 'name' })
      .select()
      .single();

    if (error) throw new Error(`Supabase createExample failed: ${error.message}`);
    return data as EvaluationExample;
  }

  async listExamples(): Promise<EvaluationExample[]> {
    const { data, error } = await supabase
      .from('evaluation_examples')
      .select()
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listExamples failed: ${error.message}`);
    return (data || []) as EvaluationExample[];
  }

  async getExample(id: string): Promise<EvaluationExample | null> {
    const { data, error } = await supabase
      .from('evaluation_examples')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getExample failed: ${error.message}`);
    return data as EvaluationExample | null;
  }

  // Evaluation Runs
  async createEvaluationRun(run: Omit<EvaluationRun, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationRun> {
    const { data, error } = await supabase
      .from('evaluation_runs')
      .insert({
        id: run.id,
        example_id: run.example_id,
        model_output: run.model_output,
        metrics: run.metrics
      })
      .select()
      .single();

    if (error) throw new Error(`Supabase createEvaluationRun failed: ${error.message}`);
    return data as EvaluationRun;
  }

  async listEvaluationRuns(exampleId: string): Promise<EvaluationRun[]> {
    const { data, error } = await supabase
      .from('evaluation_runs')
      .select()
      .eq('example_id', exampleId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Supabase listEvaluationRuns failed: ${error.message}`);
    return (data || []) as EvaluationRun[];
  }

  async getEvaluationRun(id: string): Promise<EvaluationRun | null> {
    const { data, error } = await supabase
      .from('evaluation_runs')
      .select()
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`Supabase getEvaluationRun failed: ${error.message}`);
    return data as EvaluationRun | null;
  }

  async getExtractionMetrics(): Promise<{ totalRuns: number; totalTokens: number; totalCost: number }> {
    const { data, error } = await supabase
      .from('extraction_runs')
      .select('token_usage, estimated_cost');

    if (error) throw new Error(`Supabase getExtractionMetrics failed: ${error.message}`);

    const totalRuns = data?.length || 0;
    let totalTokens = 0;
    let totalCost = 0;
    if (data) {
      for (const run of data) {
        totalTokens += run.token_usage || 0;
        totalCost += Number(run.estimated_cost || 0);
      }
    }
    return { totalRuns, totalTokens, totalCost };
  }
}
