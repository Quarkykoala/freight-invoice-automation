import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { getEnv } from './config/env';
import documentsRouter from './routes/documents';
import extractionRouter from './routes/extraction';
import checklistRouter from './routes/checklist';
import correctionsRouter from './routes/corrections';
import shipmentsRouter from './routes/shipments';
import exportRouter from './routes/export';
import evaluationsRouter from './routes/evaluations';
import settingsRouter from './routes/settings';
import importsRouter from './routes/imports';

const app = express();
const env = getEnv();

app.use(cors());
app.use(express.json({ limit: `${env.MAX_FILE_SIZE_MB}mb` }));
app.use(express.urlencoded({ extended: true }));

const storage = multer.memoryStorage();
export const upload = multer({ storage, limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024 } });

app.get('/health', (_req, res) => res.json({ status: 'ok', environment: env.NODE_ENV }));

// Mount Canonical API Contract Routers
app.use('/api/documents', documentsRouter);
app.use('/api/extraction', extractionRouter);
app.use('/api/checklist', checklistRouter);
app.use('/api/corrections', correctionsRouter);
app.use('/api/shipment-records', shipmentsRouter);
app.use('/api/export', exportRouter);
app.use('/api/evaluations', evaluationsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/imports', importsRouter);

// Fallback JSON 404 handler for unmatched /api/* calls
app.use('/api', (_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    message: `API route ${_req.method} ${_req.originalUrl} does not exist`
  });
});

// Fallback HTML/JSON standard 404 handler for root pages (SPA fallback can go here if needed)
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Not found', message: 'Requested resource not found' });
});

// JSON Error middleware - guarantees the frontend never receives HTML trace outputs
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Error:', err.message || err);
  
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ 
      success: false, 
      error: 'File upload error', 
      message: err.message 
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    error: err.name || 'Internal Server Error',
    message: err.message || 'Something went wrong on the server'
  });
});

export default app;
