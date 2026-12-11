/**
 * Import-matching routes.
 *
 * POST /api/imports/match   — Match current items against a master xlsx
 * POST /api/imports/export  — Export resolved rows as xlsx
 * GET  /api/imports/health  — Health check
 */

import { Router, type Request, type Response, type NextFunction } from 'express';
import * as XLSX from 'xlsx';
import { upload } from '../app';
import { parseMasterWorkbook, getHeaderNames } from '../services/imports/master-loader';
import { matchItemsBatch } from '../services/imports/matcher';
import { generateImportTemplateXlsx } from '../services/imports/export-template';
import { loadTemplateHeaders, getCanonicalHeaders } from '../services/imports/template-schema';
import type { ImportLineItem, BatchMatchResult } from '../services/imports/matcher';
import type { ResolvedImportRow } from '../types/imports';
import { PRODUCT_TEMPLATE_HEADERS } from '../types/imports';

const router = Router();

// ── POST /api/imports/match ──────────────────────────────────────

router.post('/match', (req: Request, res: Response, next: NextFunction) => {
  if (req.is('multipart/form-data')) {
    upload.fields([
      { name: 'currentItems', maxCount: 1 },
      { name: 'masterFile', maxCount: 1 },
      { name: 'templateFile', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) return next(err);
      handleMatch(req, res, next).catch(next);
    });
  } else {
    handleMatch(req, res, next).catch(next);
  }
});

async function handleMatch(req: Request, res: Response, _next: NextFunction): Promise<void> {
  try {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;

    // ── Resolve current items ────────────────────────────────────────
    let currentItems: ImportLineItem[];

    if (files?.currentItems?.[0]) {
      const buf = files.currentItems[0].buffer;
      const workbook = XLSX.read(buf, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        res.status(400).json({ success: false, error: 'currentItems xlsx is empty' });
        return;
      }
      currentItems = XLSX.utils.sheet_to_json<ImportLineItem>(workbook.Sheets[sheetName], { defval: null });
    } else if (req.body.currentItems) {
      currentItems = (Array.isArray(req.body.currentItems) ? req.body.currentItems : JSON.parse(req.body.currentItems)).map((r: any) => normalizeCurrentItem(r));
    } else if (req.body.currentItemsJson) {
      currentItems = JSON.parse(req.body.currentItemsJson).map((r: any) => normalizeCurrentItem(r));
    } else {
      res.status(400).json({ success: false, error: 'currentItems or currentItemsFile required' });
      return;
    }

    // ── Resolve master xlsx ──────────────────────────────────────────
    let masterBuffer: Buffer;

    if (files?.masterFile?.[0]) {
      masterBuffer = files.masterFile[0].buffer;
    } else if (req.body.masterBufferBase64) {
      masterBuffer = Buffer.from(req.body.masterBufferBase64 as string, 'base64');
    } else {
      res.status(400).json({ success: false, error: 'masterFile or masterBufferBase64 required' });
      return;
    }

    const masterRows = parseMasterWorkbook(masterBuffer);
    if (masterRows.length === 0) {
      res.status(400).json({ success: false, error: 'master file contained no rows' });
      return;
    }

    const results: BatchMatchResult[] = matchItemsBatch(currentItems, masterRows as any);

    res.json({ success: true, results });
  } catch (err) {
    _next(err);
  }
}

// ── POST /api/imports/export ─────────────────────────────────────

router.post('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const resolved: ResolvedImportRow[] = req.body.resolved || req.body.rows || [];
    let templateHeaders: string[] = req.body.templateHeaders;

    if (!templateHeaders || templateHeaders.length === 0) {
      if (req.body.templateFile) {
        // would be handled if multipart, but for JSON body we fall back
      }
      templateHeaders = [...PRODUCT_TEMPLATE_HEADERS];
    }

    if (!resolved || resolved.length === 0) {
      return res.status(400).json({ success: false, error: 'resolved rows required' });
    }

    const buf = generateImportTemplateXlsx(resolved, templateHeaders);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="import-template.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/imports/health ──────────────────────────────────────

router.get('/health', (_req: Request, res: Response) => {
  res.json({ success: true, status: 'imports routes available' });
});

export default router;

function normalizeCurrentItem(r: any): ImportLineItem {
  return {
    ritc: r['RITC'] ?? r.ritc ?? r.RITC ?? null,
    cth: r['CTH'] ?? r.cth ?? r.CTH ?? null,
    item_description: r['Product Description'] ?? r.productDescription ?? r.item_description ?? r['Product Description'] ?? null,
    qtyUnit: r['Qty Unit'] ?? r.qtyUnit ?? r.unit ?? null,
    quantity: toNum(r['Qty'] ?? r.qty ?? r.quantity),
    unit: r['Qty Unit'] ?? r.qtyUnit ?? r.unit ?? null,
    unit_price: toNum(r['Unit Price'] ?? r.unitPrice),
    partNo: r['Part No.'] ?? r.partNo ?? null,
    countryOfOrigin: r['Country of Origin'] ?? r.countryOfOrigin ?? null,
    manufacturerName: r['Manufacturer Name'] ?? r.manufacturerName ?? null,
    manufacturerCountry: r['Manufacturer Country'] ?? r.manufacturerCountry ?? null,
    generalDescription: r['General Description'] ?? r.generalDescription ?? null,
  } as any;
}

function toNum(v: any): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
