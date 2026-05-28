import { Router, Request, Response, NextFunction } from 'express';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';
import { applyCorrections } from '../services/corrections/correctionService';
import type { ShipmentData } from '../types';

const router = Router();

// GET /api/shipment-records/summary - Get extraction summary metrics
router.get('/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const metrics = await dbStorage.getExtractionMetrics();
    return res.json({
      success: true,
      data: {
        totalRuns: metrics.totalRuns,
        totalTokens: metrics.totalTokens,
        totalCost: metrics.totalCost
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/shipment-records/:id - Get shipment record
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shipment = await dbStorage.getShipmentRecord(String(req.params.id));
    if (!shipment) {
      return res.status(404).json({ success: false, error: 'Shipment record not found' });
    }
    return res.json({ success: true, data: shipment });
  } catch (err) {
    next(err);
  }
});

// GET /api/shipment-records/:id/checklist-runs - Get checklist run history
router.get('/:id/checklist-runs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const runs = await dbStorage.listChecklistRuns(String(req.params.id));
    return res.json({ success: true, data: runs });
  } catch (err) {
    next(err);
  }
});

// GET /api/shipment-records/:id/corrections - Get correction history
router.get('/:id/corrections', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const corrections = await dbStorage.listCorrections(String(req.params.id));
    return res.json({ success: true, data: corrections });
  } catch (err) {
    next(err);
  }
});

// GET /api/shipment-records/:id/exports - Get export history
router.get('/:id/exports', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const exports = await dbStorage.listExportFiles(String(req.params.id));
    return res.json({ success: true, data: exports });
  } catch (err) {
    next(err);
  }
});

// POST /api/shipment-records/:id/corrections - Apply human correction
router.post('/:id/corrections', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shipmentId = String(req.params.id);
    const { corrected_data, correction_notes, unavailable_fields, failure_type } = req.body;

    const shipment = await dbStorage.getShipmentRecord(shipmentId);
    if (!shipment) {
      return res.status(404).json({ success: false, error: 'Shipment record not found' });
    }

    const previousData = shipment.current_data;

    // Merge/apply correction logic
    const correctedData = JSON.parse(JSON.stringify(previousData)) as ShipmentData;
    
    // Apply corrected_data scalar and line fields
    if (corrected_data && typeof corrected_data === 'object') {
      for (const [key, val] of Object.entries(corrected_data)) {
        if (key === 'line_items' && Array.isArray(val)) {
          correctedData.line_items = val;
        } else if (key in correctedData) {
          (correctedData as Record<string, any>)[key] = val;
        }
      }
    }

    // Apply unavailable field nulls
    if (Array.isArray(unavailable_fields)) {
      for (const field of unavailable_fields) {
        if (field in correctedData) {
          (correctedData as Record<string, any>)[field] = null;
        }
      }
    }

    // Ensure human review details are updated
    correctedData.human_review_required = false;
    correctedData.human_review_reason = 'Corrected by human operator';

    // Save updated shipment record to DB
    const updatedShipment = await dbStorage.updateShipmentRecord(shipmentId, correctedData, 'human_correction');

    // Save correction audit row
    const correctionRow = await dbStorage.createCorrection({
      shipment_record_id: shipmentId,
      previous_data: previousData,
      corrected_data: correctedData,
      correction_notes: correction_notes || null,
      failure_type: failure_type || 'human_correction'
    });

    // Update document status to Needs Review if required, or export ready
    await dbStorage.updateDocumentStatus(shipment.document_id, 'export_ready');

    await logAudit('corrected', 'shipment_record', shipmentId, {
      correctionId: correctionRow.id,
      notes: correction_notes
    });

    return res.json({
      success: true,
      data: {
        shipmentRecord: updatedShipment,
        correction: correctionRow
      }
    });
  } catch (err) {
    next(err);
  }
});

export default router;
