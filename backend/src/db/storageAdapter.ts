/**
 * Unified storage adapter interface and factory selection.
 */
import { env } from '../config/env';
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
import { MemoryStorage } from './memoryStorage';
import { SupabaseStorage } from './supabaseStorage';

export interface IStorage {
  // Documents
  createDocument(doc: Omit<Document, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Document>;
  listDocuments(page: number, limit: number): Promise<{ data: Document[]; count: number }>;
  getDocument(id: string): Promise<Document | null>;
  deleteDocument(id: string): Promise<boolean>;
  updateDocumentStatus(id: string, status: Document['status'], ocrOutput?: any): Promise<Document>;

  // Extraction Runs
  createExtractionRun(run: Omit<ExtractionRun, 'id' | 'created_at'> & { id?: string }): Promise<ExtractionRun>;
  getExtractionRun(id: string): Promise<ExtractionRun | null>;
  listExtractionRuns(documentId: string): Promise<ExtractionRun[]>;

  // Shipment Records
  createShipmentRecord(record: Omit<ShipmentRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<ShipmentRecord>;
  getShipmentRecord(id: string): Promise<ShipmentRecord | null>;
  getShipmentRecordByDocumentId(documentId: string): Promise<ShipmentRecord | null>;
  updateShipmentRecord(id: string, currentData: ShipmentRecord['current_data'], source: ShipmentRecord['source']): Promise<ShipmentRecord>;
  listShipmentRecords(): Promise<ShipmentRecord[]>;

  // Checklist Runs
  createChecklistRun(run: Omit<ChecklistRun, 'id' | 'created_at'> & { id?: string }): Promise<ChecklistRun>;
  getChecklistRun(id: string): Promise<ChecklistRun | null>;
  listChecklistRuns(shipmentRecordId: string): Promise<ChecklistRun[]>;

  // Human Corrections
  createCorrection(correction: Omit<HumanCorrection, 'id' | 'created_at'> & { id?: string }): Promise<HumanCorrection>;
  listCorrections(shipmentRecordId: string): Promise<HumanCorrection[]>;

  // Export Files
  createExportFile(file: Omit<ExportFile, 'id' | 'created_at'> & { id?: string }): Promise<ExportFile>;
  getExportFile(id: string): Promise<ExportFile | null>;
  listExportFiles(shipmentRecordId: string): Promise<ExportFile[]>;

  // Audit Logs
  createAuditLog(log: Omit<AuditLog, 'id' | 'created_at'> & { id?: string }): Promise<AuditLog>;
  listAuditLogs(query?: { entityType?: string; entityId?: string; action?: string; limit?: number; offset?: number }): Promise<AuditLog[]>;

  // Evaluation Examples
  createExample(example: Omit<EvaluationExample, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationExample>;
  listExamples(): Promise<EvaluationExample[]>;
  getExample(id: string): Promise<EvaluationExample | null>;

  // Evaluation Runs
  createEvaluationRun(run: Omit<EvaluationRun, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationRun>;
  listEvaluationRuns(exampleId: string): Promise<EvaluationRun[]>;
  getEvaluationRun(id: string): Promise<EvaluationRun | null>;
  
  // Extraction Run Metrics
  getExtractionMetrics(): Promise<{ totalRuns: number; totalTokens: number; totalCost: number }>;

  // Clean utilities (useful for testing)
  clearAll?(): Promise<void>;
}

let storageInstance: IStorage | null = null;

export function getStorage(): IStorage {
  if (storageInstance) return storageInstance;

  const driver = env.STORAGE_DRIVER;
  if (driver === 'supabase') {
    if (!hasUsableSupabaseCredentials()) {
      throw new Error('Supabase driver selected but SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables are missing or default placeholders');
    }
    storageInstance = new SupabaseStorage();
  } else if (driver === 'auto') {
    if (hasUsableSupabaseCredentials()) {
      storageInstance = new SupabaseStorage();
    } else {
      console.log('[STORAGE] Supabase credentials not found or placeholder, defaulting to local MemoryStorage driver.');
      storageInstance = new MemoryStorage();
    }
  } else {
    // Default is memory
    storageInstance = new MemoryStorage();
  }

  return storageInstance;
}

function hasUsableSupabaseCredentials(): boolean {
  return isUsableSupabaseUrl(env.SUPABASE_URL) && isUsableSecret(env.SUPABASE_SERVICE_ROLE_KEY);
}

function isUsableSupabaseUrl(value: string): boolean {
  return Boolean(value)
    && value !== 'https://placeholder.supabase.co'
    && value !== 'https://your-project.supabase.co'
    && value !== 'http://localhost:0';
}

function isUsableSecret(value: string): boolean {
  return Boolean(value)
    && value !== 'placeholder-key'
    && value !== 'your_supabase_service_role_key_here'
    && value !== 'test-key';
}

export const dbStorage = getStorage();
