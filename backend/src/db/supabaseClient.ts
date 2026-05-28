import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

const hasCredentials = 
  isUsableSupabaseUrl(env.SUPABASE_URL) && 
  isUsableSecret(env.SUPABASE_SERVICE_ROLE_KEY);

if (env.STORAGE_DRIVER === 'supabase' && !hasCredentials) {
  throw new Error(
    'Supabase credentials missing! Set STORAGE_DRIVER=memory for local development, or supply valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY values.'
  );
}

// In memory mode, we initialize with placeholder values since it will never be queried anyway.
const url = hasCredentials ? env.SUPABASE_URL : 'https://placeholder.supabase.co';
const key = hasCredentials ? env.SUPABASE_SERVICE_ROLE_KEY : 'placeholder-key';

export const supabase = createClient(url, key);
export const db = supabase;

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
