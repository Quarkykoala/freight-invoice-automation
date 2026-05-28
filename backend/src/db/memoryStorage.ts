/**
 * In-memory storage driver implementation of IStorage.
 */
import { v4 as uuidv4 } from 'uuid';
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

export class MemoryStorage implements IStorage {
  private documents: Document[] = [];
  private extractionRuns: ExtractionRun[] = [];
  private shipmentRecords: ShipmentRecord[] = [];
  private checklistRuns: ChecklistRun[] = [];
  private corrections: HumanCorrection[] = [];
  private exportFiles: ExportFile[] = [];
  private auditLogs: AuditLog[] = [];
  private examples: EvaluationExample[] = [];
  private evaluationRuns: EvaluationRun[] = [];

  async clearAll(): Promise<void> {
    this.documents = [];
    this.extractionRuns = [];
    this.shipmentRecords = [];
    this.checklistRuns = [];
    this.corrections = [];
    this.exportFiles = [];
    this.auditLogs = [];
    this.examples = [];
    this.evaluationRuns = [];
  }

  // Documents
  async createDocument(doc: Omit<Document, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Document> {
    const newDoc: Document = {
      ...doc,
      id: doc.id || uuidv4(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    this.documents.push(newDoc);
    return newDoc;
  }

  async listDocuments(page: number, limit: number): Promise<{ data: Document[]; count: number }> {
    const sorted = [...this.documents].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const offset = (page - 1) * limit;
    return {
      data: sorted.slice(offset, offset + limit),
      count: this.documents.length
    };
  }

  async getDocument(id: string): Promise<Document | null> {
    return this.documents.find(d => d.id === id) || null;
  }

  async deleteDocument(id: string): Promise<boolean> {
    const idx = this.documents.findIndex(d => d.id === id);
    if (idx === -1) return false;
    this.documents.splice(idx, 1);
    
    // Cascade deletes
    this.extractionRuns = this.extractionRuns.filter(r => r.document_id !== id);
    const shipmentIdsToDelete = this.shipmentRecords.filter(s => s.document_id === id).map(s => s.id);
    this.shipmentRecords = this.shipmentRecords.filter(s => s.document_id !== id);
    this.checklistRuns = this.checklistRuns.filter(c => !shipmentIdsToDelete.includes(c.shipment_record_id));
    this.corrections = this.corrections.filter(c => !shipmentIdsToDelete.includes(c.shipment_record_id));
    this.exportFiles = this.exportFiles.filter(e => !shipmentIdsToDelete.includes(e.shipment_record_id));
    
    return true;
  }

  async updateDocumentStatus(id: string, status: Document['status'], ocrOutput?: any): Promise<Document> {
    const doc = this.documents.find(d => d.id === id);
    if (!doc) throw new Error(`Document with ID ${id} not found`);
    doc.status = status;
    if (ocrOutput !== undefined) {
      doc.ocr_output = ocrOutput;
    }
    doc.updated_at = new Date().toISOString();
    return doc;
  }

  // Extraction Runs
  async createExtractionRun(run: Omit<ExtractionRun, 'id' | 'created_at'> & { id?: string }): Promise<ExtractionRun> {
    const newRun: ExtractionRun = {
      ...run,
      id: run.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.extractionRuns.push(newRun);
    return newRun;
  }

  async getExtractionRun(id: string): Promise<ExtractionRun | null> {
    return this.extractionRuns.find(r => r.id === id) || null;
  }

  async listExtractionRuns(documentId: string): Promise<ExtractionRun[]> {
    return this.extractionRuns
      .filter(r => r.document_id === documentId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // Shipment Records
  async createShipmentRecord(record: Omit<ShipmentRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<ShipmentRecord> {
    const newRecord: ShipmentRecord = {
      ...record,
      id: record.id || uuidv4(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    this.shipmentRecords.push(newRecord);
    return newRecord;
  }

  async getShipmentRecord(id: string): Promise<ShipmentRecord | null> {
    return this.shipmentRecords.find(r => r.id === id) || null;
  }

  async getShipmentRecordByDocumentId(documentId: string): Promise<ShipmentRecord | null> {
    return this.shipmentRecords.find(r => r.document_id === documentId) || null;
  }

  async updateShipmentRecord(id: string, currentData: ShipmentRecord['current_data'], source: ShipmentRecord['source']): Promise<ShipmentRecord> {
    const rec = this.shipmentRecords.find(r => r.id === id);
    if (!rec) throw new Error(`Shipment record with ID ${id} not found`);
    rec.current_data = currentData;
    rec.source = source;
    rec.updated_at = new Date().toISOString();
    return rec;
  }

  async listShipmentRecords(): Promise<ShipmentRecord[]> {
    return [...this.shipmentRecords].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // Checklist Runs
  async createChecklistRun(run: Omit<ChecklistRun, 'id' | 'created_at'> & { id?: string }): Promise<ChecklistRun> {
    const newRun: ChecklistRun = {
      ...run,
      id: run.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.checklistRuns.push(newRun);
    return newRun;
  }

  async getChecklistRun(id: string): Promise<ChecklistRun | null> {
    return this.checklistRuns.find(c => c.id === id) || null;
  }

  async listChecklistRuns(shipmentRecordId: string): Promise<ChecklistRun[]> {
    return this.checklistRuns
      .filter(c => c.shipment_record_id === shipmentRecordId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // Human Corrections
  async createCorrection(correction: Omit<HumanCorrection, 'id' | 'created_at'> & { id?: string }): Promise<HumanCorrection> {
    const newCorr: HumanCorrection = {
      ...correction,
      id: correction.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.corrections.push(newCorr);
    return newCorr;
  }

  async listCorrections(shipmentRecordId: string): Promise<HumanCorrection[]> {
    return this.corrections
      .filter(c => c.shipment_record_id === shipmentRecordId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // Export Files
  async createExportFile(file: Omit<ExportFile, 'id' | 'created_at'> & { id?: string }): Promise<ExportFile> {
    const newFile: ExportFile = {
      ...file,
      id: file.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.exportFiles.push(newFile);
    return newFile;
  }

  async getExportFile(id: string): Promise<ExportFile | null> {
    return this.exportFiles.find(e => e.id === id) || null;
  }

  async listExportFiles(shipmentRecordId: string): Promise<ExportFile[]> {
    return this.exportFiles
      .filter(e => e.shipment_record_id === shipmentRecordId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  // Audit Logs
  async createAuditLog(log: Omit<AuditLog, 'id' | 'created_at'> & { id?: string }): Promise<AuditLog> {
    const newLog: AuditLog = {
      ...log,
      id: log.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.auditLogs.push(newLog);
    return newLog;
  }

  async listAuditLogs(query?: { entityType?: string; entityId?: string; action?: string; limit?: number; offset?: number }): Promise<AuditLog[]> {
    let list = [...this.auditLogs];
    if (query?.entityType) {
      list = list.filter(l => l.entity_type === query.entityType);
    }
    if (query?.entityId) {
      list = list.filter(l => l.entity_id === query.entityId);
    }
    if (query?.action) {
      list = list.filter(l => l.action === query.action);
    }
    const sorted = list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? 100;
    return sorted.slice(offset, offset + limit);
  }

  // Evaluation Examples
  async createExample(example: Omit<EvaluationExample, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationExample> {
    const existingIdx = this.examples.findIndex(e => e.name === example.name);
    if (existingIdx !== -1) {
      // update or throw, let's update for convenience
      const updated = {
        ...example,
        id: this.examples[existingIdx].id,
        created_at: this.examples[existingIdx].created_at
      };
      this.examples[existingIdx] = updated;
      return updated;
    }
    const newExample: EvaluationExample = {
      ...example,
      id: example.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.examples.push(newExample);
    return newExample;
  }

  async listExamples(): Promise<EvaluationExample[]> {
    return [...this.examples].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getExample(id: string): Promise<EvaluationExample | null> {
    return this.examples.find(e => e.id === id) || null;
  }

  // Evaluation Runs
  async createEvaluationRun(run: Omit<EvaluationRun, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationRun> {
    const newRun: EvaluationRun = {
      ...run,
      id: run.id || uuidv4(),
      created_at: new Date().toISOString()
    };
    this.evaluationRuns.push(newRun);
    return newRun;
  }

  async listEvaluationRuns(exampleId: string): Promise<EvaluationRun[]> {
    return this.evaluationRuns
      .filter(r => r.example_id === exampleId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getEvaluationRun(id: string): Promise<EvaluationRun | null> {
    return this.evaluationRuns.find(r => r.id === id) || null;
  }

  async getExtractionMetrics(): Promise<{ totalRuns: number; totalTokens: number; totalCost: number }> {
    const totalRuns = this.extractionRuns.length;
    let totalTokens = 0;
    let totalCost = 0;
    for (const run of this.extractionRuns) {
      totalTokens += run.token_usage || 0;
      totalCost += Number(run.estimated_cost || 0);
    }
    return { totalRuns, totalTokens, totalCost };
  }
}
