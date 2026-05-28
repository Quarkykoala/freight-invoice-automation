import { Router, Request, Response, NextFunction } from 'express';
import { getEnv } from '../config/env';

const router = Router();

// GET /api/settings/status - Check configuration status
router.get('/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const env = getEnv();
    const glmConfigured = isUsableSecret(env.GLM_API_KEY) && env.GLM_API_KEY !== 'your_glm_api_key_here';
    const supabaseConfigured = isUsableSupabaseUrl(env.SUPABASE_URL) && isUsableSecret(env.SUPABASE_SERVICE_ROLE_KEY);

    return res.json({
      success: true,
      data: {
        glm_api_key_configured: glmConfigured,
        supabase_configured: supabaseConfigured,
        ocr_model: env.GLM_OCR_MODEL,
        extraction_model: env.GLM_EXTRACTION_MODEL
      }
    });
  } catch (err) {
    next(err);
  }
});

function isUsableSupabaseUrl(value: string): boolean {
  return Boolean(value)
    && value !== 'https://placeholder.supabase.co'
    && value !== 'https://your-project.supabase.co'
    && value !== 'http://localhost:0';
}

function isUsableSecret(value: string): boolean {
  return Boolean(value)
    && value !== 'placeholder-key'
    && value !== 'your_supabase_service_role_key_here'
    && value !== 'test-key';
}

export default router;
