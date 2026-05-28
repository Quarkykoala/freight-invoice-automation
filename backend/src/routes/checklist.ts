import { Router, Request, Response, NextFunction } from 'express';
import { runChecklist } from '../services/validation/checklistEngine';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';

const router = Router();

// POST /api/checklist/run - Run checklist for shipment record
router.post('/run', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { shipmentRecordId, config } = req.body;
    if (!shipmentRecordId) {
      return res.status(400).json({ success: false, error: 'shipmentRecordId required' });
    }

    let shipment = await dbStorage.getShipmentRecord(shipmentRecordId);
    if (!shipment) {
      shipment = await dbStorage.getShipmentRecordByDocumentId(shipmentRecordId);
    }

    if (!shipment) {
      return res.status(404).json({ success: false, error: 'Shipment record not found' });
    }

    // Run deterministic validation engine
    const checklistOutput = runChecklist(shipment.current_data, config || {});

    // Save checklist run in database
    const checklistRun = await dbStorage.createChecklistRun({
      shipment_record_id: shipment.id,
      checklist_output: checklistOutput,
      ready_for_export: checklistOutput.ready_for_export,
      blocking_error_count: checklistOutput.blocking_errors.length,
      warning_count: checklistOutput.warnings.length
    });

    // Update document status
    const finalDocStatus = checklistOutput.ready_for_export ? 'export_ready' : 'needs_review';
    await dbStorage.updateDocumentStatus(shipment.document_id, finalDocStatus);

    await logAudit('validated', 'shipment_record', shipment.id, {
      checklistRunId: checklistRun.id,
      ready: checklistOutput.ready_for_export,
      errors: checklistOutput.blocking_errors.length
    });

    return res.json({
      success: true,
      data: checklistRun
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/checklist/runs/:id - Get checklist run
router.get('/runs/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const run = await dbStorage.getChecklistRun(String(req.params.id));
    if (!run) {
      return res.status(404).json({ success: false, error: 'Checklist run not found' });
    }
    return res.json({ success: true, data: run });
  } catch (err) {
    next(err);
  }
});

export default router;
