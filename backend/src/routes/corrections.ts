import { Router, Request, Response, NextFunction } from 'express';
import { dbStorage } from '../db/storageAdapter';

const router = Router();

// GET /api/corrections/:shipmentRecordId - Legacy support endpoint
router.get('/:shipmentRecordId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await dbStorage.listCorrections(String(req.params.shipmentRecordId));
    return res.json({ success: true, data: list });
  } catch (err) {
    next(err);
  }
});

export default router;
