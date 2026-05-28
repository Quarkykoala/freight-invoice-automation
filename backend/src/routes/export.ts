import { Router, Request, Response, NextFunction } from 'express';
import { generateCanopusCsv } from '../services/export/canopusCsvGenerator';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';

const router = Router();

// GET /api/export/preview - Preview Canopus CSV
router.get('/preview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shipmentRecordId = req.query.shipmentRecordId as string || req.query.shipment_record_id as string;
    const checklistRunId = req.query.checklistRunId as string || req.query.checklist_run_id as string;

    if (!shipmentRecordId || !checklistRunId) {
      return res.status(400).json({ success: false, error: 'shipmentRecordId and checklistRunId required' });
    }

    const shipment = await dbStorage.getShipmentRecord(shipmentRecordId);
    const checklist = await dbStorage.getChecklistRun(checklistRunId);

    if (!shipment || !checklist) {
      return res.status(404).json({ success: false, error: 'Shipment record or Checklist run not found' });
    }

    const result = generateCanopusCsv(shipment.current_data, checklist.checklist_output);
    
    // Note: preview mode does NOT store export file or create export attempt log
    return res.json({
      success: true,
      data: {
        allowed: result.allowed,
        reason: result.reason,
        csv_preview: result.csvContent
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/export/generate - Generate Canopus CSV
router.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { shipmentRecordId, checklistRunId, exportType = 'canopus_csv' } = req.body;
    
    // Support snake_case keys from frontend client
    const recordId = shipmentRecordId || req.body.shipment_record_id;
    const runId = checklistRunId || req.body.checklist_run_id;
    const type = exportType || req.body.export_type;

    if (!recordId || !runId) {
      return res.status(400).json({ success: false, error: 'shipmentRecordId and checklistRunId required' });
    }

    const shipment = await dbStorage.getShipmentRecord(recordId);
    const checklist = await dbStorage.getChecklistRun(runId);

    if (!shipment || !checklist) {
      return res.status(404).json({ success: false, error: 'Shipment record or Checklist run not found' });
    }

    // Refuse export if checklist has blocking errors or not allowed
    if (!checklist.ready_for_export) {
      await logAudit('export_blocked', 'shipment_record', recordId, {
        checklistRunId: runId,
        reason: 'Checklist has blocking errors'
      });
      return res.status(403).json({
        success: false,
        error: 'Export blocked',
        message: 'CSV export is blocked because the checklist contains unresolved blocking errors.'
      });
    }

    // Generate CSV contents
    const result = generateCanopusCsv(shipment.current_data, checklist.checklist_output);
    if (!result.allowed) {
      await logAudit('export_blocked', 'shipment_record', recordId, {
        checklistRunId: runId,
        reason: result.reason
      });
      return res.status(403).json({
        success: false,
        error: 'Export blocked',
        message: result.reason
      });
    }

    // Save generated export file to DB
    const exportFile = await dbStorage.createExportFile({
      shipment_record_id: recordId,
      checklist_run_id: runId,
      export_type: type,
      csv_content: result.csvContent || '',
      generated_by: 'system'
    });

    // Update document status to exported
    await dbStorage.updateDocumentStatus(shipment.document_id, 'exported');

    await logAudit('exported', 'shipment_record', recordId, {
      exportFileId: exportFile.id,
      checklistRunId: runId
    });

    return res.json({
      success: true,
      data: exportFile
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/export/:id/download - Download CSV
router.get('/:id/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const file = await dbStorage.getExportFile(String(req.params.id));
    if (!file) {
      return res.status(404).json({ success: false, error: 'Export file not found' });
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=canopus_export_${file.id}.csv`);
    return res.send(file.csv_content);
  } catch (err) {
    next(err);
  }
});

export default router;
