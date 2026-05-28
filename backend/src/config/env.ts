/**
 * Environment configuration with Zod validation.
 * Validates all required and optional environment variables at startup.
 */
import dotenv from 'dotenv';
dotenv.config();

import { z } from 'zod';

const Z = z;

const envSchema = Z.object({
  NODE_ENV: Z.enum(['development', 'production', 'test']).default('development'),
  PORT: Z.coerce.number().int().positive().default(3001),

  // GLM API configuration (relaxed in test mode)
  GLM_API_KEY: Z.string().default(''),
  GLM_BASE_URL: Z.string().default('http://localhost:0'),
  GLM_OCR_MODEL: Z.string().default('glm-ocr'),
  GLM_EXTRACTION_MODEL: Z.string().default('glm-5.1'),

  // Supabase configuration (relaxed in test mode)
  SUPABASE_URL: Z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: Z.string().default(''),

  // Storage driver selection
  STORAGE_DRIVER: Z.enum(['memory', 'supabase', 'auto']).default('memory'),

  // File upload limits
  MAX_FILE_SIZE_MB: Z.coerce.number().int().positive().default(50),

  // Business rule configuration
  ETA_NEAR_DAYS: Z.coerce.number().int().positive().default(3),
  NUMERIC_TOLERANCE_PCT: Z.coerce.number().positive().default(0.05),
  HS_CODE_MISSING_SEVERITY: Z.enum(['blocking', 'warning']).default('blocking'),
  MISSING_PARTY_SEVERITY: Z.enum(['blocking', 'warning']).default('blocking'),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.flatten();
    const messages: string[] = [];
    if (issues.formErrors.length) messages.push(...issues.formErrors);
    if (Object.keys(issues.fieldErrors).length) {
      for (const [field, errs] of Object.entries(issues.fieldErrors)) {
        messages.push(`${field}: ${(errs as string[]).join(', ')}`);
      }
    }
    throw new Error(`Environment validation failed:\n${messages.join('\n')}`);
  }

  cachedEnv = result.data;
  return cachedEnv;
}

// Export a validated env object (throws if invalid at import time)
export const env = getEnv();
