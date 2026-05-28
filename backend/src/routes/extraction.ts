import { Router, Request, Response, NextFunction } from 'express';
import { orchestrateExtraction } from '../services/ai/extractionOrchestrator';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';

const router = Router();

// POST /api/extraction/run - Run extraction for a stored document
router.post('/run', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { documentId, options } = req.body;
    if (!documentId) {
      return res.status(400).json({ success: false, error: 'documentId required' });
    }

    const doc = await dbStorage.getDocument(documentId);
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    // Update document status to processing
    await dbStorage.updateDocumentStatus(documentId, 'processing');

    const useMock = options?.useMock ?? (process.env.NODE_ENV !== 'production');
    const scenario = options?.scenario || 'complete_valid';

    // Execute orchestrator
    const result = await orchestrateExtraction(
      {
        documentId,
        rawText: doc.raw_text || '',
        filePath: doc.file_path || undefined, // in storage model, we use rawText/mocking
        options
      },
      {
        useMock,
        scenario,
        skipOcr: useMock || Boolean(doc.raw_text) || !doc.file_path
      }
    );

    // If it failed completely or returned errors
    const isInvalid = result.extractionResult.errors.length > 0 || !result.validation.valid;
    const validationStatus = isInvalid ? 'invalid' : 'valid';

    // Store extraction run in DB
    const extractionRun = await dbStorage.createExtractionRun({
      id: result.extractionRunId,
      document_id: documentId,
      provider: useMock ? 'mock' : 'glm',
      model: useMock ? 'mock-scenario' : 'glm-5.1',
      raw_model_output: result.extractionResult.rawOutput,
      parsed_output: result.extractionResult.parsedOutput,
      validation_status: validationStatus,
      error: result.extractionResult.errors.join('; ') || null,
      token_usage: result.extractionResult.usage?.total_tokens ?? null,
      estimated_cost: null
    });

    // Create Shipment Record
    const shipmentRecord = await dbStorage.createShipmentRecord({
      document_id: documentId,
      extraction_run_id: extractionRun.id,
      current_data: result.extractionResult.parsedOutput,
      source: 'ai'
    });

    // Update document status depending on validation
    const finalDocStatus = isInvalid ? 'needs_review' : 'export_ready';
    await dbStorage.updateDocumentStatus(documentId, finalDocStatus);

    await logAudit('extraction_completed', 'document', documentId, {
      extractionRunId: extractionRun.id,
      shipmentRecordId: shipmentRecord.id,
      status: finalDocStatus
    });

    return res.json({
      success: true,
      data: {
        extractionRun,
        shipmentRecord,
        validation: result.validation
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/extraction/runs/:id - Get extraction run
router.get('/runs/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const run = await dbStorage.getExtractionRun(String(req.params.id));
    if (!run) {
      return res.status(404).json({ success: false, error: 'Extraction run not found' });
    }
    return res.json({ success: true, data: run });
  } catch (err) {
    next(err);
  }
});

export default router;
