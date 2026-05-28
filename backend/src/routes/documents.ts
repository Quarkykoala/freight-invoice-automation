import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';
import { env } from '../config/env';
import { saveUploadedDocumentFile } from '../services/files/documentFileStore';

const router = Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf', 'image/jpeg', 'image/png', 'image/gif',
      'image/webp', 'image/tiff', 'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain', 'text/csv', 'message/rfc822',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

// POST /api/documents - Upload a new document or create pasted text
router.post(
  '/',
  (req: Request, res: Response, next: NextFunction) => {
    if (req.is('multipart/form-data')) {
      upload.single('file')(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ success: false, error: 'File too large', message: `Maximum file size is ${env.MAX_FILE_SIZE_MB}MB` });
          }
          return res.status(400).json({ success: false, error: 'Upload error', message: err.message });
        }
        if (err) return res.status(400).json({ success: false, error: 'Invalid file', message: err.message });
        next();
      });
    } else {
      next();
    }
  },
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let sourceType: 'pdf' | 'image' | 'excel' | 'text' | 'email' | 'csv';
      let rawText: string | null = null;
      let filename = '';
      let documentType: string | null = null;
      let filePath: string | null = null;
      let mimeType: string | null = null;
      let fileSize: number | null = null;

      if (req.file) {
        filename = req.file.originalname;
        documentType = req.body.document_type || null;
        mimeType = req.file.mimetype;
        fileSize = req.file.size;
        
        // Detect source type based on mime type
        const mime = req.file.mimetype;
        if (mime === 'application/pdf') sourceType = 'pdf';
        else if (mime.startsWith('image/')) sourceType = 'image';
        else if (mime.includes('excel') || mime.includes('spreadsheetml')) sourceType = 'excel';
        else if (mime === 'text/csv') sourceType = 'csv';
        else if (mime.includes('rfc822') || mime.includes('message')) sourceType = 'email';
        else sourceType = 'text';

        // Save binary documents or text documents to local disk
        filePath = await saveUploadedDocumentFile(req.file.buffer, req.file.originalname);

        // ONLY decode text files as UTF-8
        if (sourceType === 'text' || sourceType === 'csv' || sourceType === 'email') {
          rawText = req.file.buffer.toString('utf-8');
        } else {
          // Binary files (PDF, Image, Excel) do not decode as UTF-8 garbage text
          rawText = null; 
        }
      } else if (req.body) {
        const bodySource = req.body.source_type || 'text';
        sourceType = ['pdf', 'image', 'excel', 'text', 'email', 'csv'].includes(bodySource) 
          ? bodySource as any 
          : 'text';
        filename = req.body.filename || `pasted-${Date.now()}.txt`;
        rawText = req.body.raw_text ?? req.body.text ?? null;
        documentType = req.body.document_type || null;
      } else {
        return res.status(400).json({ success: false, error: 'Bad request', message: 'Provide a file upload or JSON body with raw_text/text' });
      }

      const doc = await dbStorage.createDocument({
        filename,
        source_type: sourceType,
        document_type: documentType,
        raw_text: rawText,
        ocr_output: null,
        status: 'pending',
        file_path: filePath,
        mime_type: mimeType,
        file_size: fileSize
      });

      await logAudit('created', 'document', doc.id, { filename, source_type: sourceType, file_path: filePath });
      return res.status(201).json({ success: true, data: doc });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/documents - List documents with pagination
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));

    const { data, count } = await dbStorage.listDocuments(page, limit);

    return res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/:id - Get specific document
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await dbStorage.getDocument(String(req.params.id));
    if (!doc) return res.status(404).json({ success: false, error: 'Document not found' });
    return res.json({ success: true, data: doc });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/documents/:id - Delete document
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const success = await dbStorage.deleteDocument(String(req.params.id));
    if (!success) return res.status(404).json({ success: false, error: 'Document not found' });

    await logAudit('deleted', 'document', String(req.params.id), {});
    return res.json({ success: true, message: 'Document deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/:id/extraction-runs - Get document extraction history
router.get('/:id/extraction-runs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await dbStorage.getDocument(String(req.params.id));
    if (!doc) return res.status(404).json({ success: false, error: 'Document not found' });
    
    const runs = await dbStorage.listExtractionRuns(String(req.params.id));
    return res.json({ success: true, data: runs });
  } catch (err) {
    next(err);
  }
});

export default router;
