import axios, { type AxiosInstance } from 'axios';
import type {
  ApiResponse,
  Document,
  ExtractionRun,
  ExtractionRunResponse,
  ChecklistRun,
  ExportFile,
  EvaluationExample,
  EvaluationRun,
  ShipmentRecord,
} from './types';

const apiClient: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api',
  headers: { 'Content-Type': 'application/json' },
});

// ─── Documents ────────────────────────────────────────────────────────

export async function listDocuments(): Promise<ApiResponse<Document[]>> {
  const { data } = await apiClient.get<ApiResponse<Document[]>>('/documents');
  return data;
}

export async function getDocument(id: string): Promise<ApiResponse<Document>> {
  const { data } = await apiClient.get<ApiResponse<Document>>(`/documents/${id}`);
  return data;
}

export async function uploadDocument(
  file: File,
  documentType?: string,
  pastedText?: string,
): Promise<ApiResponse<Document>> {
  const formData = new FormData();
  formData.append('file', file);
  if (documentType) formData.append('document_type', documentType);
  if (pastedText) formData.append('pasted_text', pastedText);

  // Targets POST /api/documents in accordance with canonical API contract
  const { data } = await apiClient.post<ApiResponse<Document>>('/documents', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function deleteDocument(id: string): Promise<ApiResponse<null>> {
  const { data } = await apiClient.delete<ApiResponse<null>>(`/documents/${id}`);
  return data;
}

// ─── Extraction ───────────────────────────────────────────────────────

export async function runExtraction(
  documentId: string,
  documentType?: string,
): Promise<ApiResponse<ExtractionRunResponse>> {
  const { data } = await apiClient.post<ApiResponse<{ extractionRun: ExtractionRun; shipmentRecord: any }>>('/extraction/run', {
    documentId,
    options: {
      useMock: true,
      scenario: 'complete_valid',
      documentTypeHint: documentType
    }
  });

  if (data.success && data.data) {
    const rawShipment = data.data.shipmentRecord;
    const flatRecord: ShipmentRecord = {
      id: rawShipment.id,
      document_id: rawShipment.document_id,
      extraction_run_id: rawShipment.extraction_run_id,
      ...rawShipment.current_data,
    };
    return {
      success: true,
      data: {
        extractionRun: data.data.extractionRun,
        shipmentRecord: flatRecord,
      }
    };
  }
  return {
    success: false,
    error: data.error
  };
}

export async function getExtractionRun(
  runId: string,
): Promise<ApiResponse<ExtractionRun>> {
  const { data } = await apiClient.get<ApiResponse<ExtractionRun>>(`/extraction/runs/${runId}`);
  return data;
}

export async function getExtractionRuns(
  documentId: string,
): Promise<ApiResponse<ExtractionRun[]>> {
  const { data } = await apiClient.get<ApiResponse<ExtractionRun[]>>(
    `/documents/${documentId}/extraction-runs`,
  );
  return data;
}

export async function getShipmentRecord(
  recordId: string,
): Promise<ApiResponse<ShipmentRecord>> {
  const { data } = await apiClient.get<ApiResponse<any>>(
    `/shipment-records/${recordId}`,
  );
  if (data.success && data.data) {
    const flatRecord: ShipmentRecord = {
      id: data.data.id,
      document_id: data.data.document_id,
      extraction_run_id: data.data.extraction_run_id,
      ...data.data.current_data,
    };
    return {
      success: true,
      data: flatRecord,
    };
  }
  return data;
}

// ─── Checklist ────────────────────────────────────────────────────────

export async function runChecklist(
  shipmentRecordId: string,
): Promise<ApiResponse<ChecklistRun>> {
  const { data } = await apiClient.post<ApiResponse<ChecklistRun>>('/checklist/run', {
    shipmentRecordId,
  });
  return data;
}

export async function getChecklistRun(
  runId: string,
): Promise<ApiResponse<ChecklistRun>> {
  const { data } = await apiClient.get<ApiResponse<ChecklistRun>>(`/checklist/runs/${runId}`);
  return data;
}

export async function getChecklistRuns(
  shipmentRecordId: string,
): Promise<ApiResponse<ChecklistRun[]>> {
  const { data } = await apiClient.get<ApiResponse<ChecklistRun[]>>(
    `/shipment-records/${shipmentRecordId}/checklist-runs`,
  );
  return data;
}

// ─── Corrections ──────────────────────────────────────────────────────

export async function applyCorrection(
  shipmentRecordId: string,
  correctedData: Partial<ShipmentRecord>,
  correctionNotes?: string,
): Promise<ApiResponse<ShipmentRecord>> {
  // Extract line items and exclude DB structural keys from payload
  const cleanData: any = { ...correctedData };
  delete cleanData.id;
  delete cleanData.document_id;
  delete cleanData.extraction_run_id;
  delete cleanData.confidence;
  delete cleanData.evidence;

  const { data } = await apiClient.post<ApiResponse<{ shipmentRecord: any }>>(
    `/shipment-records/${shipmentRecordId}/corrections`,
    { 
      corrected_data: cleanData, 
      correction_notes: correctionNotes,
      unavailable_fields: [], // Checked by front checkbox state mapping
      failure_type: 'human_correction'
    },
  );
  
  if (data.success && data.data) {
    const flatRecord: ShipmentRecord = {
      id: data.data.shipmentRecord.id,
      document_id: data.data.shipmentRecord.document_id,
      extraction_run_id: data.data.shipmentRecord.extraction_run_id,
      ...data.data.shipmentRecord.current_data,
    };
    return {
      success: true,
      data: flatRecord
    };
  }
  return {
    success: false,
    error: data.error
  };
}

export async function getCorrections(
  shipmentRecordId: string,
): Promise<ApiResponse<unknown[]>> {
  const { data } = await apiClient.get<ApiResponse<unknown[]>>(
    `/shipment-records/${shipmentRecordId}/corrections`,
  );
  return data;
}

// ─── Export ───────────────────────────────────────────────────────────

export async function generateExport(
  shipmentRecordId: string,
  checklistRunId: string,
  exportType = 'canopus_csv',
): Promise<ApiResponse<ExportFile>> {
  const { data } = await apiClient.post<ApiResponse<ExportFile>>('/export/generate', {
    shipmentRecordId,
    checklistRunId,
    exportType,
  });
  return data;
}

export async function getExports(
  shipmentRecordId: string,
): Promise<ApiResponse<ExportFile[]>> {
  const { data } = await apiClient.get<ApiResponse<ExportFile[]>>(
    `/shipment-records/${shipmentRecordId}/exports`,
  );
  return data;
}

export async function previewExport(
  shipmentRecordId: string,
  checklistRunId: string,
): Promise<ApiResponse<{ csv_preview: string }>> {
  const { data } = await apiClient.get<ApiResponse<{ csv_preview: string }>>(
    '/export/preview',
    {
      params: { shipmentRecordId, checklistRunId },
    },
  );
  return data;
}

export async function downloadExport(
  exportId: string,
): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`/export/${exportId}/download`, {
    responseType: 'blob',
  });
  return data;
}

// ─── Evaluations ──────────────────────────────────────────────────────

export async function createExample(
  name: string,
  inputText: string,
  expectedOutput: ShipmentRecord,
  tags: string[] = [],
): Promise<ApiResponse<EvaluationExample>> {
  const { data } = await apiClient.post<ApiResponse<EvaluationExample>>('/evaluations/examples', {
    name,
    input_text: inputText,
    expected_output: expectedOutput,
    tags,
  });
  return data;
}

export async function listExamples(): Promise<ApiResponse<EvaluationExample[]>> {
  const { data } = await apiClient.get<ApiResponse<EvaluationExample[]>>('/evaluations/examples');
  return data;
}

export async function runEvaluation(
  exampleId: string,
): Promise<ApiResponse<EvaluationRun>> {
  const { data } = await apiClient.post<ApiResponse<EvaluationRun>>(
    `/evaluations/run/${exampleId}`,
    {}
  );
  return data;
}

export async function getEvaluationRuns(
  exampleId: string,
): Promise<ApiResponse<EvaluationRun[]>> {
  const { data } = await apiClient.get<ApiResponse<EvaluationRun[]>>(
    `/evaluations/examples/${exampleId}/runs`,
  );
  return data;
}

export async function getEvaluationRun(
  runId: string,
): Promise<ApiResponse<EvaluationRun>> {
  const { data } = await apiClient.get<ApiResponse<EvaluationRun>>(`/evaluations/runs/${runId}`);
  return data;
}

export async function getSettingsStatus(): Promise<ApiResponse<{ glm_api_key_configured: boolean; supabase_configured: boolean; ocr_model: string; extraction_model: string }>> {
  const { data } = await apiClient.get<ApiResponse<{ glm_api_key_configured: boolean; supabase_configured: boolean; ocr_model: string; extraction_model: string }>>('/settings/status');
  return data;
}

export async function getShipmentSummary(): Promise<ApiResponse<{ totalRuns: number; totalTokens: number; totalCost: number }>> {
  const { data } = await apiClient.get<ApiResponse<{ totalRuns: number; totalTokens: number; totalCost: number }>>('/shipment-records/summary');
  return data;
}

// ─── Import Matching ─────────────────────────────────────────────────

export interface ImportLineItem {
  ritc?: string | null;
  cth?: string | null;
  item_description?: string | null;
  qtyUnit?: string | null;
  quantity?: number | null;
  unit?: string | null;
  partNo?: string | null;
  model?: string | null;
  countryOfOrigin?: string | null;
  manufacturerName?: string | null;
  manufacturerCountry?: string | null;
  HS_code?: string | null;
  tariff?: string | null;
}

export interface MasterRow extends Record<string, string | number | null> {}

export interface MatchCandidate {
  master: MasterRow;
  score: number;
  reasons: string[];
}

export interface BatchMatchResult {
  item: ImportLineItem;
  candidates: MatchCandidate[];
  confidence: 'high' | 'medium' | 'review';
  reasons: string[];
}

export interface ResolvedImportRow {
  item_description: string;
  hs_code: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount: number;
  currency: string;
  origin_country: string;
  matched_from?: string;
  [key: string]: unknown;
}

export interface ImportMatchData {
  results: BatchMatchResult[];
  matchedCount: number;
}

export async function importMatch(
  currentItems: File | ImportLineItem[],
  masterFile: File,
  templateFile?: File,
): Promise<ApiResponse<ImportMatchData>> {
  const formData = new FormData();
  if (currentItems instanceof File) {
    formData.append('currentItems', currentItems);
  } else {
    formData.append('currentItems', JSON.stringify(currentItems));
  }
  formData.append('masterFile', masterFile);
  if (templateFile) {
    formData.append('templateFile', templateFile);
  }
  const { data } = await apiClient.post<ApiResponse<ImportMatchData>>('/imports/match', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data;
}

export async function importExport(
  resolved: ResolvedImportRow[],
): Promise<Blob> {
  const { data } = await apiClient.post<Blob>('/imports/export', { resolved, outputType: 'buffer' }, {
    responseType: 'blob',
    timeout: 30000,
  });
  return data;
}

/**
 * Run import matching with a flexible payload.
 * Accepts a FormData (for file uploads from a form) or a plain object with
 * current items and a base64-encoded master file.
 */
export async function runImportMatch(
  payload: FormData | { currentItems: unknown[]; masterBase64?: string },
): Promise<ApiResponse<ImportMatchData>> {
  if (payload instanceof FormData) {
    const { data } = await apiClient.post<ApiResponse<ImportMatchData>>('/imports/match', payload, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
    return data;
  }
  const { data } = await apiClient.post<ApiResponse<ImportMatchData>>(
    '/imports/match',
    { currentItems: payload.currentItems, masterBase64: payload.masterBase64 },
    { timeout: 60000 },
  );
  return data;
}

/**
 * Export a resolved import template as an xlsx Blob.
 * Pass optional template headers to control column order / included columns.
 */
export async function exportImportTemplate(
  resolved: ResolvedImportRow[],
  templateHeaders?: string[],
): Promise<Blob> {
  const body: { resolved: ResolvedImportRow[]; templateHeaders?: string[]; outputType: string } = {
    resolved,
    outputType: 'buffer',
  };
  if (templateHeaders) {
    body.templateHeaders = templateHeaders;
  }
  const { data } = await apiClient.post<Blob>('/imports/export', body, {
    responseType: 'blob',
    timeout: 30000,
  });
  return data;
}
