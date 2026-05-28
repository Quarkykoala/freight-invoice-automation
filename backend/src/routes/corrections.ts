import { Router, Request, Response, NextFunction } from 'express';
import { dbStorage } from '../db/storageAdapter';
import { applyCorrections } from '../services/corrections/correctionService';
import { logAudit } from '../services/audit/auditLogger';

const router = Router();

// POST /api/corrections/:shipmentRecordId - Apply human corrections
router.post('/:shipmentRecordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const shipmentRecordId = String(req.params.shipmentRecordId);
    const { fields, notes, failureType } = req.body;

    if (!fields || typeof fields !== 'object') {
      return res.status(400).json({ error: 'fields object is required (map of fieldPath -> correctedValue)' });
    }

    const shipment = await dbStorage.getShipmentRecord(shipmentRecordId);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment record not found' });
    }

    const fieldCorrections = Object.entries(fields).map(([field, correctedValue]) => ({
      field,
      previousValue: getFieldValue(shipment.current_data, field),
      correctedValue,
    }));

    const correctedData = applyCorrections(
      shipmentRecordId,
      shipment.current_data,
      fieldCorrections,
      notes,
      failureType,
    );

    await dbStorage.updateShipmentRecord(shipmentRecordId, correctedData, 'human_correction');

    logAudit('correction_applied', 'human_correction', shipmentRecordId, {
      correctedFields: Object.keys(fields),
      notes: notes || null,
      failureType: failureType || null,
    });

    return res.json({ success: true, data: correctedData });
  } catch (err) {
    next(err);
  }
});

// GET /api/corrections/:shipmentRecordId - List correction history
router.get('/:shipmentRecordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await dbStorage.listCorrections(String(req.params.shipmentRecordId));
    return res.json({ success: true, data: list });
  } catch (err) {
    next(err);
  }
});

function getFieldValue(obj: any, path: string): unknown {
  const parts = path.replace(/(\w+)\[(\d+)\]/g, '$1.$2').split('.');
  let current = obj;
  for (const p of parts) {
    if (current == null || typeof current !== 'object') return undefined;
    const idx = parseInt(p, 10);
    current = (!isNaN(idx) && Array.isArray(current)) ? current[idx] : current[p];
  }
  return current;
}

export default router;
